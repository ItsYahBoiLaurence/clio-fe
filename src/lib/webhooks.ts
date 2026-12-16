import { isAxiosError, type AxiosInstance } from "axios";
export type ReadKey = { id: string; created_at: string; revoked: boolean };
export type Subscription = { id: string; event_type: string; callback_url: string; active: boolean; created_at: string; transcript_key?: ReadKey | null };
export type Options = { enabled: boolean; event_types: string[]; allowed_hosts: string[] };
export type Delivery = { id: string; event_id: string; status: string; attempts: number; available_at: string; http_status: number | null; error: string | null; event: { event_id: string; event_type: string; occurred_at: string; data: { transcript_id: string; file_id: string; submission_id: string } } };
export type Page<T> = { items: T[]; has_more: boolean };
const obj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object";
const str = (v: unknown): v is string => typeof v === "string" && !!v;
const date = (v: unknown): v is string => str(v) && Number.isFinite(Date.parse(v));
function invalid(): never { throw new Error("The service returned invalid webhook data. Please refresh."); }
export function parseSubscription(v: unknown): Subscription {
  if (!obj(v) || !str(v.id) || !str(v.event_type) || !str(v.callback_url) || typeof v.active !== "boolean" || !date(v.created_at)) return invalid();
  const result: Subscription = { id: v.id, event_type: v.event_type, callback_url: v.callback_url, active: v.active, created_at: v.created_at };
  if (v.transcript_key !== undefined) result.transcript_key = v.transcript_key === null ? null : parseReadKey(v.transcript_key);
  return result;
}
export function parseReadKey(v: unknown): ReadKey {
  if (!obj(v) || !str(v.id) || !date(v.created_at) || typeof v.revoked !== "boolean") return invalid();
  return { id: v.id, created_at: v.created_at, revoked: v.revoked };
}
export async function generateReadKey(api: AxiosInstance, id: string, consume: (key: string) => void): Promise<ReadKey> {
  const { data } = await api.post(`${base}/${encodeURIComponent(id)}/transcript-key`);
  if (!obj(data) || !str(data.api_key) || !data.api_key.startsWith("clio_tr_")) return invalid();
  const metadata = parseReadKey(data.transcript_key);
  consume(data.api_key);
  return metadata;
}
export function parseOptions(v: unknown): Options {
  if (!obj(v) || typeof v.enabled !== "boolean" || !Array.isArray(v.event_types) || !v.event_types.every(str) || !Array.isArray(v.allowed_hosts) || !v.allowed_hosts.every(str)) return invalid();
  return { enabled: v.enabled, event_types: [...v.event_types], allowed_hosts: [...v.allowed_hosts] };
}
export function parseDelivery(v: unknown): Delivery {
  if (!obj(v) || !str(v.id) || !str(v.event_id) || !["Pending", "Sending", "Delivered", "Failed", "Cancelled"].includes(String(v.status)) || !Number.isSafeInteger(v.attempts) || Number(v.attempts) < 0 || !date(v.available_at) || !(v.http_status === null || (Number.isInteger(v.http_status) && Number(v.http_status) >= 100 && Number(v.http_status) <= 599)) || !(v.error === null || typeof v.error === "string") || !obj(v.event) || v.event.event_id !== v.event_id || !str(v.event.event_type) || !date(v.event.occurred_at) || !obj(v.event.data) || ![v.event.data.transcript_id, v.event.data.file_id, v.event.data.submission_id].every(str)) return invalid();
  const e = v.event, d = e.data as Record<string, string>;
  return { id: v.id, event_id: v.event_id, status: String(v.status), attempts: Number(v.attempts), available_at: v.available_at, http_status: v.http_status as number | null, error: v.error as string | null, event: { event_id: v.event_id, event_type: e.event_type as string, occurred_at: e.occurred_at as string, data: { transcript_id: d.transcript_id, file_id: d.file_id, submission_id: d.submission_id } } };
}
export function parsePage<T>(v: unknown, parse: (item: unknown) => T): Page<T> {
  if (!obj(v) || !Array.isArray(v.items) || v.items.length > 25 || typeof v.has_more !== "boolean") return invalid();
  return { items: v.items.map(parse), has_more: v.has_more };
}
export const base = "/webhooks/subscriptions";
export async function fetchSubscriptions(api: AxiosInstance, page: number, signal?: AbortSignal) { return parsePage((await api.get(base, { params: { offset: (page - 1) * 25, limit: 25 }, signal })).data, parseSubscription); }
export async function fetchDeliveries(api: AxiosInstance, id: string, page: number, signal?: AbortSignal) { return parsePage((await api.get(`${base}/${encodeURIComponent(id)}/deliveries`, { params: { offset: (page - 1) * 25, limit: 25 }, signal })).data, parseDelivery); }
// Consume the one-time secret before returning sanitized data to mutation caches.
export async function registerSubscription(api: AxiosInstance, event_type: string, callback_url: string, consume: (secret: string, subscription: Subscription) => void) {
  const { data, status } = await api.post(base, { event_type, callback_url });
  const subscription = parseSubscription(data);
  if (status === 201) { if (!str(data.signing_secret) || !data.signing_secret.startsWith("whsec_")) return invalid(); consume(data.signing_secret, subscription); }
  return subscription;
}
export function callbackError(value: string, hosts: string[]): string | null {
  try { const url = new URL(value); if (url.protocol !== "https:" || url.username || url.password || url.hash || url.port || !hosts.includes(url.hostname)) return "Use an HTTPS URL on an allowed host, without credentials or a fragment."; } catch { return "Enter a valid HTTPS callback URL."; }
  return null;
}
export function webhookError(error: unknown): string {
  if (isAxiosError(error)) {
    const status = error.response?.status;
    if (status === 401) return "Your session was not accepted. Sign in again.";
    if (status === 404) return "This subscription or delivery is no longer available. Refresh the page.";
    if (status === 409) return "This action is no longer available. Refresh to see the latest status.";
    if (status === 422) return "Check the event and callback URL. Use an allowed HTTPS host on port 443 without credentials or a fragment.";
    if (status === 503) return "Webhooks are temporarily unavailable. Please retry later.";
    return "The request could not be confirmed. Refresh before retrying; a registration may already exist. If its secret was lost, disable and reactivate it.";
  }
  return error instanceof Error ? error.message : "Webhooks could not be loaded.";
}
