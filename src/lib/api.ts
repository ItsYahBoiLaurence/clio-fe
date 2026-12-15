import axios from "axios";

export class AuthenticationRequiredError extends Error {
  constructor() {
    super("Please sign in again to continue.");
    this.name = "AuthenticationRequiredError";
  }
}

export function createApiClient(
  baseURL: string,
  getToken: () => Promise<string | null>,
) {
  const client = axios.create({ baseURL, timeout: 30_000 });

  client.interceptors.request.use(async (config) => {
    const token = await getToken();
    if (!token) throw new AuthenticationRequiredError();
    config.headers.set("Authorization", `Bearer ${token}`);
    return config;
  });

  return client;
}
