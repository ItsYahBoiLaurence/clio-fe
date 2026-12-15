import assert from "node:assert/strict";
import test from "node:test";
import { AxiosError, type AxiosAdapter } from "axios";
import { AuthenticationRequiredError, createApiClient } from "../src/lib/api.ts";

test("each request uses the current session token", async () => {
  let token = "first-session-token";
  const headers: unknown[] = [];
  const client = createApiClient("https://api.example.test", async () => token);
  client.defaults.adapter = async (config) => {
    headers.push(config.headers.get("Authorization"));
    return { data: {}, status: 200, statusText: "OK", headers: {}, config };
  };
  await client.get("/auth/me");
  token = "refreshed-session-token";
  await client.get("/auth/me");
  assert.deepEqual(headers, ["Bearer first-session-token", "Bearer refreshed-session-token"]);
});

test("a missing token prevents the request from reaching the API", async () => {
  const client = createApiClient("https://api.example.test", async () => null);
  let requests = 0;
  client.defaults.adapter = async () => { requests++; throw new Error("Unexpected request"); };
  await assert.rejects(client.get("/auth/me"), AuthenticationRequiredError);
  assert.equal(requests, 0);
});

test("token retrieval failure prevents unauthenticated requests", async () => {
  const failure = new Error("Session unavailable");
  const client = createApiClient("https://api.example.test", async () => { throw failure; });
  client.defaults.adapter = async () => { throw new Error("Unexpected request"); };
  await assert.rejects(client.get("/auth/me"), (error) => error === failure);
});

test("a rejected session is returned to the caller without automatic retry", async () => {
  let requests = 0;
  const adapter: AxiosAdapter = async (config) => {
    requests++;
    throw new AxiosError("Unauthorized", "ERR_BAD_REQUEST", config, undefined, {
      data: {}, status: 401, statusText: "Unauthorized", headers: {}, config,
    });
  };
  const client = createApiClient("https://api.example.test", async () => "session-token");
  client.defaults.adapter = adapter;
  await assert.rejects(client.get("/auth/me"), (error) => error instanceof AxiosError && error.response?.status === 401);
  assert.equal(requests, 1);
});
