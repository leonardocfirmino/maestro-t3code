import { MAESTRO_WS_METHODS } from "@t3tools/contracts";
import { Atom } from "effect/unstable/reactivity";

import {
  createAtomCommandScheduler,
  createEnvironmentRpcCommand,
  createEnvironmentRpcQueryAtomFamily,
} from "./runtime.ts";
import type { EnvironmentRegistry } from "../connection/registry.ts";

/**
 * Client state for the first Maestro seam.
 *
 * The module deliberately exposes only the addon status and contract
 * validation until wave execution has a T3-native workspace/provider adapter.
 * That keeps the client interface honest while still making the addon usable
 * from web, desktop, and mobile runtimes.
 */
export function createMaestroEnvironmentAtoms<R, E>(
  runtime: Atom.AtomRuntime<EnvironmentRegistry | R, E>,
) {
  return {
    status: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:maestro:status",
      tag: MAESTRO_WS_METHODS.getStatus,
      staleTimeMs: 30_000,
    }),
    validateContract: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:maestro:validate-contract",
      tag: MAESTRO_WS_METHODS.validateContract,
      scheduler: createAtomCommandScheduler(),
      concurrency: {
        mode: "singleFlight",
        key: ({ environmentId, input }) => JSON.stringify([environmentId, input.markdown]),
      },
    }),
  };
}
