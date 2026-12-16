import { WorkspaceHeader } from "../components/workspace-header";
import { UploadWorkspace } from "../components/upload-workspace";

export default function Home() {
  return (
    <main className="mx-auto min-h-svh max-w-5xl px-6 py-8">
      <WorkspaceHeader />
      <UploadWorkspace />
    </main>
  );
}
