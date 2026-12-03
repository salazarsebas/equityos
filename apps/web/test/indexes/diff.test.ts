import { describe, expect, test } from "bun:test";
import type { IndexSpec } from "@equityos/core";
import { buildSeedIndexes } from "../../scripts/seed/indexes";
import { diffSpecs, fieldChanges, summarizeDiff, weightChanges } from "../../src/lib/indexes/diff";
import { buildSpec } from "../registry/support";

const T1 = "0xb200000000000000000000000000000000000001";
const T2 = "0xb200000000000000000000000000000000000002";
const T3 = "0xb200000000000000000000000000000000000003";
const T4 = "0xb200000000000000000000000000000000000004";

describe("diffSpecs", () => {
  test("two identical specs have no difference", () => {
    const { spec } = buildSpec();
    const diff = diffSpecs(spec, structuredClone(spec));
    expect(diff).toEqual({ added: [], removed: [], reweighted: [], rules: [] });
    expect(summarizeDiff(diff)).toEqual([]);
  });

  test("a constituent added to an equal-weight index reweights the others", () => {
    const diff = diffSpecs(buildSpec({ tokenCount: 3 }).spec, buildSpec({ tokenCount: 4 }).spec);
    expect(diff.added).toEqual([T4]);
    expect(diff.removed).toEqual([]);
    expect(diff.reweighted).toEqual([
      { token: T1, fromBps: 3_334, toBps: 2_500 },
      { token: T2, fromBps: 3_333, toBps: 2_500 },
      { token: T3, fromBps: 3_333, toBps: 2_500 },
    ]);
    expect(summarizeDiff(diff)).toEqual(["1 constituent added", "3 weights changed"]);
  });

  test("a constituent removed and a change of weighting are both reported", () => {
    const diff = diffSpecs(buildSpec({ tokenCount: 4 }).spec, buildSpec({ weightsBps: [2_500, 7_500] }).spec);
    expect(diff.removed).toEqual([T3, T4]);
    expect(diff.reweighted).toEqual([{ token: T2, fromBps: 2_500, toBps: 7_500 }]);
    expect(summarizeDiff(diff)).toEqual([
      "2 constituents removed",
      "1 weight changed",
      "Weighting changed from equal to fixed",
    ]);
  });

  test("every rule change is one fixed sentence", () => {
    const { spec } = buildSpec({ tokenCount: 2 });
    const next: IndexSpec = {
      ...spec,
      name: "Renamed",
      slug: "renamed",
      description: "Another description.",
      constraints: { maxWeightBps: 6_000, minWeightBps: 4_000 },
      pricing: { ...spec.pricing, feeds: [spec.pricing.feeds[0] ?? T1, "0xfeed0000000000000000000000000000000000ff"] },
      rebalance: { trigger: "drift", driftThresholdBps: 250, minIntervalSeconds: 0 },
    };
    expect(diffSpecs(spec, next).rules).toEqual([
      "Maximum weight changed from none to 60.00%",
      "Minimum weight changed from none to 40.00%",
      "Drift threshold changed from 5.00 pp to 2.50 pp",
      "Minimum rebalance interval changed from 1 day to none",
      "Price feed changed for 1 constituent",
      'Name changed from "Test Index" to "Renamed"',
      "Slug changed from test-index to renamed",
      "Description changed",
    ]);
    expect(diffSpecs(next, spec).rules[0]).toBe("Maximum weight changed from 60.00% to none");
  });

  test("the two versions of the seeded index: one constituent added, one weight changed, rules changed", () => {
    const [first, second] = buildSeedIndexes(31_337).at(-1)?.versions ?? [];
    if (first === undefined || second === undefined) throw new Error("the seed has no index with two versions");
    const diff = diffSpecs(first.spec, second.spec);
    expect(diff.added).toHaveLength(1);
    expect(diff.removed).toEqual([]);
    expect(diff.reweighted).toHaveLength(1);
    expect(diff.reweighted[0]).toMatchObject({ fromBps: 2_500, toBps: 1_000 });
    expect(summarizeDiff(diff)).toEqual([
      "1 constituent added",
      "1 weight changed",
      "Weighting changed from equal to fixed",
      "Maximum weight changed from none to 25.00%",
      "Description changed",
    ]);
  });
});

