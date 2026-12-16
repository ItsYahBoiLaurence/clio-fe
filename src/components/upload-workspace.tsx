import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link, useBlocker } from "@tanstack/react-router";
import { FileText, Film, Upload, X, CheckCircle2, ArrowRight } from "lucide-react";
import { Button } from "./ui/button";
import { useApiClient } from "../hooks/use-api-client";
import { fetchUploadPolicy, selectionError, uploadError, uploadSubmission, type FileProgress, type UploadAttempt, type UploadKind } from "../lib/uploads";

type Draft = { title: string; description: string; date: string; files: File[]; progress: FileProgress[]; attempt?: UploadAttempt; error?: string; saved: boolean };
const empty = (): Draft => ({ title: "", description: "", date: "", files: [], progress: [], saved: false });
function formatSize(bytes: number) { return new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(bytes / (bytes >= 1e9 ? 1e9 : 1e6)) + (bytes >= 1e9 ? " GB" : " MB"); }

export function UploadWorkspace() {
  const api = useApiClient();
  const queryClient = useQueryClient();
  const policy = useQuery({ queryKey: ["upload-policy"], queryFn: ({ signal }) => fetchUploadPolicy(api, signal), retry: false, refetchOnWindowFocus: false, staleTime: 60_000 });
  const [kind, setKind] = useState<UploadKind | null>(null);
  const [drafts, setDrafts] = useState<Record<UploadKind, Draft>>({ documents: empty(), videos: empty() });
  const [dragging, setDragging] = useState(false);
  const controller = useRef<AbortController | null>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(true);
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; controller.current?.abort(); }; }, []);
  const update = (target: UploadKind, change: Partial<Draft> | ((draft: Draft) => Partial<Draft>)) => {
    if (mounted.current) setDrafts(previous => ({ ...previous, [target]: { ...previous[target], ...(typeof change === "function" ? change(previous[target]) : change) } }));
  };
  const upload = useMutation({
    retry: false,
    mutationFn: async ({ target, attempt, files }: { target: UploadKind; attempt: UploadAttempt; files: File[] }) => {
      controller.current = new AbortController();
      return uploadSubmission(api, attempt, files, controller.current.signal, (index, progress) => update(target, d => ({ progress: d.progress.map((p, i) => i === index ? progress : p) })));
    },
    onSuccess: (_, variables) => update(variables.target, { saved: true, error: undefined }),
    onError: (error, variables) => update(variables.target, { error: uploadError(error) }),
    onSettled: () => { void queryClient.invalidateQueries({ queryKey: ["submissions"] }); },
  });
  const dirty = Object.values(drafts).some(d => !d.saved && (d.files.length > 0 || d.title || d.description || d.date));
  useBlocker({ shouldBlockFn: () => dirty && !window.confirm("Leave this page? Selected files and upload progress will be lost."), enableBeforeUnload: dirty });
  useEffect(() => { if (kind) heading.current?.focus(); }, [kind]);

  function addFiles(incoming: File[]) {
    if (!kind || upload.isPending || drafts[kind].attempt || !policy.data) return;
    const draft = drafts[kind];
    const merged = [...draft.files];
    for (const file of incoming) if (!merged.some(f => f.name === file.name && f.size === file.size && f.lastModified === file.lastModified)) merged.push(file);
    const error = selectionError(merged, policy.data[kind]);
    if (error) { update(kind, { error }); return; }
    update(kind, { files: merged, progress: merged.map(() => ({ phase: "Selected", bytes: 0 })), error: undefined });
  }

  function submit() {
    if (!kind || upload.isPending || !policy.data) return;
    const d = drafts[kind];
    if (!d.attempt) {
      const error = !d.title.trim() ? "Enter a title." : d.title.trim().length > 200 ? "Keep the title within 200 characters." : d.description.length > 2000 ? "Keep the description within 2,000 characters." : kind === "videos" && !d.date ? "Choose the date taken." : !d.files.length ? "Select at least one file." : selectionError(d.files, policy.data[kind]);
      if (error) { update(kind, { error }); return; }
    }
    const attempt = d.attempt ?? { key: crypto.randomUUID(), kind, manifest: { title: d.title.trim(), description: d.description.trim() || null, captured_on: d.date || null, files: d.files.map(f => ({ filename: f.name, size_bytes: f.size })) }, checkpoints: {} };
    update(kind, { attempt, error: undefined });
    upload.mutate({ target: kind, attempt, files: d.files });
  }

  const draft = kind ? drafts[kind] : null;
  const limits = kind ? policy.data?.[kind] : null;
  const locked = !!draft?.attempt || upload.isPending;
  const inputClass = "mt-2 w-full border border-input bg-background px-3 py-2.5 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60";
  const total = draft?.files.reduce((n, f) => n + f.size, 0) ?? 0;
  const sent = draft?.progress.reduce((n, p) => n + p.bytes, 0) ?? 0;
  return <section className="mt-12" aria-labelledby="uploads-heading">
    <p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Your source material</p>
    <h2 id="uploads-heading" className="mt-3 text-3xl font-semibold tracking-tight">Bring your files to Clio</h2>
    <p className="mt-3 max-w-xl text-muted-foreground">Upload documents or meeting recordings. Keep related files together in one submission.</p>
    <div className="mt-8 grid gap-4 sm:grid-cols-2">
      {([{ value: "documents" as const, label: "Upload documents", text: "Reports, notes, presentations, and supporting files.", icon: FileText }, { value: "videos" as const, label: "Upload videos", text: "Meeting recordings and related video files.", icon: Film }]).map(({ value, label, text, icon: Icon }) => <button key={value} type="button" disabled={upload.isPending} aria-expanded={kind === value} aria-controls="upload-form" onClick={() => setKind(value)} className={`group flex flex-col items-start border p-6 text-left transition-colors outline-none hover:border-primary focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-60 ${kind === value ? "border-primary bg-primary/5" : "bg-card"}`}>
        <Icon className="mb-6 size-7 text-primary" aria-hidden="true" /><span className="flex w-full items-center justify-between gap-3 text-lg font-semibold">{label}<ArrowRight className="size-5 text-primary" aria-hidden="true" /></span><span className="mt-2 text-sm text-muted-foreground">{text}</span>
      </button>)}
    </div>
    {draft?.saved && <Link to="/recent-uploads" search={{ page: 1 }} className="mt-6 inline-block text-sm font-medium text-primary underline">View recent uploads</Link>}
    {policy.isPending && <p className="mt-4 text-sm text-muted-foreground" role="status">Loading upload limits…</p>}
    {policy.isError && <div className="mt-4 flex flex-wrap items-center gap-3"><p role="alert" className="text-sm text-destructive">{uploadError(policy.error)}</p><Button variant="outline" disabled={policy.isFetching} onClick={() => void policy.refetch()}>Reload upload limits</Button></div>}
    {kind && draft && <div id="upload-form" className="mt-8 border bg-card p-5 sm:p-8">
      <h3 ref={heading} tabIndex={-1} className="text-xl font-semibold outline-none">{draft.saved ? "Submission saved" : kind === "documents" ? "Document submission" : "Video submission"}</h3>
      {draft.saved ? <div className="mt-6 space-y-5"><div className="flex items-start gap-3"><CheckCircle2 aria-hidden="true" className="size-6 shrink-0 text-primary" /><div><p role="status" className="font-medium">{draft.title} — Saved</p><p className="mt-1 text-sm text-muted-foreground">All {draft.files.length} files are stored. Your submission is ready for future processing.</p></div></div><ul className="space-y-2 text-sm">{draft.files.map((f, i) => <li className="break-all" key={i}>{f.name} <span className="text-muted-foreground">({formatSize(f.size)})</span></li>)}</ul><Button onClick={() => { update(kind, empty()); upload.reset(); }}>Upload another submission</Button></div> : <form className="mt-6 space-y-6" onSubmit={e => { e.preventDefault(); submit(); }}>
        <div className="grid gap-5 sm:grid-cols-2"><label className="text-sm font-medium">Title <span className="text-primary">*</span><input className={inputClass} required maxLength={200} disabled={locked} value={draft.title} onChange={e => update(kind, { title: e.target.value })} autoComplete="off" /></label><label className="text-sm font-medium">{kind === "videos" ? "Date taken *" : "Date captured (optional)"}<input className={inputClass} type="date" required={kind === "videos"} disabled={locked} value={draft.date} onChange={e => update(kind, { date: e.target.value })} /></label></div>
        <label className="block text-sm font-medium">Brief description (optional)<textarea className={`${inputClass} min-h-24 resize-y`} maxLength={2000} disabled={locked} value={draft.description} onChange={e => update(kind, { description: e.target.value })} /></label>
        <div onDragOver={e => { e.preventDefault(); if (!locked) setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={e => { e.preventDefault(); setDragging(false); addFiles(Array.from(e.dataTransfer.files)); }} className={`border border-dashed p-6 text-center ${dragging ? "border-primary bg-primary/5" : "border-input"}`}>
          <Upload className="mx-auto size-6 text-primary" aria-hidden="true" /><p className="mt-3 text-sm font-medium">{locked ? "Files are fixed for this submission" : "Drop your files here, or choose files"}</p>
          <input type="file" aria-label={kind === "documents" ? "Choose documents" : "Choose videos"} className="mx-auto mt-4 block max-w-full text-sm file:mr-4 file:border-0 file:bg-secondary file:px-4 file:py-2 file:font-medium file:text-secondary-foreground focus-visible:outline-2 focus-visible:outline-ring disabled:opacity-50" multiple accept={limits?.extensions.map(e => `.${e}`).join(",")} disabled={locked || !limits} onChange={e => { addFiles(Array.from(e.target.files ?? [])); e.target.value = ""; }} />
          {limits && <p className="mt-4 text-xs leading-relaxed text-muted-foreground">{limits.extensions.map(e => e.toUpperCase()).join(" · ")}<br />Up to {limits.max_files} files · {formatSize(limits.max_file_bytes)} per file · {formatSize(limits.max_total_bytes)} total</p>}
        </div>
        {draft.files.length > 0 && <ul className="divide-y border-y">{draft.files.map((file, index) => { const p = draft.progress[index]; return <li key={index} className="py-4"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><p className="break-all text-sm font-medium">{file.name}</p><p className="mt-1 text-xs text-muted-foreground">{formatSize(file.size)} · {p.phase}</p></div>{!locked && <Button type="button" variant="ghost" size="icon-sm" aria-label={`Remove ${file.name}`} onClick={() => update(kind, { files: draft.files.filter((_, i) => i !== index), progress: draft.progress.filter((_, i) => i !== index), error: undefined })}><X aria-hidden="true" /></Button>}</div>{locked && <progress className="mt-3 h-1.5 w-full accent-primary" aria-label={`Upload progress for ${file.name}`} max={file.size} value={p.bytes} />}</li>; })}</ul>}
        {locked && <div aria-live="polite" className="text-sm text-muted-foreground">{upload.isPending ? "Uploading" : "Upload interrupted"} · {formatSize(sent)} of {formatSize(total)}<p className="mt-1 text-xs">Keep this page open. Files are saved only after storage confirms receipt.</p></div>}
        {draft.error && <p role="alert" className="text-sm text-destructive">{draft.error}</p>}
        <div className="flex flex-wrap gap-3"><Button type="submit" disabled={upload.isPending || !limits}>{upload.isPending ? "Uploading…" : draft.attempt ? "Retry upload" : "Upload submission"}</Button>{upload.isPending && <Button variant="outline" type="button" onClick={() => controller.current?.abort()}>Stop upload</Button>}{!upload.isPending && <Button type="button" variant="ghost" onClick={() => { if (window.confirm("Discard this draft? Any unfinished upload will expire automatically after 24 hours of inactivity.")) { update(kind, empty()); upload.reset(); } }}>Start new submission</Button>}</div>
      </form>}
    </div>}
  </section>;
}
