import type { Address } from "viem";
import { tokenExplorerUrl } from "@/components/market/reference-price";
import { Link } from "@/components/ui/link";
import { formatPercent, formatPercentagePoints, MISSING, shortenAddress } from "@/lib/format";
import type { MarketSnapshot } from "@/server/market";

/** Display symbols from the asset list of a snapshot, keyed by lowercase token address. Empty without one. */
export function symbolsOf(snapshot: MarketSnapshot | null): ReadonlyMap<Address, string> {
  const symbols = new Map<Address, string>();
  if (snapshot === null) return symbols;
  for (const [token, { asset }] of snapshot.assets) symbols.set(token, asset.symbol);
  return symbols;
}

/**
 * A token by its display symbol when the asset list holds it, by its shortened address otherwise, with the full
 * address as its title. The address is the identity; the symbol is only a label.
 */
export function TokenLabel({ token, symbols }: { token: Address; symbols: ReadonlyMap<Address, string> }) {
  const symbol = symbols.get(token);
  return (
    <span className="font-mono text-sm" title={token}>
      {symbol ?? shortenAddress(token)}
    </span>
  );
}

/** The token address, shortened, linked to the explorer page of the token on Base. */
export function TokenAddress({ token }: { token: Address }) {
  return (
    <Link
      href={tokenExplorerUrl(token)}
      variant="quiet"
      className="font-mono text-sm"
      aria-label={`${shortenAddress(token)}, token ${token}`}
    >
      <span title={token}>{shortenAddress(token)}</span>
    </Link>
  );
}

/** A weight in percent, or a dash read as "not held" when there is none. */
export function WeightCell({ bps }: { bps: number | null }) {
  return bps === null ? (
    <span className="text-tertiary">
      <span aria-hidden="true">{MISSING}</span>
      <span className="sr-only">not held</span>
    </span>
  ) : (
    formatPercent(BigInt(bps))
  );
}

/** A signed weight difference in percentage points. */
export function DifferenceCell({ bps }: { bps: number }) {
  return <span className={bps === 0 ? "text-secondary" : undefined}>{formatPercentagePoints(BigInt(bps))}</span>;
}
