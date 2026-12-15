import assert from "node:assert/strict";
import test from "node:test";
import axios, { AxiosError, type AxiosAdapter, type InternalAxiosRequestConfig } from "axios";
import { createApiClient } from "../src/lib/api.ts";
import { fetchUploadPolicy, readSubmission, selectionError, uploadError, uploadSubmission, type UploadAttempt, type Submission, type FileProgress } from "../src/lib/uploads.ts";

const policy = { extensions: ["txt"], max_files: 2, max_file_bytes: 10, max_total_bytes: 12 };

test("503 feedback retains selections and directs persistent failures to the administrator", () => {
  const error = new AxiosError("Unavailable", "ERR_BAD_RESPONSE", undefined, undefined, { status: 503, statusText: "Unavailable", headers: {}, config: {} as InternalAxiosRequestConfig, data: { detail: "private diagnostic" } });
  const message = uploadError(error);
  assert.match(message, /selections are kept/);
  assert.match(message, /administrator/);
  assert.doesNotMatch(message, /private diagnostic/);
});
const response = (config: InternalAxiosRequestConfig, data: unknown) => ({ config, data, status: 200, statusText: "OK", headers: {} });
function setup(count = 1) {
  const files = Array.from({ length: count }, (_, i) => new File(["abcdefg"], `${i}.txt`));
  const attempt: UploadAttempt = { key: "stable-key", kind: "documents", manifest: { title: "Meeting", description: null, captured_on: null, files: files.map(f => ({ filename: f.name, size_bytes: f.size })) }, checkpoints: {} };
  const submission: Submission = { id: "submission", kind: "documents", title: "Meeting", status: "Uploading", files: files.map((f, i) => ({ id: `file${i}`, filename: f.name, size_bytes: f.size, stored: false })) };
  const api = createApiClient("https://api.test", async () => "private-clerk-token");
  const storage = axios.create();
  const calls: string[] = [], chunks: number[] = [];
  let loseCreation = false, loseConfirmation = false, failPart = false;
  api.defaults.adapter = async config => {
    assert.equal(config.headers.get("Authorization"), "Bearer private-clerk-token");
    calls.push(`${config.method} ${config.url}`);
    if (config.url === "/submissions/documents") {
      assert.equal(config.headers.get("Idempotency-Key"), "stable-key");
      if (loseCreation) { loseCreation = false; throw new Error("Creation response lost"); }
      return response(config, structuredClone(submission));
    }
    if (config.method === "get") return response(config, structuredClone(submission));
    if (config.url?.endsWith("/activity")) return response(config, { ok: true });
    const index = Number(config.url?.match(/file(\d+)/)?.[1]);
    if (config.url?.endsWith("/parts")) {
      const start = config.params.start;
      return response(config, { stored: false, part_bytes: 3, part_count: 3, parts: Array.from({ length: 4 - start }, (_, n) => ({ number: start + n, url: `https://storage.test/${index}/${start + n}` })) });
    }
    assert.ok(config.url?.endsWith("/complete"));
    submission.files[index].stored = true;
    submission.status = submission.files.every(f => f.stored) ? "Saved" : "Uploading";
    if (loseConfirmation) { loseConfirmation = false; throw new Error("Confirmation response lost"); }
    return response(config, structuredClone(submission));
  };
  storage.defaults.adapter = async config => {
    assert.equal(config.headers.get("Authorization"), undefined);
    assert.equal(config.headers.get("Content-Type"), "application/octet-stream");
    const blob = config.data as Blob;
    chunks.push(blob.size);
    if (failPart && config.url?.endsWith("/2")) { failPart = false; throw new Error("Offline"); }
    config.onUploadProgress?.({ loaded: blob.size, bytes: blob.size, lengthComputable: true });
    return response(config, null);
  };
  const progress: FileProgress[] = [];
  const run = (signal = new AbortController().signal) => uploadSubmission(api, attempt, files, signal, (_, p) => progress.push(p), storage);
  return { files, attempt, submission, api, storage, calls, chunks, progress, run, loseCreation: () => { loseCreation = true; }, loseConfirmation: () => { loseConfirmation = true; }, failPart: () => { failPart = true; } };
}

