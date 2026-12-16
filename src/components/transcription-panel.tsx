import { useState } from "react";
import { useAuth } from "@clerk/react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { useApiClient } from "../hooks/use-api-client";
import { Button } from "./ui/button";
import { historyError, type HistorySubmission } from "../lib/history";

type Progress = { file_id: string; status: string; stage?: string; completed_chunks?: number; total_chunks?: number; error?: string };
type Transcript = { speaker_scope: string; segments: { start: number; end: number; speaker: string | null; text: string }[] };
function checkedProgress(value: unknown): { enabled: boolean; files: Progress[] } {
  const data = value as { enabled?: unknown; files?: Progress[] } | null;
  if (!data || typeof data.enabled !== "boolean" || !Array.isArray(data.files) || !data.files.every(f => f && typeof f.file_id === "string" && ["NotStarted", "Queued", "Processing", "RetryScheduled", "Ready", "Failed"].includes(f.status))) throw new Error("Invalid transcription status response.");
  return data as { enabled: boolean; files: Progress[] };
}
function TranscriptFile({ submission, progress, enabled, refresh }: { submission: HistorySubmission; progress: Progress; enabled: boolean; refresh: () => void }) {
  const api = useApiClient();
  const { userId, sessionId } = useAuth();
  const [open, setOpen] = useState(false);
  const base = `/submissions/${encodeURIComponent(submission.id)}/files/${encodeURIComponent(progress.file_id)}`;
  const query = useQuery({ queryKey: ["transcript", userId, sessionId, submission.id, progress.file_id], enabled: open && progress.status === "Ready", retry: false, queryFn: async ({ signal }) => {
    const { data } = await api.get(`${base}/transcript`, { signal });
    if (!data || !Array.isArray(data.segments) || !data.segments.every((s: Transcript["segments"][number]) => s && Number.isFinite(s.start) && Number.isFinite(s.end) && typeof s.text === "string" && (s.speaker === null || typeof s.speaker === "string"))) throw new Error("Invalid transcript response.");
    return data as Transcript;
  } });
  const start = useMutation({ retry: false, mutationFn: async () => {
    await api.post(`${base}/transcription`, null, { headers: { "Idempotency-Key": crypto.randomUUID() } });
  }, onSuccess: refresh });
  const download = useMutation({ retry: false, mutationFn: async (format: "txt" | "json") => {
    const { data } = await api.get(`${base}/transcript/access`, { params: { format } });
    const url = new URL(data.url);
    if (url.protocol !== "https:" || url.username || url.password) throw new Error("Invalid transcript download URL.");
    const anchor = document.createElement("a"); anchor.href = url.href; anchor.rel = "noreferrer"; document.body.append(anchor); anchor.click(); anchor.remove();
  } });
  return <div className="space-y-2 border-t py-3">
    <p className="break-all text-sm font-medium">{submission.files.find(f => f.id === progress.file_id)?.filename}</p>
    <p role="status" className="text-sm">Transcription: {progress.status}{progress.status === "Processing" && progress.stage ? ` · ${progress.stage}` : ""}{progress.total_chunks ? ` · ${progress.completed_chunks ?? 0}/${progress.total_chunks} chunks` : ""}</p>
    {progress.error && <p className="text-sm text-destructive">{progress.error}</p>}
    <div className="flex flex-wrap gap-2">
      {enabled && userId === submission.uploader_id && ["NotStarted", "Failed"].includes(progress.status) && <Button size="sm" variant="outline" disabled={start.isPending} onClick={() => start.mutate()}>{start.isPending ? "Requesting…" : progress.status === "Failed" ? "Retry transcription" : "Transcribe"}</Button>}
      {progress.status === "Ready" && <><Button size="sm" variant="outline" onClick={() => setOpen(!open)}>{open ? "Hide transcript" : "View transcript"}</Button>{(["txt", "json"] as const).map(format => <Button key={format} size="sm" variant="outline" disabled={download.isPending} onClick={() => download.mutate(format)}>Download {format.toUpperCase()}</Button>)}</>}
    </div>
    {(start.isError || download.isError) && <p role="alert" className="text-sm text-destructive">{historyError(start.error ?? download.error)}</p>}
    {open && (query.isPending ? <p role="status">Loading transcript…</p> : query.isError ? <p role="alert">{historyError(query.error)}</p> : <div className="max-h-96 space-y-3 overflow-auto rounded border p-3"><p className="text-xs text-muted-foreground">Speaker labels apply within each chunk and do not identify people across chunks.</p>{query.data.segments.length ? query.data.segments.map((s, i) => <p key={i} className="whitespace-pre-wrap text-sm"><span className="font-medium">[{Math.floor(s.start / 60)}:{String(Math.floor(s.start % 60)).padStart(2, "0")}] {s.speaker ?? "Speaker unknown"}: </span>{s.text}</p>) : <p>No speech detected.</p>}</div>)}
  </div>;
}
export function TranscriptionPanel({ submission }: { submission: HistorySubmission }) {
  const api = useApiClient();
  const { userId, sessionId } = useAuth();
  const query = useQuery({ queryKey: ["processing", userId, sessionId, submission.id], retry: false, queryFn: async ({ signal }) => checkedProgress((await api.get(`/submissions/${encodeURIComponent(submission.id)}/processing`, { signal })).data), refetchInterval: q => q.state.data?.files.some(f => ["Queued", "Processing", "RetryScheduled"].includes(f.status)) ? 5000 : false });
  return <section aria-label="Video transcripts" className="space-y-3"><h3 className="font-medium">Video transcripts</h3>{query.isPending ? <p role="status">Loading transcription status…</p> : query.isError ? <div><p role="alert">{historyError(query.error)}</p><Button size="sm" variant="outline" onClick={() => void query.refetch()}>Retry status</Button></div> : <>{!query.data.enabled && <p className="text-sm text-muted-foreground">New transcription is awaiting provider configuration. Saved uploads remain available.</p>}{query.data.files.map(f => <TranscriptFile key={f.file_id} submission={submission} progress={f} enabled={query.data.enabled} refresh={() => void query.refetch()} />)}</>}</section>;
}
