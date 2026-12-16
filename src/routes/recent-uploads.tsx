import { createFileRoute } from "@tanstack/react-router";
import RecentUploads from "../pages/recent-uploads";
import { historyPage } from "../lib/history";
export const Route = createFileRoute("/recent-uploads")({ validateSearch: (search: Record<string, unknown>) => ({ page: historyPage(search.page) }), component: RecentUploads });
