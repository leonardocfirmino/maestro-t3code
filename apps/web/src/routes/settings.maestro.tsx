import { createFileRoute } from "@tanstack/react-router";

import { MaestroSettingsPanel } from "../components/settings/MaestroSettingsPanel";

export const Route = createFileRoute("/settings/maestro")({
  component: MaestroSettingsPanel,
});