describe("weightChanges", () => {
  test("identical specs list every token as unchanged, with no difference", () => {
    const { spec } = buildSpec({ tokenCount: 2 });
    expect(weightChanges(spec, structuredClone(spec))).toEqual([
      { token: T1, kind: "unchanged", fromBps: 5_000, toBps: 5_000, changeBps: 0 },
      { token: T2, kind: "unchanged", fromBps: 5_000, toBps: 5_000, changeBps: 0 },
    ]);
  });

  test("added, removed, reweighted, then unchanged; the largest change first within a group", () => {
    const before = buildSpec({ tokens: [T1, T2, T3], weightsBps: [2_000, 3_000, 5_000] }).spec;
    const after = buildSpec({ tokens: [T1, T2, T4], weightsBps: [2_000, 6_000, 2_000] }).spec;
    expect(weightChanges(before, after)).toEqual([
      { token: T4, kind: "added", fromBps: null, toBps: 2_000, changeBps: 2_000 },
      { token: T3, kind: "removed", fromBps: 5_000, toBps: null, changeBps: -5_000 },
      { token: T2, kind: "reweighted", fromBps: 3_000, toBps: 6_000, changeBps: 3_000 },
      { token: T1, kind: "unchanged", fromBps: 2_000, toBps: 2_000, changeBps: 0 },
    ]);
  });

  test("the differences of two complete compositions sum to zero", () => {
    const [first, second] = buildSeedIndexes(31_337).at(-1)?.versions ?? [];
    if (first === undefined || second === undefined) throw new Error("the seed has no index with two versions");
    const changes = weightChanges(first.spec, second.spec);
    expect(changes.reduce((sum, { changeBps }) => sum + changeBps, 0)).toBe(0);
    expect(changes.filter(({ kind }) => kind === "added")).toHaveLength(1);
  });
});

describe("fieldChanges", () => {
  test("identical specs have no field change", () => {
    const { spec } = buildSpec();
    expect(fieldChanges(spec, structuredClone(spec))).toEqual([]);
  });

  test("every field is reported with both values, the price feed with its token", () => {
    const { spec } = buildSpec({ tokenCount: 2 });
    const [firstFeed, secondFeed] = spec.pricing.feeds;
    if (firstFeed === undefined || secondFeed === undefined) throw new Error("the test spec has two feeds");
    const feed = "0xfeed0000000000000000000000000000000000ff";
    const next: IndexSpec = {
      ...spec,
      name: "Renamed",
      description: "",
      weighting: { type: "fixed", weightsBps: [4_000, 6_000] },
      constraints: { maxWeightBps: 6_000 },
      pricing: { ...spec.pricing, feeds: [firstFeed, feed] },
      rebalance: { trigger: "drift", driftThresholdBps: 250, minIntervalSeconds: 0 },
    };
    expect(fieldChanges(spec, next)).toEqual([
      { field: "Name", token: null, from: "Test Index", to: "Renamed" },
      { field: "Description", token: null, from: "An index used by the tests.", to: "none" },
      { field: "Weighting", token: null, from: "Equal weights", to: "Fixed weights" },
      { field: "Maximum weight", token: null, from: "none", to: "60.00%" },
      { field: "Price feed", token: T2, from: secondFeed, to: feed },
      { field: "Drift threshold", token: null, from: "5.00 pp", to: "2.50 pp" },
      { field: "Minimum rebalance interval", token: null, from: "1 day", to: "none" },
    ]);
  });

  test("a parent added to a spec is a change of the parent field", () => {
    const { spec } = buildSpec();
    const indexId = `0x${"ab".repeat(32)}` as const;
    const next: IndexSpec = {
      ...spec,
      parent: { chainId: 31_337, registry: T1, indexId, version: 3, specHash: `0x${"cd".repeat(32)}` },
    };
    expect(fieldChanges(spec, next)).toEqual([
      { field: "Parent", token: null, from: "none", to: `index ${indexId}, version 3, chain 31337` },
    ]);
  });
});
