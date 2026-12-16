import { useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { TranscriptReadKey } from "../components/transcript-read-key";
import { WorkspaceHeader } from "../components/workspace-header";
import { Button } from "../components/ui/button";
import { useApiClient } from "../hooks/use-api-client";
import { Route } from "../routes/webhooks";
import { base, callbackError, fetchDeliveries, fetchSubscriptions, parseOptions, registerSubscription, webhookError, type Subscription } from "../lib/webhooks";

const inputStyle = "mt-2 w-full rounded-md border bg-background px-3 py-2 text-sm";
const time = (value: string) => new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(value));
function Pager({ page, more, busy, change }: { page: number; more: boolean; busy: boolean; change: (page: number) => void }) {
  return <nav aria-label="Pagination" className="mt-4 flex items-center justify-between gap-3"><Button variant="outline" disabled={page === 1 || busy} onClick={() => change(page - 1)}>Previous</Button><span aria-live="polite">Page {page}</span><Button variant="outline" disabled={!more || busy} onClick={() => change(page + 1)}>Next</Button></nav>;
}
function Deliveries({ subscription }: { subscription: Subscription }) {
  const [page, setPage] = useState(1);
  const api = useApiClient();
  const { userId, sessionId } = useAuth();
  const query = useQuery({ queryKey: ["webhook-deliveries", userId, sessionId, subscription.id, page], queryFn: ({ signal }) => fetchDeliveries(api, subscription.id, page, signal), retry: false, refetchInterval: q => q.state.data?.items.some(d => ["Pending", "Sending"].includes(d.status)) ? 5000 : false });
  const retry = useMutation({ retry: false, mutationFn: async (id: string) => { await api.post(`${base}/${encodeURIComponent(subscription.id)}/deliveries/${encodeURIComponent(id)}/retry`); }, onSettled: () => { void query.refetch(); } });
  return <section aria-label={`Deliveries to ${subscription.callback_url}`} className="mt-4 border-t pt-4"><div className="flex flex-wrap items-center justify-between gap-3"><h3 className="font-semibold">Delivery history</h3><Button size="sm" variant="outline" disabled={query.isFetching} onClick={() => void query.refetch()}>Refresh deliveries</Button></div><p className="mt-2 text-sm text-muted-foreground">Delivered means the callback accepted the notification, not that downstream processing finished.</p>
    {query.isPending ? <p role="status" className="mt-4">Loading deliveries…</p> : query.isError ? <p role="alert" className="mt-4 text-destructive">{webhookError(query.error)}</p> : <>{query.data.items.length === 0 && <p className="mt-4">No deliveries on this page. New subscriptions receive future events only.</p>}<ul className="mt-4 divide-y">{query.data.items.map(d => <li key={d.id} className="space-y-2 py-4 text-sm"><div className="flex flex-wrap items-center justify-between gap-3"><time dateTime={d.event.occurred_at}>{time(d.event.occurred_at)}</time><strong>{d.status}</strong>{d.status === "Failed" && subscription.active && <Button size="sm" disabled={retry.isPending} onClick={() => retry.mutate(d.id)}>{retry.isPending && retry.variables === d.id ? "Queuing…" : "Retry delivery"}</Button>}</div><p>Attempts: {d.attempts}{d.http_status !== null ? ` · HTTP ${d.http_status}` : ""}</p><p className="break-all">Event: {d.event_id}</p><p className="break-all">Transcript: {d.event.data.transcript_id}</p>{d.status === "Pending" && <p>Next attempt: {time(d.available_at)}</p>}{d.error && <p className="text-destructive">{d.error}</p>}</li>)}</ul><Pager page={page} more={query.data.has_more} busy={query.isFetching} change={setPage} /></>}
    {retry.isError && <p role="alert" className="mt-3 text-destructive">{webhookError(retry.error)}</p>}{retry.isSuccess && <p role="status" className="mt-3">Retry accepted and queued. Refresh for the current result.</p>}
  </section>;
}

