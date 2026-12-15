import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { createRouter, RouterProvider } from "@tanstack/react-router";
import { ClerkProvider } from "@clerk/react";
import { AuthErrorBoundary } from "./components/auth-error-boundary";

import { routeTree } from "./routeTree.gen";
import "./index.css";

const router = createRouter({
  routeTree,
  defaultPreload: "intent",
});

declare module "@tanstack/react-router" {
  interface Register {
    router: typeof router;
  }
}

const publishableKey = import.meta.env.VITE_CLERK_PUBLISHABLE_KEY;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AuthErrorBoundary>
      {publishableKey ? (
        <ClerkProvider
          publishableKey={publishableKey}
          signInUrl="/login"
          signInForceRedirectUrl="/"
          signUpForceRedirectUrl="/"
          afterSignOutUrl="/login"
          appearance={{
            options: {
              unsafe_disableDevelopmentModeWarnings: true,
            },
          }}
        >
          <RouterProvider router={router} />
        </ClerkProvider>
      ) : (
        <main className="flex min-h-svh flex-col items-center justify-center gap-4 px-6 text-center">
          <h1 className="text-2xl font-semibold">
            Clio needs to be configured
          </h1>
          <p role="alert">
            Set VITE_CLERK_PUBLISHABLE_KEY in .env.local and restart the
            development server.
          </p>
        </main>
      )}
    </AuthErrorBoundary>
  </StrictMode>,
);
