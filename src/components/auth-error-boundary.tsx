import { Component, type ReactNode } from "react";
import { Button } from "./ui/button";

export class AuthErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    if (this.state.failed) {
      return (
        <main className="flex min-h-svh flex-col items-center justify-center gap-5 px-6 text-center">
          <h1 className="text-2xl font-semibold">Unable to open Clio</h1>
          <p role="alert">We couldn’t load your session. Please try again.</p>
          <Button onClick={() => window.location.reload()}>Try again</Button>
        </main>
      );
    }
    return this.props.children;
  }
}
