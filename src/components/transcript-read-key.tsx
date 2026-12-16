import { useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "@clerk/react";
import { Button } from "./ui/button";
import { useApiClient } from "../hooks/use-api-client";
import { base, generateReadKey, type Subscription } from "../lib/webhooks";

export function TranscriptReadKey({ subscription: s, blocked, opened }: { subscription: Subscription; blocked: boolean; opened: (open: boolean) => void }) {
  const api = useApiClient();
  const cache = useQueryClient();
  const { userId, sessionId } = useAuth();
  const [token, setToken] = useState<string | null>(null);
  const [reveal, setReveal] = useState(false);
  const [copy, setCopy] = useState("");
  const [confirm, setConfirm] = useState<"rotate" | "revoke" | null>(null);
  const mutation = useMutation({ retry: false, mutationFn: async (action: "generate" | "rotate" | "revoke") => {
    if (action === "revoke") { await api.delete(`${base}/${encodeURIComponent(s.id)}/transcript-key`); return null; }
    return generateReadKey(api, s.id, value => { setToken(value); setReveal(false); setCopy(""); opened(true); });
  }, onMutate: () => opened(true), onError: () => opened(false), onSuccess: (_, action) => { if (action === "revoke") opened(false); }, onSettled: () => { setConfirm(null); void cache.invalidateQueries({ queryKey: ["webhook-subscriptions", userId, sessionId] }); } });
  const active = !!s.transcript_key && !s.transcript_key.revoked;
  return <section aria-label="Transcript read access" className="mt-4 space-y-3 border-t pt-4 text-sm"><h3 className="font-semibold">Transcript API key</h3><p>This read-only key retrieves transcripts assigned to this subscription. It is separate from the webhook signing secret.</p><p>{active ? `Key ${s.transcript_key!.id} · Created ${new Date(s.transcript_key!.created_at).toLocaleString()}` : "No active read key."}</p><div className="flex flex-wrap gap-2">{s.active && <Button size="sm" variant="outline" disabled={blocked || !!token || mutation.isPending} onClick={() => active ? setConfirm("rotate") : mutation.mutate("generate")}>{active ? "Rotate read key" : "Generate read key"}</Button>}{active && <Button size="sm" variant="outline" disabled={blocked || !!token || mutation.isPending} onClick={() => setConfirm("revoke")}>Revoke read key</Button>}</div>
    {confirm && <div className="space-y-2 rounded border p-3"><p>{confirm === "rotate" ? "Replace this key? The old key stops working immediately. Update your receiver with the new key." : "Revoke this key? New authenticated transcript requests using it will be rejected."} Previously issued download links may remain valid for up to five minutes.</p><Button size="sm" disabled={blocked || mutation.isPending} onClick={() => mutation.mutate(confirm)}>Confirm {confirm}</Button><Button size="sm" variant="outline" disabled={mutation.isPending} onClick={() => setConfirm(null)}>Cancel</Button></div>}
    {token && <div className="space-y-3 rounded border-2 border-primary p-4"><p className="font-semibold">Save your transcript API key</p><p>This key is shown once. Send it as Authorization: Bearer &lt;key&gt;. Lost keys can be replaced using Rotate; webhook signing secrets do not grant read access.</p><label className="block">Transcript API key<input autoFocus readOnly autoComplete="off" spellCheck={false} className="mt-2 w-full rounded border bg-background p-2" type={reveal ? "text" : "password"} value={token} onFocus={e => e.target.select()} /></label><div className="flex flex-wrap gap-2"><Button size="sm" variant="outline" onClick={() => setReveal(!reveal)}>{reveal ? "Hide" : "Reveal"}</Button><Button size="sm" onClick={() => { if (!navigator.clipboard) setCopy("Reveal and select the key to copy manually."); else void navigator.clipboard.writeText(token).then(() => setCopy("Copied."), () => setCopy("Copy failed. Reveal and select the key to copy manually.")); }}>Copy read key</Button><Button size="sm" variant="outline" onClick={() => { setToken(null); setCopy(""); opened(false); }}>Done</Button></div>{copy && <p role="status">{copy}</p>}</div>}
    {mutation.isError && <p role="alert" className="text-destructive">The key operation could not be confirmed. Refresh the list before retrying. If a generated key was lost, rotate it again.</p>}{mutation.isSuccess && !token && <p role="status">Read-key operation completed.</p>}
  </section>;
}
