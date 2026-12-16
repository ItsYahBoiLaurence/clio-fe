import { useAuth } from "@clerk/react";
import { useState } from "react";
import { TranscriptionPanel } from "../components/transcription-panel";
import { useMutation, useQuery } from "@tanstack/react-query";
import { Link } from "@tanstack/react-router";
import { WorkspaceHeader } from "../components/workspace-header";
import { Button } from "../components/ui/button";
import { useApiClient } from "../hooks/use-api-client";
import { Route } from "../routes/recent-uploads";
import { downloadUrl, fetchHistory, fileSize, historyError, type HistorySubmission } from "../lib/history";

function HistoryEntry({ submission: s }: { submission: HistorySubmission }) {
  const [expanded, setExpanded] = useState(false);
  const api = useApiClient();
  const download = useMutation({ retry: false, mutationFn: (fileId: string) => downloadUrl(api, s, fileId), onSuccess: url => { const anchor = document.createElement("a"); anchor.href = url; anchor.rel = "noreferrer"; document.body.append(anchor); anchor.click(); anchor.remove(); } });
  return <details className="group border-b bg-card" onToggle={event => setExpanded(event.currentTarget.open)}>
    <summary className="cursor-pointer p-5 outline-none focus-visible:ring-2 focus-visible:ring-ring">
      <span className="ml-2 inline-grid w-[90%] gap-2 align-middle sm:grid-cols-[2fr_1fr_1fr] sm:gap-4"><span className="min-w-0"><span className="block break-words font-medium">{s.title}</span><span className="mt-1 block text-xs text-muted-foreground">{s.kind === "documents" ? "Documents" : "Videos"} · {s.files.length} files · {fileSize(s.files.reduce((n, f) => n + f.size_bytes, 0))} declared</span></span><time dateTime={s.created_at} className="text-sm text-muted-foreground">{new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(s.created_at))}</time><span className="text-sm font-medium">{s.status}</span></span>
    </summary>
    <div className="space-y-4 px-5 pb-6 sm:px-10">
      {s.description && <p className="whitespace-pre-wrap break-words text-sm">{s.description}</p>}
      {s.captured_on && <p className="text-sm text-muted-foreground">{s.kind === "videos" ? "Date taken" : "Date captured"}: {s.captured_on}</p>}
      {s.status !== "Saved" && <p className="text-sm text-muted-foreground">{s.status === "Expired" ? "This upload expired and its unfinished files are no longer available." : "This submission has not been saved. Uploads do not continue after leaving the upload page. If you already left it, start a new submission."}</p>}
      <ul className="divide-y border-y">{s.files.map(f => <li key={f.id} className="flex flex-wrap items-center justify-between gap-3 py-3"><div className="min-w-0"><p className="break-all text-sm font-medium">{f.filename}</p><p className="mt-1 text-xs text-muted-foreground">{fileSize(f.size_bytes)} · {s.status === "Expired" ? "Expired" : f.stored ? "Stored" : "Not confirmed stored"}</p></div><Button size="sm" variant="outline" disabled={s.status !== "Saved" || !f.stored || download.isPending} onClick={() => download.mutate(f.id)} aria-label={`Download ${f.filename}`}>{download.isPending && download.variables === f.id ? "Preparing…" : "Download"}</Button></li>)}</ul>
      {download.isError && <p role="alert" className="text-sm text-destructive">{historyError(download.error)} Select Download again to request a fresh link.</p>}
      {expanded && s.kind === "videos" && s.status === "Saved" && <TranscriptionPanel submission={s} />}
    </div>
  </details>;
}
export default function RecentUploads() {
  const { page } = Route.useSearch();
  const navigate = Route.useNavigate();
  const api = useApiClient();
  const { userId, sessionId, isSignedIn } = useAuth();
  const query = useQuery({ queryKey: ["submissions", "mine", userId, sessionId, page], queryFn: ({ signal }) => fetchHistory(api, page, signal), enabled: !!isSignedIn, retry: false, refetchOnWindowFocus: true });
  return <main className="mx-auto min-h-svh max-w-5xl px-6 py-8"><WorkspaceHeader /><section className="py-12" aria-labelledby="history-heading">
    <div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Your workspace</p><h1 id="history-heading" className="mt-3 text-3xl font-semibold tracking-tight">Recent uploads</h1><p className="mt-3 text-muted-foreground">Your documents, recordings, and previous upload attempts.</p></div><Button variant="outline" disabled={query.isFetching} onClick={() => { if (page !== 1) void navigate({ search: { page: 1 } }); else void query.refetch(); }}>Refresh history</Button></div>
    {query.isPending ? <p role="status" className="mt-8">Loading your uploads…</p> : query.isError ? <div className="mt-8 space-y-4"><p role="alert" className="text-destructive">{historyError(query.error)}</p><Button disabled={query.isFetching} onClick={() => void query.refetch()}>Try again</Button></div> : <>
      {query.data.items.length === 0 ? <div className="mt-8 border p-8"><h2 className="font-semibold">{page === 1 ? "No uploads yet" : "No uploads on this page"}</h2><p className="mt-2 text-sm text-muted-foreground">{page === 1 ? "Upload documents or a recording to see them here." : "Return to the previous page or refresh your history."}</p><Link to="/" className="mt-4 inline-block text-sm font-medium text-primary underline">Upload files</Link></div> : <div className="mt-8 border-x border-t"><div className="hidden grid-cols-[2fr_1fr_1fr] gap-4 border-b bg-muted px-10 py-3 text-xs font-semibold uppercase tracking-wide text-muted-foreground sm:grid"><span>Submission / files</span><span>Submitted</span><span>Status</span></div>{query.data.items.map(s => <HistoryEntry key={`${page}-${s.id}`} submission={s} />)}</div>}
      <nav aria-label="History pagination" className="mt-6 flex items-center justify-between gap-3"><Button variant="outline" disabled={page === 1 || query.isFetching} onClick={() => void navigate({ search: { page: page - 1 } })}>Previous</Button><span className="text-sm" aria-live="polite">Page {page}</span><Button variant="outline" disabled={!query.data.has_more || query.isFetching} onClick={() => void navigate({ search: { page: page + 1 } })}>Next</Button></nav>
    </>}
  </section></main>;
}
