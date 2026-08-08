import { validateContract, type ContractValidation } from "./contract.ts";

export * from "./contract.ts";

export const MAESTRO_ADDON_ID = "maestro" as const;
export const MAESTRO_ADDON_VERSION = "0.1.0" as const;
export const MAESTRO_ADDON_CAPABILITIES = ["contract-validation"] as const;

export type MaestroAddonStatus = {
  readonly id: typeof MAESTRO_ADDON_ID;
  readonly version: string;
  readonly status: "ready";
  readonly capabilities: ReadonlyArray<string>;
};

export interface MaestroAddon {
  readonly status: () => MaestroAddonStatus;
  readonly validateContract: (markdown: string) => ContractValidation;
}

export function createMaestroAddon(input: { readonly version?: string } = {}): MaestroAddon {
  const version = input.version ?? MAESTRO_ADDON_VERSION;
  return {
    status: () => ({
      id: MAESTRO_ADDON_ID,
      version,
      status: "ready",
      capabilities: MAESTRO_ADDON_CAPABILITIES,
    }),
    validateContract,
  };
}
