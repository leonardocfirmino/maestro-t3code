import { randomUUID } from "node:crypto";
import { spawn, type ChildProcess } from "node:child_process";
import { existsSync, statSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import { join, resolve } from "node:path";

import { validateContract, type ContractValidation } from "./contract.ts";

export type MaestroRunMode = "demo" | "process";
export type MaestroRunStatus = "queued" | "running" | "done" | "error";
export type MaestroRunPhase =
  | "queued"
  | "planning"
  | "approval"
  | "workers"
  | "merge"
  | "verify"
  | "review"
  | "process"
  | "done"
  | "error";

export type MaestroRunEvent = {
  readonly sequence: number;
  readonly timestamp: number;
  readonly phase: MaestroRunPhase;
  readonly detail?: string;
};

export type MaestroRunSnapshot = {
  readonly runId: string;
  readonly mode: MaestroRunMode;
  readonly repo: string;
  readonly status: MaestroRunStatus;
  readonly startedAt: number;
  readonly finishedAt: number | null;
  readonly events: ReadonlyArray<MaestroRunEvent>;
  readonly output: ReadonlyArray<string>;
  readonly error: string | null;
};

export type MaestroStartWaveInput = {
  readonly mode: MaestroRunMode;
  readonly repo: string;
  readonly contractMd?: string;
  readonly request?: string;
};

export const DEFAULT_DEMO_CONTRACT = `---
wave: t3-addon-demo
base_branch: main
merge_order: [db, api]
verify: ["true"]
agents:
  - name: db
    task: simular o trabalho do worker de dados
    files_allowed: ["pkg/db/**"]
  - name: api
    task: simular o trabalho do worker de API
    files_allowed: ["pkg/api/**"]
---
Contrato local para testar o addon sem chamar um LLM ou alterar o repositório.`;

export interface MaestroExecutionRuntime {
  readonly validateContract: (markdown: string) => ContractValidation;
  readonly startWave: (input: MaestroStartWaveInput) => Promise<{ readonly runId: string }>;
  readonly getRun: (runId: string) => MaestroRunSnapshot | undefined;
  readonly subscribeRun: (
    runId: string,
    afterSequence: number,
    listener: (event: MaestroRunEvent) => void,
  ) => () => void;
}

export interface MaestroExecutionRuntimeOptions {
  /** Absolute path to the existing Maestro Bun entrypoint for `process` mode. */
  readonly cliPath?: string;
  /** Executable used to launch the existing Maestro entrypoint. */
  readonly bunBin?: string;
  /** Where process-mode contract files are kept for post-run inspection. */
  readonly dataDir?: string;
}

type RunListener = (event: MaestroRunEvent) => void;

interface RunRecord {
  snapshot: MaestroRunSnapshot;
  nextSequence: number;
  listeners: Set<RunListener>;
  child?: ChildProcess;
  timer?: ReturnType<typeof setTimeout>;
}

const DEMO_STEPS: ReadonlyArray<{
  readonly phase: Exclude<MaestroRunPhase, "queued" | "done" | "error" | "process">;
  readonly detail: string;
}> = [
  { phase: "planning", detail: "contrato recebido e validado" },
  { phase: "approval", detail: "aprovação automática do addon" },
  { phase: "workers", detail: "2 workers isolados executando em paralelo" },
  { phase: "merge", detail: "merge_order: db → api" },
  { phase: "verify", detail: "verify: true" },
  { phase: "review", detail: "revisão final concluída" },
];

function snapshotOf(record: RunRecord): MaestroRunSnapshot {
  return {
    ...record.snapshot,
    events: [...record.snapshot.events],
    output: [...record.snapshot.output],
  };
}

function errorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause);
}

function repoIsDirectory(repo: string): boolean {
  try {
    return existsSync(repo) && statSync(repo).isDirectory();
  } catch {
    return false;
  }
}

/**
 * Runtime seam for the addon. Demo mode is deliberately deterministic so the
 * web client can exercise the complete wave lifecycle without credentials.
 * Process mode delegates the real worker/merge/gate implementation to the
 * existing Maestro CLI through a safe argv-based child process.
 */