export default function Webhooks() {
  const api = useApiClient();
  const { userId, sessionId, isSignedIn } = useAuth();
  const { page } = Route.useSearch();
  const navigate = Route.useNavigate();
  const cache = useQueryClient();
  const [readKeyOpen, setReadKeyOpen] = useState<string | null>(null);
  const [form, setForm] = useState(false);
  const [event, setEvent] = useState("");
  const [url, setUrl] = useState("");
  const [validation, setValidation] = useState<string | null>(null);
  const [expanded, setExpanded] = useState<string | null>(null);
  const [confirm, setConfirm] = useState<Subscription | null>(null);
  const [secret, setSecret] = useState<{ value: string; subscription: Subscription } | null>(null);
  const [revealed, setRevealed] = useState(false);
  const [copy, setCopy] = useState("");
  const [notice, setNotice] = useState("");
  useEffect(() => {
    if (confirm) document.querySelector<HTMLButtonElement>('section[aria-label="Confirm subscription change"] button')?.focus();
  }, [confirm]);
  useEffect(() => {
    if (secret) document.getElementById("secret-title")?.closest("section")?.querySelector("input")?.focus();
  }, [secret]);
  const options = useQuery({ queryKey: ["webhook-options", userId, sessionId], queryFn: async ({ signal }) => parseOptions((await api.get("/webhooks/options", { signal })).data), enabled: !!isSignedIn, retry: false });
  const enabled = !!options.data?.enabled && !options.isError;
  const query = useQuery({ queryKey: ["webhook-subscriptions", userId, sessionId, page], queryFn: ({ signal }) => fetchSubscriptions(api, page, signal), enabled: !!isSignedIn && enabled, retry: false });
  function receiveSecret(value: string, subscription: Subscription) { setSecret({ value, subscription }); setRevealed(false); setCopy(""); }
  function refresh() { void cache.invalidateQueries({ queryKey: ["webhook-subscriptions", userId, sessionId] }); void cache.invalidateQueries({ queryKey: ["webhook-deliveries", userId, sessionId] }); }
  const create = useMutation({ retry: false, mutationFn: async () => registerSubscription(api, event || options.data!.event_types[0], url.trim(), receiveSecret), onSuccess: () => { setNotice("Registration saved. If no new secret appeared, this subscription already exists. A lost secret can be replaced by disabling and reactivating it."); setForm(false); setUrl(""); refresh(); }, onError: refresh });
  const action = useMutation({ retry: false, mutationFn: async (s: Subscription) => {
    if (s.active) await api.delete(`${base}/${encodeURIComponent(s.id)}`);
    else await registerSubscription(api, s.event_type, s.callback_url, receiveSecret);
  }, onSuccess: () => { setConfirm(null); setNotice("Subscription updated."); refresh(); }, onError: refresh });
  const busy = create.isPending || action.isPending;
  return <main className="mx-auto min-h-svh max-w-5xl px-6 py-8"><WorkspaceHeader /><section aria-labelledby="webhooks-heading" className="space-y-6 py-12"><div className="flex flex-wrap items-start justify-between gap-4"><div><p className="text-xs font-semibold uppercase tracking-[0.2em] text-primary">Your workspace</p><h1 id="webhooks-heading" className="mt-3 text-3xl font-semibold tracking-tight">Webhooks</h1><p className="mt-3 text-muted-foreground">Manage subscriptions you created. Active callbacks receive matching events for recordings across Clio.</p></div><div className="flex flex-wrap gap-2"><Button variant="outline" disabled={options.isFetching || query.isFetching} onClick={() => { void options.refetch(); refresh(); }}>Refresh</Button><Button disabled={!enabled || busy || !!secret || !!confirm || !!readKeyOpen} onClick={() => { setForm(!form); setNotice(""); create.reset(); }}>New subscription</Button></div></div>
    {options.isPending ? <p role="status">Loading webhook settings…</p> : options.isError ? <p role="alert" className="text-destructive">{webhookError(options.error)}</p> : !options.data.enabled ? <p role="status" className="rounded border p-5">Webhooks are not enabled. Ask a Clio administrator to finish setup before registering callbacks or sending notifications.</p> : <>
      {form && <form className="space-y-4 rounded border bg-card p-5" onSubmit={e => { e.preventDefault(); const error = callbackError(url.trim(), options.data.allowed_hosts); setValidation(error); if (!error && !readKeyOpen && !secret && !confirm && !busy) create.mutate(); }}><h2 className="font-semibold">New subscription</h2><label className="block text-sm">Event<select className={inputStyle} value={event || options.data.event_types[0]} onChange={e => setEvent(e.target.value)} disabled={busy} required>{options.data.event_types.map(type => <option key={type} value={type}>{type === "clio.transcript.ready.v1" ? "Transcript ready" : type}</option>)}</select></label><label className="block text-sm">Callback URL<input type="url" required maxLength={2048} value={url} onChange={e => setUrl(e.target.value)} className={inputStyle} placeholder="https://example.com/webhooks/clio" disabled={busy} aria-describedby="callback-guidance callback-error" /></label><p id="callback-guidance" className="break-words text-sm text-muted-foreground">Allowed hosts: {options.data.allowed_hosts.join(", ") || "None configured"}. Use HTTPS on port 443. DNS and receiver availability are checked when sending; saving does not verify the receiver. To change an existing URL, register its replacement, then disable the old subscription.</p>{validation && <p id="callback-error" role="alert" className="text-destructive">{validation}</p>}<div className="flex gap-2"><Button type="submit" disabled={busy || !!secret || !!readKeyOpen || !!confirm || !options.data.event_types.length}>{create.isPending ? "Registering…" : "Register subscription"}</Button><Button type="button" variant="outline" disabled={busy} onClick={() => setForm(false)}>Cancel</Button></div></form>}
      {secret && <section aria-labelledby="secret-title" className="space-y-3 rounded border-2 border-primary p-5"><h2 id="secret-title" className="font-semibold">Save your signing secret</h2><p className="break-all text-sm">{secret.subscription.callback_url}</p><p className="text-sm">Copy this secret to your receiver now. Clio cannot show it again. Reactivation generates a new secret that must replace the old one on your receiver.</p><label className="block text-sm">Signing secret<input className={inputStyle} type={revealed ? "text" : "password"} readOnly value={secret.value} autoComplete="off" spellCheck={false} onFocus={e => e.target.select()} /></label><div className="flex flex-wrap gap-2"><Button variant="outline" onClick={() => setRevealed(!revealed)}>{revealed ? "Hide" : "Reveal"}</Button><Button onClick={() => { void navigator.clipboard?.writeText(secret.value).then(() => setCopy("Copied."), () => setCopy("Copy failed. Reveal and select the secret to copy manually.")); if (!navigator.clipboard) setCopy("Clipboard unavailable. Reveal and select the secret to copy manually."); }}>Copy secret</Button><Button variant="outline" onClick={() => { setSecret(null); setCopy(""); setRevealed(false); }}>Done</Button></div>{copy && <p role="status">{copy}</p>}</section>}
      {confirm && <section aria-label="Confirm subscription change" className="space-y-3 rounded border p-5"><h2 className="break-all font-semibold">{confirm.active ? "Disable" : "Reactivate"} {confirm.callback_url}?</h2><p className="text-sm">{confirm.active ? "Future notifications stop, outstanding deliveries are cancelled, and the transcript read key is revoked. An in-flight request may still arrive. Issued download links may remain valid for five minutes." : "A new signing secret will be generated. Update your receiver with it. Generate a new transcript read key after reactivation; old keys stay revoked. Cancelled deliveries will not resume."}</p><div className="flex gap-2"><Button disabled={busy} onClick={() => action.mutate(confirm)}>{busy ? "Updating…" : "Confirm"}</Button><Button variant="outline" disabled={busy} onClick={() => { setConfirm(null); action.reset(); }}>Cancel</Button></div></section>}
      {query.isPending ? <p role="status">Loading subscriptions…</p> : query.isError ? <p role="alert" className="text-destructive">{webhookError(query.error)}</p> : <>{query.data.items.length === 0 && <p className="rounded border p-6">{page === 1 ? "No webhook subscriptions yet. Register a callback to receive future events." : "No subscriptions on this page. Return to the previous page."}</p>}<ul className="divide-y rounded border">{query.data.items.map(s => <li key={s.id} className="p-5"><div className="flex flex-wrap items-start justify-between gap-4"><div className="min-w-0 space-y-2"><h2 className="break-all font-medium">{s.callback_url}</h2><p className="break-all text-sm text-muted-foreground">{s.event_type}</p><p className="text-sm"><strong>{s.active ? "Active" : "Disabled"}</strong> · Registered {time(s.created_at)}</p></div><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" aria-expanded={expanded === s.id} onClick={() => setExpanded(expanded === s.id ? null : s.id)}>{expanded === s.id ? "Hide deliveries" : "View deliveries"}</Button><Button size="sm" variant="outline" disabled={busy || !!secret || !!confirm || !!readKeyOpen} onClick={() => { setConfirm(s); action.reset(); }}>{s.active ? "Disable" : "Reactivate"}</Button></div></div><TranscriptReadKey subscription={s} blocked={busy || !!secret || !!confirm || (!!readKeyOpen && readKeyOpen !== s.id)} opened={open => setReadKeyOpen(open ? s.id : null)} />{expanded === s.id && <Deliveries key={s.id} subscription={s} />}</li>)}</ul><Pager page={page} more={query.data.has_more} busy={query.isFetching || busy || !!secret || !!confirm || !!readKeyOpen} change={next => { setExpanded(null); void navigate({ search: { page: next } }); }} /></>}
    </>}
    {(create.isError || action.isError) && <p role="alert" className="text-destructive">{webhookError(create.error ?? action.error)}</p>}{notice && <p role="status">{notice}</p>}
  </section></main>;
}
