import { validateContract, type ContractValidation } from "./contract.ts";
import {
  createMaestroExecutionRuntime,
  type MaestroExecutionRuntime,
  type MaestroExecutionRuntimeOptions,
  type MaestroRunSnapshot,
  type MaestroStartWaveInput,
} from "./execution.ts";

export * from "./contract.ts";
export * from "./execution.ts";

export const MAESTRO_ADDON_ID = "maestro" as const;
export const MAESTRO_ADDON_VERSION = "0.2.0" as const;
export const MAESTRO_ADDON_CAPABILITIES = [
  "contract-validation",
  "wave-execution",
  "demo-mode",
] as const;

export type MaestroAddonStatus = {
  readonly id: typeof MAESTRO_ADDON_ID;
  readonly version: string;
  readonly status: "ready";
  readonly capabilities: ReadonlyArray<string>;
};

export interface MaestroAddon {
  readonly status: () => MaestroAddonStatus;
  readonly validateContract: (markdown: string) => ContractValidation;
  readonly startWave: (input: MaestroStartWaveInput) => Promise<{ readonly runId: string }>;
  readonly getRun: (runId: string) => MaestroRunSnapshot | undefined;
  readonly subscribeRun: MaestroExecutionRuntime["subscribeRun"];
}

export function createMaestroAddon(
  input: {
    readonly version?: string;
    readonly execution?: MaestroExecutionRuntime;
  } & MaestroExecutionRuntimeOptions = {},
): MaestroAddon {
  const version = input.version ?? MAESTRO_ADDON_VERSION;
  const execution = input.execution ?? createMaestroExecutionRuntime(input);
  return {
    status: () => ({
      id: MAESTRO_ADDON_ID,
      version,
      status: "ready",
      capabilities: MAESTRO_ADDON_CAPABILITIES,
    }),
    validateContract,
    startWave: execution.startWave,
    getRun: execution.getRun,
    subscribeRun: execution.subscribeRun,
  };
}
