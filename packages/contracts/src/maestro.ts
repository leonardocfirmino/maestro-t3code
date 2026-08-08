import * as Schema from "effect/Schema";

export const MAESTRO_WS_METHODS = {
  getStatus: "maestro.getStatus",
  validateContract: "maestro.validateContract",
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
