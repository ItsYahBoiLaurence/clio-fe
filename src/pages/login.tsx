import { SignIn } from "@clerk/react";

export default function Login() {
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-8 bg-background px-4 py-12">
      <header className="text-center">
        <p className="mb-4 text-sm font-semibold tracking-[0.25em] text-primary uppercase">
          Clio
        </p>
        <h1 className="text-3xl font-semibold tracking-tight">Welcome back</h1>
        <p className="mt-3 text-sm text-muted-foreground">
          Sign in to your workspace. Access is by invitation only.
        </p>
      </header>
      <SignIn
        routing="hash"
        forceRedirectUrl="/"
        signUpForceRedirectUrl="/"
        appearance={{
          elements: {
            footer: "hidden",
          },
          variables: {
            colorPrimary: "var(--primary)",
            colorBackground: "var(--card)",
            colorForeground: "var(--card-foreground)",
            colorInput: "var(--background)",
            colorInputForeground: "var(--foreground)",
            fontFamily: "Inter Variable, sans-serif",
            borderRadius: "0.625rem",
          },
        }}
        fallback={<p role="status">Loading sign in…</p>}
      />
      <p className="max-w-sm text-center text-xs text-muted-foreground">
        Need access? Contact your Clio administrator for an invitation.
      </p>
    </main>
  );
}
