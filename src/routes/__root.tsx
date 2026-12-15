import { createRootRoute } from "@tanstack/react-router";
import { AuthenticatedLayout } from "../components/authenticated-layout";

export const Route = createRootRoute({
  component: AuthenticatedLayout,
});
