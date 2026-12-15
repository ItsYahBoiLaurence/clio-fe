import { UserButton } from "@clerk/react";
import { UploadWorkspace } from "../components/upload-workspace";

export default function Home() {
  return (
    <main className="mx-auto min-h-svh max-w-5xl px-6 py-8">
      <header className="flex items-center justify-between border-b pb-6">
        <p className="text-lg font-semibold tracking-[0.2em] text-primary uppercase">
          Clio
        </p>
        <UserButton />
      </header>
      <UploadWorkspace />
    </main>
  );
}
