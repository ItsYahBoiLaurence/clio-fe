import { useMemo } from "react";
import { useAuth } from "@clerk/react";
import { createApiClient } from "../lib/api";

export function useApiClient() {
  const { getToken } = useAuth();
  return useMemo(
    () => createApiClient(import.meta.env.VITE_API_BASE_URL || "http://localhost:8000", getToken),
    [getToken],
  );
}
