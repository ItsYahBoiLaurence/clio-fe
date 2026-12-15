import { useState, type ReactNode } from "react";
import { useAuth } from "@clerk/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Navigate, Outlet, useRouterState } from "@tanstack/react-router";
import { AuthLoading } from "./auth-status";

export function AuthenticatedLayout() {
  const { isLoaded, isSignedIn, sessionId } = useAuth();
  const pathname = useRouterState({ select: (state) => state.location.pathname });
  if (!isLoaded) return <AuthLoading />;
  if (!isSignedIn && pathname !== "/login") return <Navigate to="/login" replace />;
  if (isSignedIn && pathname === "/login") return <Navigate to="/" replace />;
  return (
    <SessionQueries key={sessionId ?? "signed-out"}>
      <Outlet />
    </SessionQueries>
  );
}

function SessionQueries({ children }: { children: ReactNode }) {
  // A different session gets a fresh cache, including after sign-out.
  const [client] = useState(() => new QueryClient({
    defaultOptions: { mutations: { retry: false } },
  }));
  return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
}
