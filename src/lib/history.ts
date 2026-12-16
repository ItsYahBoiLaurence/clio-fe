import { isAxiosError, type AxiosInstance } from "axios";
import type { Submission } from "./uploads.ts";
export interface HistorySubmission extends Submission { uploader_id: string; created_at: string; description: string | null; captured_on: string | null }
export interface HistoryPage { items: HistorySubmission[]; has_more: boolean }
const object = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null;
export function historyPage(value: unknown): number { const n = Number(value); return Number.isSafeInteger(n) && n > 0 && n <= Math.floor(Number.MAX_SAFE_INTEGER / 25) ? n : 1; }
export function parseHistory(data: unknown): HistoryPage {
  if (!object(data) || typeof data.has_more !== "boolean" || !Array.isArray(data.items) || data.items.length > 25 || !data.items.every(r => object(r) && typeof r.id === "string" && !!r.id && typeof r.title === "string" && !!r.title && typeof r.uploader_id === "string" && !!r.uploader_id && typeof r.created_at === "string" && Number.isFinite(Date.parse(r.created_at)) && (r.description === null || typeof r.description === "string") && (r.captured_on === null || (typeof r.captured_on === "string" && /^\d{4}-\d{2}-\d{2}$/.test(r.captured_on))) && ["documents", "videos"].includes(String(r.kind)) && ["Uploading", "Incomplete", "Expired", "Saved"].includes(String(r.status)) && Array.isArray(r.files) && r.files.length > 0 && r.files.every(f => object(f) && typeof f.id === "string" && !!f.id && typeof f.filename === "string" && !!f.filename && Number.isSafeInteger(f.size_bytes) && Number(f.size_bytes) > 0 && typeof f.stored === "boolean" && (r.status !== "Saved" || f.stored)))) throw new Error("The service returned invalid upload history. Please refresh.");
  return data as unknown as HistoryPage;
}
export async function fetchHistory(api: AxiosInstance, page: number, signal?: AbortSignal): Promise<HistoryPage> {
  const { data } = await api.get("/submissions", { params: { scope: "mine", offset: (historyPage(page) - 1) * 25 }, signal });
  return parseHistory(data);
}
export async function downloadUrl(api: AxiosInstance, submission: HistorySubmission, fileId: string): Promise<string> {
  if (submission.status !== "Saved" || !submission.files.some(f => f.id === fileId && f.stored)) throw new Error("Files are available only after the submission is Saved.");
  const { data } = await api.get(`/submissions/${encodeURIComponent(submission.id)}/files/${encodeURIComponent(fileId)}/access`, { params: { download: true } });
  if (!object(data) || typeof data.url !== "string") throw new Error("The service returned an invalid download link.");
  let url: URL;
  try { url = new URL(data.url); } catch { throw new Error("The service returned an invalid download link."); }
  if (url.protocol !== "https:" || url.username || url.password) throw new Error("The service returned an invalid download link.");
  return url.href;
}
export function historyError(error: unknown): string {
  if (isAxiosError(error)) {
    if (error.response?.status === 401) return "Your session was not accepted. Please sign in again.";
    if (error.response?.status === 403) return "You do not have access to this upload.";
    if (error.response?.status === 503) return "Upload history is temporarily unavailable. Please retry later.";
    return "We could not reach your uploads. Check your connection and retry.";
  }
  return error instanceof Error ? error.message : "Could not load your uploads. Please retry.";
}
export function fileSize(bytes: number): string { return new Intl.NumberFormat(undefined, { maximumFractionDigits: 1 }).format(bytes < 1e6 ? bytes / 1000 : bytes / 1e6) + (bytes < 1e6 ? " KB" : " MB"); }
