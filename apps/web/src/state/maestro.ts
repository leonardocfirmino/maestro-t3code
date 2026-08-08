import { createMaestroEnvironmentAtoms } from "@t3tools/client-runtime/state/maestro";

import { connectionAtomRuntime } from "../connection/runtime";

export const maestroEnvironment = createMaestroEnvironmentAtoms(connectionAtomRuntime);
