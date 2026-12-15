import { useEffect, useState } from "react";
import { Button } from "./ui/button";

export function AuthLoading() {
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    const timer = window.setTimeout(() => setSlow(true), 15_000);
    return () => window.clearTimeout(timer);
  }, []);
  return (
    <main className="flex min-h-svh flex-col items-center justify-center gap-5 px-6 text-center">
      <p role="status">{slow ? "Signing in is taking longer than expected. Check your connection and try again." : "Loading your session…"}</p>
      {slow && <Button onClick={() => window.location.reload()}>Try again</Button>}
    </main>
  );
}
