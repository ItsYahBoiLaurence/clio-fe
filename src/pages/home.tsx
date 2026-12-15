import { UserButton } from "@clerk/react";
import { isAxiosError } from "axios";
import { Button } from "../components/ui/button";
import { AuthenticationRequiredError } from "../lib/api";
import { useCurrentUser } from "../hooks/use-current-user";

export default function Home() {
  const { isPending, isError, error, refetch, isFetching } = useCurrentUser();
  const unauthorized = error instanceof AuthenticationRequiredError || (isAxiosError(error) && error.response?.status === 401);
  const forbidden = isAxiosError(error) && error.response?.status === 403;
  return (
    <main className="mx-auto min-h-svh max-w-5xl px-6 py-8">
      <header className="flex items-center justify-between border-b pb-6">
        <p className="text-lg font-semibold tracking-[0.2em] text-primary uppercase">Clio</p>
        <UserButton />
      </header>
      <section className="mx-auto max-w-xl py-20">
        <h1 className="text-3xl font-semibold tracking-tight">Your workspace</h1>
        <p className="mt-3 text-muted-foreground">Welcome to Clio.</p>
        <div className="mt-8 border bg-card p-6 text-card-foreground">
          {isPending ? <p role="status">Connecting to your workspace…</p> : isError ? (
            <div className="space-y-4">
              <p role="alert">{unauthorized ? "Your session was not accepted. Sign out using the account menu and sign in again." : forbidden ? "Your account does not have access. Contact your administrator." : "We couldn’t connect to your workspace. Please try again."}</p>
              <Button variant="outline" disabled={isFetching} onClick={() => void refetch()}>{isFetching ? "Trying…" : "Try again"}</Button>
            </div>
          ) : <p role="status">You’re signed in and connected to your workspace.</p>}
        </div>
      </section>
    </main>
  );
}
