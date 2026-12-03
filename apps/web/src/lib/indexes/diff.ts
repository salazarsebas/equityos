import { computeConstituents, type IndexSpec } from "@equityos/core";
import type { Address } from "viem";
import { formatPercent } from "@/lib/format";
import { formatDuration, formatPoints, weightingLabel } from "./methodology";

/** What changed between two verified versions of an index, computed from their specs alone. */
export interface VersionDiff {
  /** Tokens of the later version that the earlier one did not have, in ascending order. */
  readonly added: readonly string[];
  /** Tokens of the earlier version that the later one does not have, in ascending order. */
  readonly removed: readonly string[];
  /** Tokens of both versions whose target weight differs, with both weights in basis points. */
  readonly reweighted: readonly { readonly token: string; readonly fromBps: number; readonly toBps: number }[];
  /** Changes to a rule or to the description of the index, each as one fixed sentence. */
  readonly rules: readonly string[];
}

function percent(bps: number | undefined): string {
  return bps === undefined ? "none" : formatPercent(BigInt(bps));
}

function interval(seconds: number): string {
  return seconds === 0 ? "none" : formatDuration(seconds);
}

function change(what: string, from: string, to: string): string[] {
  return from === to ? [] : [`${what} changed from ${from} to ${to}`];
}

/** Compares the spec of a version with the spec of the version before it. */
export function diffSpecs(previous: IndexSpec, next: IndexSpec): VersionDiff {
  const before = new Map(computeConstituents(previous).map(({ token, weightBps }) => [token, weightBps]));
  const after = new Map(computeConstituents(next).map(({ token, weightBps }) => [token, weightBps]));
  const feedsBefore = new Map(previous.universe.tokens.map((token, i) => [token, previous.pricing.feeds[i]]));
  const feedsChanged = next.universe.tokens.filter(
    (token, i) => feedsBefore.has(token) && feedsBefore.get(token) !== next.pricing.feeds[i],
  ).length;
  return {
    added: [...after.keys()].filter((token) => !before.has(token)),
    removed: [...before.keys()].filter((token) => !after.has(token)),
    reweighted: [...after].flatMap(([token, toBps]) => {
      const fromBps = before.get(token);
      return fromBps === undefined || fromBps === toBps ? [] : [{ token, fromBps, toBps }];
    }),
    rules: [
      ...change("Weighting", previous.weighting.type, next.weighting.type),
      ...change("Maximum weight", percent(previous.constraints?.maxWeightBps), percent(next.constraints?.maxWeightBps)),
      ...change("Minimum weight", percent(previous.constraints?.minWeightBps), percent(next.constraints?.minWeightBps)),
      ...change(
        "Drift threshold",
        formatPoints(previous.rebalance.driftThresholdBps),
        formatPoints(next.rebalance.driftThresholdBps),
      ),
      ...change(
        "Minimum rebalance interval",
        interval(previous.rebalance.minIntervalSeconds),
        interval(next.rebalance.minIntervalSeconds),
      ),
      ...(feedsChanged === 0 ? [] : [`Price feed changed for ${count(feedsChanged, "constituent")}`]),
      ...change("Name", `"${previous.name}"`, `"${next.name}"`),
      ...change("Slug", previous.slug, next.slug),
      ...(previous.description === next.description ? [] : ["Description changed"]),
    ],
  };
}

function count(amount: number, noun: string): string {
  return `${amount} ${noun}${amount === 1 ? "" : "s"}`;
}

/**
 * A diff as short fixed phrases, composition first: `1 constituent added`, `4 weights changed`, then the rule
 * changes. An empty list means the two specs describe the same methodology.
 */
export function summarizeDiff({ added, removed, reweighted, rules }: VersionDiff): string[] {
  return [
    ...(added.length === 0 ? [] : [`${count(added.length, "constituent")} added`]),
    ...(removed.length === 0 ? [] : [`${count(removed.length, "constituent")} removed`]),
    ...(reweighted.length === 0 ? [] : [`${count(reweighted.length, "weight")} changed`]),
    ...rules,
  ];
}

/** How the target weight of one token moved between two versions. */
export type WeightChangeKind = "added" | "removed" | "reweighted" | "unchanged";

