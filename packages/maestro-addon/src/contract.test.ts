import { describe, expect, it } from "@effect/vitest";

import { parseContract, validateContract } from "./contract.ts";

const validContract = `---
wave: add-soft-delete
base_branch: main
merge_order: [db, api]
verify: [pnpm test]
agents:
  - name: db
    task: add the database migration
    files_allowed: [packages/db/**]
  - name: api
    task: expose the endpoint
    files_allowed: [apps/api/**]
---
Implement the feature.
`;

describe("maestro contract validation", () => {
  it("accepts a disjoint wave contract", () => {
    expect(validateContract(validContract)).toEqual({
      valid: true,
      errors: [],
      wave: "add-soft-delete",
      agentCount: 2,
    });
  });

  it("rejects overlapping agent scopes", () => {
    const result = parseContract(validContract.replace("apps/api/**", "packages/db/api/**"));
    expect(result.contract).toBeUndefined();
    expect(result.errors).toContain(
      "escopo sobreposto: db(packages/db/**) × api(packages/db/api/**)",
    );
  });

  it("rejects contracts without frontmatter", () => {
    expect(validateContract("plain request").valid).toBe(false);
  });
});
