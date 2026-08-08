import { useEffect, useState } from "react";
import { AlertCircleIcon, CheckCircle2Icon, PlayIcon, WorkflowIcon } from "lucide-react";
import type {
  MaestroContractValidation,
  MaestroRunEvent,
  MaestroRunSnapshot,
} from "@t3tools/contracts";

import { Button } from "../ui/button";
import { Textarea } from "../ui/textarea";
import { SettingsPageContainer, SettingsSection } from "./settingsLayout";
import { useEnvironmentQuery } from "../../state/query";
import { usePrimaryEnvironmentId } from "../../state/environments";
import { maestroEnvironment } from "../../state/maestro";
import { useAtomCommand } from "../../state/use-atom-command";

const DEFAULT_CONTRACT = `---
wave: t3-addon-demo
base_branch: main
merge_order: [db, api]
verify: ["true"]
agents:
  - name: db
    task: simular o trabalho do worker de dados
    files_allowed: ["pkg/db/**"]
  - name: api
    task: simular o trabalho de API
    files_allowed: ["pkg/api/**"]
---
Contrato local para testar o addon sem chamar um LLM.`;

const phaseLabels: Record<MaestroRunEvent["phase"], string> = {
  queued: "Fila",
  planning: "Planejamento",
  approval: "Aprovação",
  workers: "Workers",
  merge: "Merge",
  verify: "Verificação",
  review: "Review",
  process: "CLI",
  done: "Concluído",
  error: "Erro",
};

function statusLabel(snapshot: MaestroRunSnapshot | null): string {
  if (snapshot === null) return "Nenhuma wave iniciada";
  if (snapshot.status === "done") return "Concluída";
  if (snapshot.status === "error") return "Falhou";
  return snapshot.status === "queued" ? "Na fila" : "Executando";
}

