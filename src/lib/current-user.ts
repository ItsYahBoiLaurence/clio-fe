import type { AxiosInstance } from "axios";

export interface CurrentUser {
  user_id: string;
}

export async function fetchCurrentUser(
  api: AxiosInstance,
  signal?: AbortSignal,
): Promise<CurrentUser> {
  const { data } = await api.get<unknown>("/auth/me", { signal });
  if (
    typeof data !== "object" || data === null ||
    !("user_id" in data) || typeof data.user_id !== "string" ||
    !data.user_id.trim()
  ) {
    throw new Error("The API returned an invalid current-user response.");
  }
  return { user_id: data.user_id };
}
