import { MAESTRO_WS_METHODS } from "@t3tools/contracts";
import { Atom } from "effect/unstable/reactivity";

import {
  createAtomCommandScheduler,
  createEnvironmentRpcCommand,
  createEnvironmentRpcQueryAtomFamily,
  createEnvironmentRpcSubscriptionAtomFamily,
} from "./runtime.ts";
import type { EnvironmentRegistry } from "../connection/registry.ts";

export function createMaestroEnvironmentAtoms<R, E>(
  runtime: Atom.AtomRuntime<EnvironmentRegistry | R, E>,
) {
  const commandScheduler = createAtomCommandScheduler();
  return {
    status: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:maestro:status",
      tag: MAESTRO_WS_METHODS.getStatus,
      staleTimeMs: 30_000,
    }),
    validateContract: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:maestro:validate-contract",
      tag: MAESTRO_WS_METHODS.validateContract,
      scheduler: commandScheduler,
      concurrency: {
        mode: "singleFlight",
        key: ({ environmentId, input }) => JSON.stringify([environmentId, input.markdown]),
      },
    }),
    startWave: createEnvironmentRpcCommand(runtime, {
      label: "environment-data:maestro:start-wave",
      tag: MAESTRO_WS_METHODS.startWave,
      scheduler: commandScheduler,
      concurrency: {
        mode: "serial",
        key: ({ environmentId }) => environmentId,
      },
    }),
    getRun: createEnvironmentRpcQueryAtomFamily(runtime, {
      label: "environment-data:maestro:get-run",
      tag: MAESTRO_WS_METHODS.getRun,
      staleTimeMs: 0,
      refreshIntervalMs: 750,
    }),
    events: createEnvironmentRpcSubscriptionAtomFamily(runtime, {
      label: "environment-data:maestro:run-events",
      tag: MAESTRO_WS_METHODS.subscribeRun,
    }),
  };
}