export function MaestroSettingsPanel() {
  const environmentId = usePrimaryEnvironmentId();
  const [contract, setContract] = useState(DEFAULT_CONTRACT);
  const [repo, setRepo] = useState(".");
  const [runId, setRunId] = useState<string | null>(null);
  const [events, setEvents] = useState<ReadonlyArray<MaestroRunEvent>>([]);
  const [validation, setValidation] = useState<MaestroContractValidation | null>(null);
  const [commandError, setCommandError] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);

  const addon = useEnvironmentQuery(
    environmentId === null ? null : maestroEnvironment.status({ environmentId, input: {} }),
  );
  const run = useEnvironmentQuery(
    environmentId !== null && runId !== null
      ? maestroEnvironment.getRun({ environmentId, input: { runId } })
      : null,
  );
  const event = useEnvironmentQuery(
    environmentId !== null && runId !== null
      ? maestroEnvironment.events({ environmentId, input: { runId } })
      : null,
  );
  const validate = useAtomCommand(maestroEnvironment.validateContract, { reportFailure: false });
  const startWave = useAtomCommand(maestroEnvironment.startWave, { reportFailure: false });

  useEffect(() => {
    setEvents([]);
    setValidation(null);
    setCommandError(null);
  }, [runId]);

  useEffect(() => {
    const next = event.data;
    if (next === null) return;
    setEvents((current) =>
      current.some((item) => item.sequence === next.sequence) ? current : [...current, next],
    );
  }, [event.data]);

  const handleValidate = async () => {
    if (environmentId === null) return;
    setCommandError(null);
    const result = await validate({ environmentId, input: { markdown: contract } });
    if (result._tag === "Failure") {
      setCommandError("Não foi possível validar o contrato neste ambiente.");
      return;
    }
    setValidation(result.value);
  };

  const handleStart = async (mode: "demo" | "process") => {
    if (environmentId === null) return;
    setIsStarting(true);
    setCommandError(null);
    setRunId(null);
    const result = await startWave({
      environmentId,
      input: { mode, repo, contractMd: contract },
    });
    setIsStarting(false);
    if (result._tag === "Failure") {
      setCommandError("Não foi possível iniciar a wave. Confira o contrato e o repositório.");
      return;
    }
    setRunId(result.value.runId);
  };

  return (
    <SettingsPageContainer>
      <SettingsSection
        title="Maestro addon"
        icon={<WorkflowIcon className="size-4 text-muted-foreground" />}
      >
        <div className="rounded-xl border border-border/60 bg-muted/10 px-4 py-4 text-sm">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`size-2 rounded-full ${addon.data ? "bg-emerald-500" : "bg-muted-foreground/40"}`}
              aria-hidden="true"
            />
            <span className="font-medium">
              {addon.data ? `v${addon.data.version}` : "Conectando ao ambiente…"}
            </span>
            {addon.data ? (
              <span className="text-muted-foreground">{addon.data.capabilities.join(" · ")}</span>
            ) : null}
          </div>
          <p className="mt-2 max-w-2xl text-xs leading-relaxed text-muted-foreground">
            O modo demo percorre planejamento, workers, merge, verificação e review sem chamar LLM
            nem alterar arquivos. O modo process delega para o Maestro atual.
          </p>
        </div>
      </SettingsSection>

      <SettingsSection title="Executar uma wave">
        <div className="space-y-4 rounded-xl border border-border/60 px-4 py-4">
          <label className="block space-y-2">
            <span className="text-sm font-medium">Repositório</span>
            <input
              className="h-9 w-full rounded-lg border border-input bg-background px-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
              value={repo}
              onChange={(event) => setRepo(event.currentTarget.value)}
              placeholder="/caminho/para/repo"
            />
          </label>
          <label className="block space-y-2">
            <span className="text-sm font-medium">Contrato Markdown</span>
            <Textarea
              value={contract}
              onChange={(event) => setContract(event.currentTarget.value)}
              className="font-mono text-xs"
              rows={13}
              spellCheck={false}
            />
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => void handleValidate()}>
              Validar contrato
            </Button>
            <Button size="sm" onClick={() => void handleStart("demo")} disabled={isStarting}>
              <PlayIcon />
              Rodar demo
            </Button>
            <Button
              size="sm"
              variant="secondary"
              onClick={() => void handleStart("process")}
              disabled={isStarting}
            >
              Rodar Maestro real
            </Button>
          </div>
          {validation ? (
            <div
              className={`flex items-start gap-2 rounded-lg px-3 py-2 text-xs ${validation.valid ? "bg-emerald-500/10 text-emerald-700 dark:text-emerald-300" : "bg-destructive/10 text-destructive"}`}
              role="status"
            >
              {validation.valid ? (
                <CheckCircle2Icon className="mt-0.5 size-4 shrink-0" />
              ) : (
                <AlertCircleIcon className="mt-0.5 size-4 shrink-0" />
              )}
              <span>
                {validation.valid
                  ? `Contrato válido: ${validation.wave} com ${validation.agentCount} agents.`
                  : validation.errors.join(" ")}
              </span>
            </div>
          ) : null}
          {commandError ? <p className="text-xs text-destructive">{commandError}</p> : null}
        </div>
      </SettingsSection>

      <SettingsSection title="Execução atual">
        <div className="rounded-xl border border-border/60 px-4 py-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-sm font-medium">{statusLabel(run.data)}</p>
              <p className="text-xs text-muted-foreground">
                {runId ? `run ${runId}` : "Clique em Rodar demo para iniciar."}
              </p>
            </div>
            {run.data?.status === "done" ? (
              <span className="text-xs text-emerald-600 dark:text-emerald-300">sem alterações</span>
            ) : null}
          </div>
          {run.data?.error ? (
            <p className="mt-3 text-xs text-destructive">{run.data.error}</p>
          ) : null}
          {events.length > 0 ? (
            <ol className="mt-4 space-y-2 border-s border-border/70 ps-4">
              {events.map((item) => (
                <li key={item.sequence} className="relative text-xs">
                  <span className="absolute -start-[1.3rem] top-1 size-2 rounded-full bg-primary" />
                  <div className="font-medium">{phaseLabels[item.phase]}</div>
                  {item.detail ? <div className="text-muted-foreground">{item.detail}</div> : null}
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-4 text-xs text-muted-foreground">
              Os eventos da wave aparecerão aqui.
            </p>
          )}
          {run.error ? <p className="mt-3 text-xs text-destructive">{run.error}</p> : null}
        </div>
      </SettingsSection>
    </SettingsPageContainer>
  );
}
