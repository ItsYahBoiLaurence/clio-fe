import { createFileRoute } from "@tanstack/react-router";
import Webhooks from "../pages/webhooks";
import { historyPage } from "../lib/history";
export const Route = createFileRoute("/webhooks")({ validateSearch: (search: Record<string, unknown>) => ({ page: historyPage(search.page) }), component: Webhooks });