/** One token of either version, with its target weight in each, in basis points. */
export interface WeightChange {
  readonly token: Address;
  readonly kind: WeightChangeKind;
  /** Weight in the earlier version. `null` when the token was added. */
  readonly fromBps: number | null;
  /** Weight in the later version. `null` when the token was removed. */
  readonly toBps: number | null;
  /** `toBps - fromBps`, a missing weight counted as zero. Exact: both are integers. */
  readonly changeBps: number;
}

const KIND_ORDER: Readonly<Record<WeightChangeKind, number>> = { added: 0, removed: 1, reweighted: 2, unchanged: 3 };

/**
 * Every token of both versions with its two target weights: added, then removed, then reweighted, then unchanged.
 * Within a group the largest absolute change comes first, then the ascending token address.
 */
export function weightChanges(previous: IndexSpec, next: IndexSpec): WeightChange[] {
  const before = new Map(computeConstituents(previous).map(({ token, weightBps }) => [token, weightBps]));
  const after = new Map(computeConstituents(next).map(({ token, weightBps }) => [token, weightBps]));
  const tokens = [...new Set([...before.keys(), ...after.keys()])];
  return tokens
    .map((token): WeightChange => {
      const fromBps = before.get(token) ?? null;
      const toBps = after.get(token) ?? null;
      const kind: WeightChangeKind =
        fromBps === null ? "added" : toBps === null ? "removed" : fromBps === toBps ? "unchanged" : "reweighted";
      return { token, kind, fromBps, toBps, changeBps: (toBps ?? 0) - (fromBps ?? 0) };
    })
    .sort(
      (a, b) =>
        KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
        Math.abs(b.changeBps) - Math.abs(a.changeBps) ||
        (a.token < b.token ? -1 : a.token > b.token ? 1 : 0),
    );
}

/** One field of the methodology whose value differs between two versions, as display text on both sides. */
export interface FieldChange {
  readonly field: string;
  /** The token a per-constituent field belongs to, such as its price feed. `null` for a field of the index. */
  readonly token: Address | null;
  readonly from: string;
  readonly to: string;
}

function field(name: string, from: string, to: string): FieldChange[] {
  return from === to ? [] : [{ field: name, token: null, from, to }];
}

function parentText(spec: IndexSpec): string {
  const { parent } = spec;
  return parent === undefined ? "none" : `index ${parent.indexId}, version ${parent.version}, chain ${parent.chainId}`;
}

/**
 * Every field of the methodology, other than the weights, whose value differs between two versions, in the order
 * of the spec: chain, name, slug, description, weighting, constraints, price feeds of the tokens of both versions,
 * rebalance rule and parent. Weights are compared by `weightChanges`.
 */
export function fieldChanges(previous: IndexSpec, next: IndexSpec): FieldChange[] {
  const feedsBefore = new Map(previous.universe.tokens.map((token, i) => [token, previous.pricing.feeds[i]]));
  const feeds = next.universe.tokens.flatMap((token, i): FieldChange[] => {
    const from = feedsBefore.get(token);
    const to = next.pricing.feeds[i];
    return from === undefined || to === undefined || from === to ? [] : [{ field: "Price feed", token, from, to }];
  });
  return [
    ...field("Chain", String(previous.chainId), String(next.chainId)),
    ...field("Name", previous.name, next.name),
    ...field("Slug", previous.slug, next.slug),
    ...field("Description", previous.description || "none", next.description || "none"),
    ...field("Weighting", weightingLabel(previous), weightingLabel(next)),
    ...field("Maximum weight", percent(previous.constraints?.maxWeightBps), percent(next.constraints?.maxWeightBps)),
    ...field("Minimum weight", percent(previous.constraints?.minWeightBps), percent(next.constraints?.minWeightBps)),
    ...feeds,
    ...field(
      "Drift threshold",
      formatPoints(previous.rebalance.driftThresholdBps),
      formatPoints(next.rebalance.driftThresholdBps),
    ),
    ...field(
      "Minimum rebalance interval",
      interval(previous.rebalance.minIntervalSeconds),
      interval(next.rebalance.minIntervalSeconds),
    ),
    ...field("Parent", parentText(previous), parentText(next)),
  ];
}
