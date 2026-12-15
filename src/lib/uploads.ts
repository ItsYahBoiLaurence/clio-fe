import axios, { isAxiosError, type AxiosInstance } from "axios";
import { AuthenticationRequiredError } from "./api.ts";

export type UploadKind = "documents" | "videos";
export interface Policy { extensions: string[]; max_file_bytes: number; max_files: number; max_total_bytes: number }
export type UploadPolicy = Record<UploadKind, Policy>;
export interface Manifest { title: string; description: string | null; captured_on: string | null; files: { filename: string; size_bytes: number }[] }
export interface Submission {
  id: string; title: string; kind: UploadKind; status: "Uploading" | "Incomplete" | "Saved" | "Expired";
  files: { id: string; filename: string; size_bytes: number; stored: boolean }[];
}
export type FilePhase = "Selected" | "Uploading" | "Confirming" | "Uploaded" | "Failed";
export interface FileProgress { phase: FilePhase; bytes: number }
export interface UploadAttempt {
  key: string; manifest: Manifest; kind: UploadKind; submission?: Submission;
  checkpoints: Record<string, { next: number; bytes: number; confirming: boolean }>;
}

function object(value: unknown): value is Record<string, unknown> { return typeof value === "object" && value !== null; }
function positive(value: unknown): value is number { return Number.isSafeInteger(value) && Number(value) > 0; }

export async function fetchUploadPolicy(api: AxiosInstance, signal?: AbortSignal): Promise<UploadPolicy> {
  const { data } = await api.get<unknown>("/upload-policy", { signal });
  if (!object(data) || !["documents", "videos"].every(kind => {
    const p = data[kind];
    return object(p) && Array.isArray(p.extensions) && p.extensions.length > 0 && p.extensions.every(e => typeof e === "string" && /^[a-z0-9]+$/.test(e)) && positive(p.max_file_bytes) && positive(p.max_files) && positive(p.max_total_bytes);
  })) throw new Error("The upload service returned invalid limits. Try loading them again.");
  return data as UploadPolicy;
}

export function readSubmission(data: unknown, attempt: UploadAttempt): Submission {
  if (!object(data) || typeof data.id !== "string" || !data.id || data.kind !== attempt.kind || typeof data.title !== "string" ||
      !["Uploading", "Incomplete", "Saved", "Expired"].includes(String(data.status)) || !Array.isArray(data.files) || data.files.length !== attempt.manifest.files.length ||
      !data.files.every((f, i) => object(f) && typeof f.id === "string" && !!f.id && typeof f.stored === "boolean" && f.filename === attempt.manifest.files[i].filename && f.size_bytes === attempt.manifest.files[i].size_bytes) ||
      new Set(data.files.map(f => f.id)).size !== data.files.length || (attempt.submission && data.id !== attempt.submission.id) ||
      (data.status === "Saved" && !data.files.every(f => f.stored))) throw new Error("The upload service returned an invalid confirmation. Retry to check your submission.");
  return data as unknown as Submission;
}

export function selectionError(files: readonly Pick<File, "name" | "size">[], p: Policy): string | undefined {
  if (files.length > p.max_files) return `Choose at most ${p.max_files} files.`;
  if (files.reduce((n, f) => n + f.size, 0) > p.max_total_bytes) return "The selected files exceed the total size limit.";
  for (const f of files) {
    if (!f.name || f.name.length > 255 || [...f.name].some(c => c.charCodeAt(0) < 32 || c === "/" || c === "\\")) return "A filename is invalid. Rename the file and select it again.";
    if (!p.extensions.includes(f.name.split(".").pop()!.toLowerCase())) return `${f.name}: this file format is not supported.`;
    if (!f.size) return `${f.name}: empty files cannot be uploaded.`;
    if (f.size > p.max_file_bytes) return `${f.name}: this file exceeds the size limit.`;
  }
}

export function uploadError(error: unknown): string {
  if (error instanceof AuthenticationRequiredError || (isAxiosError(error) && error.response?.status === 401)) return "Your session was not accepted. Sign out and sign in again.";
  if (isAxiosError(error)) {
    if (error.response?.status === 403) return "Upload access was denied or the upload link expired. Retry; if it continues, contact your administrator.";
    if (error.response?.status === 409) return typeof error.response.data?.detail === "string" ? error.response.data.detail : "This submission cannot continue. Start a new submission.";
    if (error.response?.status === 422) return typeof error.response.data?.detail === "string" ? error.response.data.detail : "Check your title, date, and selected files against the upload limits.";
    if (error.response?.status === 503) return "The upload service is unavailable. Your selections are kept here. If this continues, contact your administrator to check the upload service configuration.";
    return "The upload was interrupted. Check your connection and retry. Keep this page open to retain your files.";
  }
  return error instanceof Error ? error.message : "The upload failed. Please retry.";
}

