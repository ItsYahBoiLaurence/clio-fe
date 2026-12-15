import { useAuth } from "@clerk/react";
import { useQuery } from "@tanstack/react-query";
import { useApiClient } from "./use-api-client";
import { fetchCurrentUser } from "../lib/current-user";

export function useCurrentUser() {
  const { userId, sessionId, isSignedIn } = useAuth();
  const api = useApiClient();
  return useQuery({
    queryKey: ["current-user", userId, sessionId],
    enabled: Boolean(isSignedIn),
    queryFn: ({ signal }) => fetchCurrentUser(api, signal),
    retry: false,
    refetchOnWindowFocus: false,
  });
}
