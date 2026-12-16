import { UserButton } from "@clerk/react";
import { Link } from "@tanstack/react-router";
export function WorkspaceHeader() {
  const style = "text-sm text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-ring";
  return <header className="flex flex-wrap items-center justify-between gap-5 border-b pb-6">
    <p className="text-lg font-semibold uppercase tracking-[0.2em] text-primary">Clio</p>
    <nav aria-label="Workspace" className="flex flex-wrap gap-5">
      <Link to="/" className={style} activeOptions={{ exact: true }} activeProps={{ className: "text-sm font-semibold text-primary", "aria-current": "page" }}>Upload</Link>
      <Link to="/recent-uploads" search={{ page: 1 }} className={style} activeProps={{ className: "text-sm font-semibold text-primary", "aria-current": "page" }}>Recent uploads</Link>
      <Link to="/webhooks" search={{ page: 1 }} className={style} activeProps={{ className: "text-sm font-semibold text-primary", "aria-current": "page" }}>Webhooks</Link>
    </nav>
    <UserButton />
  </header>;
}
