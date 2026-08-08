# Maestro addon

This fork treats Maestro as a first-party server addon instead of a second
agent harness. T3 remains responsible for authenticated clients, provider
sessions, workspaces, Git, and the WebSocket transport. Maestro owns the wave
contract and, eventually, the planner → workers → merge → gate workflow.

## Current seam

- `packages/maestro-addon` is host-independent and contains the contract
  parser/validator extracted from the current Maestro implementation.
- `packages/contracts` declares the typed `maestro.*` RPC methods.
- `apps/server` exposes the addon status and contract validation behind the
  same authorization layer as the rest of T3.
- `packages/client-runtime` exposes atoms that any T3 client can consume.

The first slice intentionally does not start workers. Wave execution needs a
T3 adapter for provider instances, VCS worktrees, persistence, and event
streams; adding those dependencies before the seam is stable would make the
addon shallow and tightly coupled to server internals.

## Next integration slice

Add a `MaestroExecutionAdapter` with a small interface for provider turns,
worktree lifecycle, and verification commands. The existing Maestro CLI can
continue using its current implementation while the T3 adapter is exercised
through the same contract and event tests.
