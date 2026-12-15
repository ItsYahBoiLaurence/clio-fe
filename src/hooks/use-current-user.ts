import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "./use-api-client";

export function useCurrentUser() {
  const { userId, sessionId, isSignedIn } = useAuth();
  const api = useApiClient();
  return useQuery({
    queryKey: ["current-user", userId, sessionId],
    enabled: Boolean(isSignedIn),
    queryFn: async ({ signal }): Promise<unknown> => {
      // The endpoint is agreed; its response schema has not been supplied yet.
      const response = await api.get<unknown>("/auth/me", { signal });
      return response.data;
    },
    retry: false,
    refetchOnWindowFocus: false,
  });
}
