import test from "node:test";
import assert from "node:assert/strict";
import { AxiosError } from "axios";
import { createApiClient } from "../src/lib/api.ts";
import { callbackError, fetchSubscriptions, parseOptions, parsePage, parseSubscription, parseDelivery, registerSubscription, webhookError, generateReadKey } from "../src/lib/webhooks.ts";
const subscription = { id: "sub", event_type: "clio.transcript.ready.v1", callback_url: "https://receiver.example/hook", active: true, created_at: "2026-12-16T00:00:00Z" };
test("read-key generation consumes secret once and returns only safe metadata", async () => {
  const metadata = { id: "key-id", created_at: subscription.created_at, revoked: false };
  const api = createApiClient("https://api.test", async () => "session");
  api.defaults.adapter = async config => {
    assert.equal(config.url, "/webhooks/subscriptions/sub/transcript-key");
    assert.equal(config.headers.get("Authorization"), "Bearer session");
    return { config, data: { api_key: "clio_tr_secret", transcript_key: metadata }, status: 200, statusText: "OK", headers: {} };
  };
  let consumed = 0;
  assert.deepEqual(await generateReadKey(api, "sub", key => { assert.equal(key, "clio_tr_secret"); consumed++; }), metadata);
  assert.equal(consumed, 1);
  assert.deepEqual(parseSubscription({ ...subscription, transcript_key: { ...metadata, api_key: "must-not-cache" } }).transcript_key, metadata);
});
test("options and pages validate responses and strip unexpected secret fields", () => {
  assert.deepEqual(parseOptions({ enabled: false, event_types: [subscription.event_type], allowed_hosts: [] }), { enabled: false, event_types: [subscription.event_type], allowed_hosts: [] });
  assert.throws(() => parseOptions({ enabled: "false" }));
  const result = parsePage({ items: [{ ...subscription, signing_secret: "must-not-cache" }], has_more: true }, parseSubscription);
  assert.deepEqual(result, { items: [subscription], has_more: true });
  assert.throws(() => parsePage({ items: [], has_more: "yes" }, parseSubscription));
  assert.throws(() => parseSubscription({ ...subscription, created_at: "invalid" }));
});
test("requests use pagination, cancellation and the current authenticated session", async () => {
  const api = createApiClient("https://api.test", async () => "current");
  const signal = new AbortController().signal;
  api.defaults.adapter = async config => {
    assert.equal(config.url, "/webhooks/subscriptions"); assert.equal(config.headers.get("Authorization"), "Bearer current");
    assert.deepEqual(config.params, { offset: 25, limit: 25 }); assert.equal(config.signal, signal);
    return { config, data: { items: [], has_more: false }, status: 200, statusText: "OK", headers: {} };
  };
  assert.deepEqual(await fetchSubscriptions(api, 2, signal), { items: [], has_more: false });
});
test("new secrets are consumed separately and never returned to mutation caches; duplicate creation has no secret", async () => {
  const api = createApiClient("https://api.test", async () => "current"); let calls = 0; let secrets = 0;
  api.defaults.adapter = async config => {
    assert.equal(config.method, "post"); assert.deepEqual(JSON.parse(config.data), { event_type: subscription.event_type, callback_url: subscription.callback_url });
    return { config, data: calls++ ? subscription : { ...subscription, signing_secret: "whsec_test" }, status: calls === 1 ? 201 : 200, statusText: "OK", headers: {} };
  };
  const consume = (secret: string) => { assert.equal(secret, "whsec_test"); secrets++; };
  assert.deepEqual(await registerSubscription(api, subscription.event_type, subscription.callback_url, consume), subscription);
  assert.deepEqual(await registerSubscription(api, subscription.event_type, subscription.callback_url, consume), subscription);
  assert.equal(secrets, 1);
});
test("callback validation and delivery parsing reject unsafe or malformed data", () => {
  assert.equal(callbackError(subscription.callback_url, ["receiver.example"]), null);
  for (const url of ["http://receiver.example", "https://other.example", "https://user:pass@receiver.example", "https://receiver.example/#fragment", "https://receiver.example:8000/"]) assert.ok(callbackError(url, ["receiver.example"]));
  assert.throws(() => parseDelivery({ id: "delivery", status: "unexpected" }));
  assert.match(webhookError(new Error("Invalid response")), /Invalid response/);
});
test("registration permits future hostnames and validation feedback does not require DNS", async () => {
  const callback = "https://future.receiver.example/webhooks/clio";
  assert.equal(callbackError(callback, ["future.receiver.example"]), null);
  const api = createApiClient("https://api.test", async () => "current");
  api.defaults.adapter = async config => ({ config, data: { ...subscription, callback_url: callback, signing_secret: "whsec_future" }, status: 201, statusText: "Created", headers: {} });
  const saved = await registerSubscription(api, subscription.event_type, callback, () => {});
  assert.equal(saved.callback_url, callback);
  const error = new AxiosError("Unprocessable", undefined, undefined, undefined, { data: {}, status: 422, statusText: "Unprocessable", headers: {}, config: {} as never });
  assert.match(webhookError(error), /allowed HTTPS host/);
  assert.doesNotMatch(webhookError(error), /resolve/);
});