test("selection validation uses server policy for extension, count, per-file and total sizes", () => {
  assert.equal(selectionError([{ name: "a.TXT", size: 5 }], policy), undefined);
  for (const files of [[{ name: "a.exe", size: 1 }], [{ name: "a.txt", size: 0 }], [{ name: "../a.txt", size: 1 }], [{ name: "a.txt", size: 11 }], [{ name: "a.txt", size: 7 }, { name: "b.txt", size: 7 }], Array.from({ length: 3 }, () => ({ name: "a.txt", size: 1 }))]) assert.ok(selectionError(files, policy));
});

test("policy rejects malformed service responses", async () => {
  const api = axios.create();
  for (const data of [null, {}, { documents: policy, videos: { ...policy, max_files: -1 } }]) {
    api.defaults.adapter = async config => response(config, data);
    await assert.rejects(fetchUploadPolicy(api), /invalid limits/);
  }
  api.defaults.adapter = async config => response(config, { documents: policy, videos: policy });
  assert.deepEqual(await fetchUploadPolicy(api), { documents: policy, videos: policy });
});

test("multipart uploads slice each file, omit Clerk credentials at storage, and wait for group confirmation", async () => {
  const s = setup(2);
  const result = await s.run();
  assert.equal(result.status, "Saved");
  assert.deepEqual(s.chunks, [3, 3, 1, 3, 3, 1]);
  assert.equal(s.calls.filter(c => c.endsWith("/complete")).length, 2);
  assert.ok(s.progress.some(p => p.phase === "Confirming"));
  assert.equal(s.progress.at(-1)?.phase, "Uploaded");
});

test("an explicit retry retains the creation idempotency key after a lost response", async () => {
  const s = setup(); s.loseCreation();
  await assert.rejects(s.run(), /Creation response lost/);
  assert.equal(s.calls.filter(c => c === "post /submissions/documents").length, 1);
  assert.equal((await s.run()).status, "Saved");
  assert.equal(s.attempt.key, "stable-key");
});

test("failed parts are retried with fresh URLs without reuploading acknowledged parts", async () => {
  const s = setup(); s.failPart();
  await assert.rejects(s.run(), /Offline/);
  assert.equal(s.attempt.checkpoints.file0.next, 2);
  assert.equal(s.progress.at(-1)?.bytes, 3);
  assert.equal((await s.run()).status, "Saved");
  assert.deepEqual(s.chunks, [3, 3, 3, 1]);
});

test("lost confirmation is reconciled on retry without uploading bytes again", async () => {
  const s = setup(); s.loseConfirmation();
  await assert.rejects(s.run(), /Confirmation response lost/);
  assert.equal((await s.run()).status, "Saved");
  assert.deepEqual(s.chunks, [3, 3, 1]);
});

test("cancellation prevents creation and storage requests", async () => {
  const s = setup(); const controller = new AbortController(); controller.abort();
  await assert.rejects(s.run(controller.signal));
  assert.deepEqual(s.calls, []); assert.deepEqual(s.chunks, []);
});

test("retry confirms a transferred file when confirmation failed before the server saved it", async () => {
  const s = setup(); const original = s.api.defaults.adapter as AxiosAdapter;
  let failed = false;
  s.api.defaults.adapter = async config => {
    if (!failed && config.url?.endsWith("/complete")) { failed = true; throw new Error("Server disconnected"); }
    return original(config);
  };
  await assert.rejects(s.run(), /Server disconnected/);
  assert.equal(s.attempt.checkpoints.file0.confirming, true);
  assert.equal(s.submission.files[0].stored, false);
  assert.equal((await s.run()).status, "Saved");
  assert.deepEqual(s.chunks, [3, 3, 1]);
});

test("expired storage URLs surface for explicit retry without an automatic retry", async () => {
  const s = setup(); let requests = 0;
  const fail: AxiosAdapter = async config => { requests++; throw new AxiosError("Expired", "ERR_BAD_REQUEST", config, undefined, { ...response(config, {}), status: 403 }); };
  s.storage.defaults.adapter = fail;
  await assert.rejects(s.run(), error => error instanceof AxiosError && error.response?.status === 403);
  assert.equal(requests, 1);
});

test("a claimed Saved response cannot succeed with unstored or mismatched files", () => {
  const s = setup();
  assert.throws(() => readSubmission({ ...s.submission, status: "Saved" }, s.attempt), /invalid confirmation/);
  assert.throws(() => readSubmission({ ...s.submission, files: [] }, s.attempt), /invalid confirmation/);
});
