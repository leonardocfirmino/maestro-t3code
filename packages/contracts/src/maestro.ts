import * as Schema from "effect/Schema";

export const MAESTRO_WS_METHODS = {
  getStatus: "maestro.getStatus",
  validateContract: "maestro.validateContract",
  startWave: "maestro.startWave",
  getRun: "maestro.getRun",
  subscribeRun: "maestro.subscribeRun",
} as const;

export const MaestroAddonStatus = Schema.Struct({
  id: Schema.Literal("maestro"),
  version: Schema.String,
  status: Schema.Literal("ready"),
  capabilities: Schema.Array(Schema.String),
});
export type MaestroAddonStatus = typeof MaestroAddonStatus.Type;

export const MaestroValidateContractInput = Schema.Struct({
  markdown: Schema.String,
});

export const MaestroContractValidation = Schema.Struct({
  valid: Schema.Boolean,
  errors: Schema.Array(Schema.String),
  wave: Schema.NullOr(Schema.String),
  agentCount: Schema.Number,
});
export type MaestroContractValidation = typeof MaestroContractValidation.Type;

export const MaestroRunMode = Schema.Literals(["demo", "process"]);
export type MaestroRunMode = typeof MaestroRunMode.Type;

export const MaestroRunStatus = Schema.Literals(["queued", "running", "done", "error"]);
export type MaestroRunStatus = typeof MaestroRunStatus.Type;

export const MaestroRunPhase = Schema.Literals([
  "queued",
  "planning",
  "approval",
  "workers",
  "merge",
  "verify",
  "review",
  "process",
  "done",
  "error",
]);
export type MaestroRunPhase = typeof MaestroRunPhase.Type;

export const MaestroRunEvent = Schema.Struct({
  sequence: Schema.Number,
  timestamp: Schema.Number,
  phase: MaestroRunPhase,
  detail: Schema.optionalKey(Schema.String),
});
export type MaestroRunEvent = typeof MaestroRunEvent.Type;

export const MaestroStartWaveInput = Schema.Struct({
  mode: MaestroRunMode,
  repo: Schema.String,
  contractMd: Schema.optionalKey(Schema.String),
  request: Schema.optionalKey(Schema.String),
});
export type MaestroStartWaveInput = typeof MaestroStartWaveInput.Type;

export const MaestroStartWaveResult = Schema.Struct({
  runId: Schema.String,
});
export type MaestroStartWaveResult = typeof MaestroStartWaveResult.Type;

export const MaestroGetRunInput = Schema.Struct({
  runId: Schema.String,
});
export type MaestroGetRunInput = typeof MaestroGetRunInput.Type;

export const MaestroSubscribeRunInput = Schema.Struct({
  runId: Schema.String,
  afterSequence: Schema.optionalKey(Schema.Number),
});
export type MaestroSubscribeRunInput = typeof MaestroSubscribeRunInput.Type;

export const MaestroRunSnapshot = Schema.Struct({
  runId: Schema.String,
  mode: MaestroRunMode,
  repo: Schema.String,
  status: MaestroRunStatus,
  startedAt: Schema.Number,
  finishedAt: Schema.NullOr(Schema.Number),
  events: Schema.Array(MaestroRunEvent),
  output: Schema.Array(Schema.String),
  error: Schema.NullOr(Schema.String),
});
export type MaestroRunSnapshot = typeof MaestroRunSnapshot.Type;

export class MaestroRunError extends Schema.TaggedErrorClass<MaestroRunError>()("MaestroRunError", {
  detail: Schema.String,
}) {
  override get message(): string {
    return this.detail;
  }
}
