import { describe, expect, it } from "vitest";

import { DEFAULT_DEMO_CONTRACT, createMaestroExecutionRuntime } from "./execution.ts";

describe("Maestro execution runtime", () => {
  it("runs the complete demo lifecycle without a process", async () => {
    const runtime = createMaestroExecutionRuntime();
    const started = await runtime.startWave({
      mode: "demo",
      repo: ".",
      contractMd: DEFAULT_DEMO_CONTRACT,
    });
    const events: string[] = [];
    const unsubscribe = runtime.subscribeRun(started.runId, 0, (event) => {
      events.push(event.phase);
    });

    await new Promise((resolve) => setTimeout(resolve, 2_000));
    unsubscribe();

    const snapshot = runtime.getRun(started.runId);
    expect(snapshot?.status).toBe("done");
    expect(events).toEqual([
      "queued",
      "planning",
      "approval",
      "workers",
      "merge",
      "verify",
      "review",
      "done",
    ]);
    expect(snapshot?.error).toBeNull();
  });
});
