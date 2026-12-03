import type { Constituent } from "@equityos/core";
import type { Address } from "viem";

/** One token of either index, with its target weight in each, in basis points. */
export interface ComparedConstituent {
  readonly token: Address;
  /** Weight in the first index. `null` when the first index does not hold the token. */
  readonly firstBps: number | null;
  /** Weight in the second index. `null` when the second index does not hold the token. */
  readonly secondBps: number | null;
  /** `secondBps - firstBps`, a missing weight counted as zero. Exact: both are integers. */
  readonly differenceBps: number;
}

/** Two compositions side by side. */
export interface CompositionComparison {
  /** Tokens both indexes hold, largest absolute weight difference first, then ascending token address. */
  readonly shared: readonly ComparedConstituent[];
  /** Tokens only the first index holds, largest weight first. */
  readonly onlyFirst: readonly ComparedConstituent[];
  /** Tokens only the second index holds, largest weight first. */
  readonly onlySecond: readonly ComparedConstituent[];
  /**
   * Overlap in basis points: the sum, over the shared tokens, of the smaller of the two weights. 10,000 when both
   * indexes have the same weights, 0 when they share no token. Exact: a sum of integers.
   */
  readonly overlapBps: bigint;
}

function byToken(a: ComparedConstituent, b: ComparedConstituent): number {
  return a.token < b.token ? -1 : a.token > b.token ? 1 : 0;
}

/** Compares the target weights of two compositions. Neither has a token twice, as the registry guarantees. */
export function compareCompositions(
  first: readonly Pick<Constituent, "token" | "weightBps">[],
  second: readonly Pick<Constituent, "token" | "weightBps">[],
): CompositionComparison {
  const secondWeights = new Map(second.map(({ token, weightBps }) => [token, weightBps]));
  const firstTokens = new Set(first.map(({ token }) => token));
  const shared: ComparedConstituent[] = [];
  const onlyFirst: ComparedConstituent[] = [];
  let overlapBps = 0n;
  for (const { token, weightBps } of first) {
    const secondBps = secondWeights.get(token);
    if (secondBps === undefined) {
      onlyFirst.push({ token, firstBps: weightBps, secondBps: null, differenceBps: -weightBps });
      continue;
    }
    shared.push({ token, firstBps: weightBps, secondBps, differenceBps: secondBps - weightBps });
    overlapBps += BigInt(Math.min(weightBps, secondBps));
  }
  const onlySecond = second
    .filter(({ token }) => !firstTokens.has(token))
    .map(({ token, weightBps }) => ({ token, firstBps: null, secondBps: weightBps, differenceBps: weightBps }));
  const byDifference = (a: ComparedConstituent, b: ComparedConstituent) =>
    Math.abs(b.differenceBps) - Math.abs(a.differenceBps) || byToken(a, b);
  return {
    shared: shared.sort(byDifference),
    onlyFirst: onlyFirst.sort(byDifference),
    onlySecond: onlySecond.sort(byDifference),
    overlapBps,
  };
}
