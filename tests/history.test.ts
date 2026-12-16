import test from "node:test";
import assert from "node:assert/strict";
import { createApiClient } from "../src/lib/api.ts";
import { downloadUrl, fetchHistory, historyPage, parseHistory, type HistorySubmission } from "../src/lib/history.ts";
const item: HistorySubmission = { id: "submission", uploader_id: "user", title: "Notes", kind: "documents", created_at: "2026-12-15T10:00:00Z", captured_on: null, description: null, status: "Saved", files: [{ id: "file", filename: "notes.txt", size_bytes: 12, stored: true }] };
test("history requests personal scope, page offset, cancellation, and current Clerk token", async () => {
  const api = createApiClient("https://api.test", async () => "token"); const signal = new AbortController().signal;
  api.defaults.adapter = async config => {
    assert.equal(config.url, "/submissions"); assert.deepEqual(config.params, { scope: "mine", offset: 25 }); assert.equal(config.signal, signal); assert.equal(config.headers.get("Authorization"), "Bearer token");
    return { config, data: { items: [item], has_more: true }, status: 200, statusText: "OK", headers: {} };
  };
  assert.deepEqual((await fetchHistory(api, 2, signal)).items, [item]);
});
test("history rejects malformed responses and unconfirmed Saved files", () => {
  for (const data of [null, {}, { items: [item], has_more: "yes" }, { items: [{ ...item, created_at: "bad" }], has_more: false }, { items: [{ ...item, files: [{ ...item.files[0], stored: false }] }], has_more: false }]) assert.throws(() => parseHistory(data), /invalid upload history/);
  assert.deepEqual(parseHistory({ items: [], has_more: false }), { items: [], has_more: false });
});
test("page normalization prevents invalid offsets", () => {
  for (const value of [undefined, -1, 0, "bad", 1.5, Infinity, Number.MAX_SAFE_INTEGER]) assert.equal(historyPage(value), 1);
  assert.equal(historyPage("3"), 3);
});
test("downloads request a fresh authenticated link on every click and reject unsafe URLs", async () => {
  const api = createApiClient("https://api.test", async () => "token"); let calls = 0;
  api.defaults.adapter = async config => {
    calls++; assert.equal(config.url, "/submissions/submission/files/file/access"); assert.deepEqual(config.params, { download: true }); assert.equal(config.headers.get("Authorization"), "Bearer token");
    return { config, data: { url: `https://storage.test/file?signature=${calls}` }, status: 200, statusText: "OK", headers: {} };
  };
  assert.notEqual(await downloadUrl(api, item, "file"), await downloadUrl(api, item, "file"));
  await assert.rejects(downloadUrl(api, { ...item, status: "Incomplete" }, "file")); assert.equal(calls, 2);
  api.defaults.adapter = async config => ({ config, data: { url: "javascript:alert(1)" }, status: 200, statusText: "OK", headers: {} });
  await assert.rejects(downloadUrl(api, item, "file"), /invalid download link/);
});
