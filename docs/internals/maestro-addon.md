# Maestro addon

This fork treats Maestro as a first-party server addon instead of a second
agent harness. T3 remains responsible for authenticated clients, provider
sessions, workspaces, Git, and the WebSocket transport. Maestro owns the wave
contract and the planner → workers → merge → gate workflow.

## Current seam

- `packages/maestro-addon` is host-independent and contains the contract
  parser/validator extracted from the current Maestro implementation.
- `packages/contracts` declares the typed `maestro.*` RPC methods.
- `apps/server` exposes the addon status and contract validation behind the
  same authorization layer as the rest of T3, including wave start, snapshots,
  and live run events.
- `packages/client-runtime` exposes atoms that any T3 client can consume.
- `apps/web` exposes `/settings/maestro`, where a contract can be validated and
  run in demo or process mode.

## Execution modes

- `demo` deterministically emits the full lifecycle without credentials or
  repository mutations. It is the local smoke test for the RPC and UI seam.
- `process` launches the existing Maestro CLI through an argv-based child
  process. Set `MAESTRO_CLI_PATH` to the CLI entrypoint and use a contract that
  has already been validated. The adapter writes the contract under
  `~/.maestro-t3code/waves/<run-id>/` and forwards stdout/stderr as run events.

The process adapter is intentionally a narrow seam: it keeps the current
Maestro worker/VCS implementation intact while T3-native provider and
worktree services can be introduced behind the same runtime interface later.
