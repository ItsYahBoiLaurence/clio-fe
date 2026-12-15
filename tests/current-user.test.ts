import assert from "node:assert/strict";
import test from "node:test";
import { AxiosError } from "axios";
import { createApiClient } from "../src/lib/api.ts";
import { fetchCurrentUser } from "../src/lib/current-user.ts";

test("current-user request sends the Clerk token and returns the backend identity", async () => {
  const api = createApiClient("https://api.example.test", async () => "session-token");
  const controller = new AbortController();
  api.defaults.adapter = async (config) => {
    assert.equal(config.url, "/auth/me");
    assert.equal(config.headers.get("Authorization"), "Bearer session-token");
    assert.equal(config.signal, controller.signal);
    return { data: { user_id: "user_test" }, status: 200, statusText: "OK", headers: {}, config };
  };
  assert.deepEqual(await fetchCurrentUser(api, controller.signal), { user_id: "user_test" });
});

test("an invalid successful response does not establish an authenticated API connection", async () => {
  const api = createApiClient("https://api.example.test", async () => "session-token");
  for (const data of [null, [], {}, { user_id: 42 }, { user_id: "" }, { user_id: " " }]) {
    api.defaults.adapter = async (config) => ({ data, status: 200, statusText: "OK", headers: {}, config });
    await assert.rejects(fetchCurrentUser(api), /invalid current-user response/);
  }
});

test("authentication service failures reach the query without being treated as success", async () => {
  const api = createApiClient("https://api.example.test", async () => "session-token");
  api.defaults.adapter = async (config) => {
    throw new AxiosError("Service unavailable", "ERR_BAD_RESPONSE", config, undefined, {
      data: { detail: "Authentication service unavailable" },
      status: 503, statusText: "Service Unavailable", headers: {}, config,
    });
  };
  await assert.rejects(fetchCurrentUser(api), (error) => error instanceof AxiosError && error.response?.status === 503);
});
