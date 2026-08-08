import { parse as parseYaml } from "yaml";

export type WaveAgent = {
  readonly name: string;
  readonly task: string;
  readonly files_allowed: ReadonlyArray<string>;
  readonly files_forbidden?: ReadonlyArray<string>;
  readonly model?: string;
};

export type Contract = {
  readonly wave: string;
  readonly base_branch: string;
  readonly merge_order: ReadonlyArray<string>;
  readonly verify: ReadonlyArray<string>;
  readonly agents: ReadonlyArray<WaveAgent>;
  readonly interfaces?: string;
  readonly traps?: string;
  readonly body: string;
};

export type ContractValidation = {
  readonly valid: boolean;
  readonly errors: ReadonlyArray<string>;
  readonly wave: string | null;
  readonly agentCount: number;
};

type RecordValue = Record<string, unknown>;

function isRecord(value: unknown): value is RecordValue {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringValue(record: RecordValue, key: string): string | undefined {
  const value = record[key];
  return typeof value === "string" ? value : undefined;
}

function stringArrayValue(record: RecordValue, key: string): ReadonlyArray<string> | undefined {
  const value = record[key];
  return Array.isArray(value) && value.every((item) => typeof item === "string")
    ? value
    : undefined;
}

function staticPrefix(pattern: string): string {
  const cut = pattern.search(/[*?[{]/);
  const head = cut === -1 ? pattern : pattern.slice(0, cut);
  if (head.endsWith("/")) return head;
  const slash = head.lastIndexOf("/");
  return slash === -1 ? "" : head.slice(0, slash + 1);
}

function scopeOverlaps(agents: ReadonlyArray<WaveAgent>): ReadonlyArray<string> {
  const errors: string[] = [];
  for (let i = 0; i < agents.length; i++) {
    for (let j = i + 1; j < agents.length; j++) {
      const left = agents[i]!;
      const right = agents[j]!;
      for (const leftPattern of left.files_allowed) {
        for (const rightPattern of right.files_allowed) {
          const leftPrefix = staticPrefix(leftPattern);
          const rightPrefix = staticPrefix(rightPattern);
          if (leftPrefix.startsWith(rightPrefix) || rightPrefix.startsWith(leftPrefix)) {
            errors.push(
              `escopo sobreposto: ${left.name}(${leftPattern}) × ${right.name}(${rightPattern})`,
            );
          }
        }
      }
    }
  }
  return errors;
}

function parseAgents(value: unknown, errors: string[]): ReadonlyArray<WaveAgent> {
  if (!Array.isArray(value) || value.length === 0) {
    errors.push("`agents` obrigatório e não-vazio");
    return [];
  }

  const agents: WaveAgent[] = [];
  for (const raw of value) {
    const record = isRecord(raw) ? raw : {};
    const name = stringValue(record, "name") ?? "";
    const task = stringValue(record, "task") ?? "";
    const filesAllowed = stringArrayValue(record, "files_allowed");
    const filesForbidden = stringArrayValue(record, "files_forbidden");
    const model = stringValue(record, "model");

    if (!/^[a-z0-9][a-z0-9-]*$/.test(name)) {
      errors.push(`agente sem name kebab-case: ${JSON.stringify(name || undefined)}`);
    }
    if (!task.trim()) errors.push(`agente ${name || "?"}: task vazia`);
    if (!filesAllowed?.length) {
      errors.push(`agente ${name || "?"}: files_allowed obrigatório e não-vazio`);
    }
    if ("files_forbidden" in record && filesForbidden === undefined) {
      errors.push(`agente ${name || "?"}: files_forbidden deve ser uma lista de strings`);
    }
    if ("model" in record && model === undefined) {
      errors.push(`agente ${name || "?"}: model deve ser string`);
    }

    agents.push({
      name,
      task,
      files_allowed: filesAllowed ?? [],
      ...(filesForbidden === undefined ? {} : { files_forbidden: filesForbidden }),
      ...(model === undefined ? {} : { model }),
    });
  }

  const names = agents.map((agent) => agent.name);
  if (new Set(names).size !== names.length) errors.push("nomes de agente duplicados");
  return agents;
}

export function parseContract(markdown: string): {
  contract?: Contract;
  errors: ReadonlyArray<string>;
} {
  const errors: string[] = [];
  const match = markdown.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n?([\s\S]*)$/);
  if (!match) return { errors: ["frontmatter YAML ausente (bloco --- ... --- no topo)"] };
  const frontmatterText = match[1] ?? "";
  const body = match[2] ?? "";

  let frontmatter: unknown;
  try {
    frontmatter = parseYaml(frontmatterText);
  } catch (error) {
    return { errors: [`YAML inválido: ${String(error)}`] };
  }
  if (!isRecord(frontmatter)) return { errors: ["frontmatter vazio"] };

  const wave = stringValue(frontmatter, "wave");
  const baseBranch = stringValue(frontmatter, "base_branch");
  const mergeOrder = stringArrayValue(frontmatter, "merge_order");
  const verify = stringArrayValue(frontmatter, "verify");
  const agents = parseAgents(frontmatter.agents, errors);

  if (!wave || !/^[a-z0-9][a-z0-9-]*$/.test(wave)) errors.push("`wave` obrigatório, kebab-case");
  if (baseBranch === undefined) errors.push("`base_branch` obrigatório");
  if (!mergeOrder?.length) errors.push("`merge_order` obrigatório");
  if (!verify?.length) errors.push("`verify` obrigatório (ao menos 1 comando, ex: typecheck)");

  const names = agents.map((agent) => agent.name);
  for (const name of mergeOrder ?? []) {
    if (!names.includes(name)) errors.push(`merge_order referencia agente inexistente: ${name}`);
  }
  for (const name of names) {
    if (!(mergeOrder ?? []).includes(name)) errors.push(`agente fora do merge_order: ${name}`);
  }
  errors.push(...scopeOverlaps(agents));

  if (errors.length || wave === undefined || baseBranch === undefined || !mergeOrder || !verify) {
    return { errors };
  }

  return {
    errors: [],
    contract: {
      wave,
      base_branch: baseBranch,
      merge_order: mergeOrder,
      verify,
      agents,
      ...(typeof frontmatter.interfaces === "string" ? { interfaces: frontmatter.interfaces } : {}),
      ...(typeof frontmatter.traps === "string" ? { traps: frontmatter.traps } : {}),
      body: body.trim(),
    },
  };
}

export function validateContract(markdown: string): ContractValidation {
  const result = parseContract(markdown);
  return {
    valid: result.errors.length === 0,
    errors: result.errors,
    wave: result.contract?.wave ?? null,
    agentCount: result.contract?.agents.length ?? 0,
  };
}