// This client deliberately has no Clerk interceptor. Signed URLs authorize storage PUTs.
const storageClient = axios.create({ timeout: 0, withCredentials: false });

export async function uploadSubmission(
  api: AxiosInstance, attempt: UploadAttempt, files: File[], signal: AbortSignal,
  report: (index: number, progress: FileProgress) => void, storageApi: AxiosInstance = storageClient,
): Promise<Submission> {
  let currentIndex = 0;
  const activity = (failed: boolean) => attempt.submission && api.post(`/submissions/${encodeURIComponent(attempt.submission.id)}/activity`, { failed }, { timeout: 10_000 }).catch(() => {});
  let heartbeat: ReturnType<typeof setInterval> | undefined;
  try {
    signal.throwIfAborted();
    if (!attempt.submission) {
      const { data } = await api.post<unknown>(`/submissions/${attempt.kind}`, attempt.manifest, { headers: { "Idempotency-Key": attempt.key }, signal });
      attempt.submission = readSubmission(data, attempt);
    } else {
      const { data } = await api.get<unknown>(`/submissions/${encodeURIComponent(attempt.submission.id)}`, { signal });
      attempt.submission = readSubmission(data, attempt);
    }
    if (attempt.submission.status === "Expired") throw new Error("This upload expired. Start a new submission.");
    heartbeat = setInterval(() => { void activity(false); }, 60_000);
    const sid = encodeURIComponent(attempt.submission.id);
    for (let i = 0; i < files.length; i++) {
      currentIndex = i;
      const file = files[i], remote = attempt.submission.files[i];
      if (remote.stored) { report(i, { phase: "Uploaded", bytes: file.size }); continue; }
      const checkpoint = attempt.checkpoints[remote.id] ??= { next: 1, bytes: 0, confirming: false };
      const path = `/submissions/${sid}/files/${encodeURIComponent(remote.id)}`;
      if (!checkpoint.confirming) {
        let batch: { number: number; url: string }[] = [], fetched = 0;
        let partBytes = 0, partCount = 0;
        while (true) {
          signal.throwIfAborted();
          if (!batch.length || Date.now() - fetched > 14 * 60_000) {
            const { data } = await api.post(`${path}/parts`, null, { params: { start: checkpoint.next }, signal });
            if (data?.stored === true) { checkpoint.confirming = true; break; }
            if (!object(data) || !positive(data.part_bytes) || !positive(data.part_count) || data.part_count !== Math.ceil(file.size / data.part_bytes) || !Array.isArray(data.parts) || !data.parts.length || !data.parts.every((p, n) => object(p) && p.number === checkpoint.next + n && typeof p.url === "string" && p.url.startsWith("https://"))) throw new Error("The upload service returned invalid upload instructions. Retry the upload.");
            partBytes = data.part_bytes; partCount = data.part_count; batch = data.parts; fetched = Date.now();
          }
          const part = batch.shift()!;
          const chunk = file.slice((part.number - 1) * partBytes, Math.min(part.number * partBytes, file.size));
          report(i, { phase: "Uploading", bytes: checkpoint.bytes });
          await storageApi.put(part.url, chunk, { signal, headers: { "Content-Type": "application/octet-stream" }, onUploadProgress: e => report(i, { phase: "Uploading", bytes: checkpoint.bytes + Math.min(e.loaded, chunk.size) }) });
          checkpoint.bytes += chunk.size; checkpoint.next++;
          if (part.number === partCount) { checkpoint.confirming = true; break; }
        }
      }
      report(i, { phase: "Confirming", bytes: file.size });
      const { data } = await api.post<unknown>(`${path}/complete`, null, { signal });
      attempt.submission = readSubmission(data, attempt);
      if (!attempt.submission.files[i].stored) throw new Error("Storage has not confirmed this file yet. Retry confirmation.");
      report(i, { phase: "Uploaded", bytes: file.size });
    }
    if (attempt.submission.status !== "Saved") throw new Error("Your submission is awaiting storage confirmation. Retry to check it.");
    return attempt.submission;
  } catch (error) {
    const failedFile = attempt.submission?.files[currentIndex];
    report(currentIndex, { phase: "Failed", bytes: failedFile ? attempt.checkpoints[failedFile.id]?.bytes ?? 0 : 0 });
    void activity(true);
    throw error;
  } finally { if (heartbeat) clearInterval(heartbeat); }
}