export function createMaestroExecutionRuntime(
  options: MaestroExecutionRuntimeOptions = {},
): MaestroExecutionRuntime {
  const runs = new Map<string, RunRecord>();

  const appendEvent = (record: RunRecord, phase: MaestroRunPhase, detail?: string): void => {
    const event: MaestroRunEvent = {
      sequence: record.nextSequence++,
      timestamp: Date.now(),
      phase,
      ...(detail === undefined ? {} : { detail }),
    };
    record.snapshot = {
      ...record.snapshot,
      events: [...record.snapshot.events, event].slice(-250),
    };
    for (const listener of [...record.listeners]) listener(event);
  };

  const appendOutput = (record: RunRecord, chunk: string): void => {
    const lines = chunk
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);
    if (lines.length === 0) return;
    record.snapshot = {
      ...record.snapshot,
      output: [...record.snapshot.output, ...lines].slice(-250),
    };
    for (const line of lines) appendEvent(record, "process", line);
  };

  const finish = (record: RunRecord, status: "done" | "error", detail?: string): void => {
    if (record.snapshot.status === "done" || record.snapshot.status === "error") return;
    if (record.timer !== undefined) clearTimeout(record.timer);
    record.snapshot = {
      ...record.snapshot,
      status,
      finishedAt: Date.now(),
      error: status === "error" ? (detail ?? "A wave process failed.") : null,
    };
    appendEvent(record, status === "done" ? "done" : "error", detail);
  };

  const startDemo = (record: RunRecord): void => {
    let index = 0;
    const tick = () => {
      if (index >= DEMO_STEPS.length) {
        finish(record, "done", "demo concluído — nenhum arquivo foi alterado");
        return;
      }
      const step = DEMO_STEPS[index++]!;
      record.snapshot = { ...record.snapshot, status: "running" };
      appendEvent(record, step.phase, step.detail);
      record.timer = setTimeout(tick, 260);
    };
    record.timer = setTimeout(tick, 180);
  };

  const startProcess = async (
    record: RunRecord,
    input: MaestroStartWaveInput,
    contractMd: string,
  ): Promise<void> => {
    const cliPath = options.cliPath ?? process.env.MAESTRO_CLI_PATH;
    if (!cliPath) {
      finish(record, "error", "MAESTRO_CLI_PATH não foi configurado para o modo process.");
      return;
    }
    const repo = resolve(input.repo);
    if (!repoIsDirectory(repo)) {
      finish(record, "error", `repo não existe ou não é diretório: ${repo}`);
      return;
    }

    try {
      const dataDir = options.dataDir ?? join(homedir(), ".maestro-t3code", "waves");
      const runDir = join(dataDir, record.snapshot.runId);
      await mkdir(runDir, { recursive: true });
      const contractPath = join(runDir, "contract.md");
      const args = [resolve(cliPath), "wave", "--repo", repo, "--yes", "--no-observe"];
      if (contractMd.trim()) {
        await writeFile(contractPath, contractMd, "utf8");
        args.push("--contract", contractPath);
      } else if (input.request?.trim()) {
        args.push(input.request.trim());
      }

      record.snapshot = { ...record.snapshot, status: "running" };
      appendEvent(record, "planning", "iniciando o Maestro CLI existente");
      const child = spawn(options.bunBin ?? process.env.MAESTRO_BUN_BIN ?? "bun", args, {
        cwd: repo,
        env: process.env,
        stdio: ["ignore", "pipe", "pipe"],
      });
      record.child = child;
      child.stdout?.on("data", (chunk: Buffer | string) => appendOutput(record, String(chunk)));
      child.stderr?.on("data", (chunk: Buffer | string) => appendOutput(record, String(chunk)));
      child.once("error", (cause) => finish(record, "error", errorMessage(cause)));
      child.once("close", (code) => {
        if (code === 0) finish(record, "done", "Maestro CLI concluído");
        else finish(record, "error", `Maestro CLI encerrou com código ${code ?? "desconhecido"}`);
      });
    } catch (cause) {
      finish(record, "error", errorMessage(cause));
    }
  };

  return {
    validateContract,
    startWave: async (input) => {
      const contractMd = input.contractMd?.trim() ?? "";
      const effectiveContract =
        input.mode === "demo" && !contractMd ? DEFAULT_DEMO_CONTRACT : contractMd;
      if (effectiveContract) {
        const validation = validateContract(effectiveContract);
        if (!validation.valid) throw new Error(validation.errors.join("; "));
      } else if (!input.request?.trim()) {
        throw new Error("contractMd ou request é obrigatório");
      }

      if (input.mode === "process" && !repoIsDirectory(resolve(input.repo))) {
        throw new Error(`repo não existe ou não é diretório: ${resolve(input.repo)}`);
      }

      const runId = randomUUID();
      const record: RunRecord = {
        snapshot: {
          runId,
          mode: input.mode,
          repo: input.repo,
          status: "queued",
          startedAt: Date.now(),
          finishedAt: null,
          events: [],
          output: [],
          error: null,
        },
        nextSequence: 1,
        listeners: new Set(),
      };
      runs.set(runId, record);
      appendEvent(record, "queued", input.mode === "demo" ? "modo demo" : "modo process");
      if (input.mode === "demo") startDemo(record);
      else void startProcess(record, input, effectiveContract);
      return { runId };
    },
    getRun: (runId) => {
      const record = runs.get(runId);
      return record === undefined ? undefined : snapshotOf(record);
    },
    subscribeRun: (runId, afterSequence, listener) => {
      const record = runs.get(runId);
      if (record === undefined) throw new Error(`run não encontrado: ${runId}`);
      for (const event of record.snapshot.events) {
        if (event.sequence > afterSequence) listener(event);
      }
      record.listeners.add(listener);
      return () => record.listeners.delete(listener);
    },
  };
}
