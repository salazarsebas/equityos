import { computeConstituents } from "@equityos/core";
import type { Metadata } from "next";
import { Container } from "@/components/shell/container";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Field, Select } from "@/components/ui/field";
import { Link } from "@/components/ui/link";
import { Stat, StatGrid } from "@/components/ui/stat";
import { EmptyState } from "@/components/ui/state";
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  TableRowHeader,
} from "@/components/ui/table";
import { formatCount, formatPercent, shortenHash } from "@/lib/format";
import { type ComparedConstituent, compareCompositions } from "@/lib/indexes/compare";
import { loadIndexChoices } from "@/server/indexes";
import { getMarketData } from "@/server/market";
import { getRegistryReader, type IndexSummary, MAX_PAGE_SIZE } from "@/server/registry";
import { FixedCaption } from "../fixed-caption";
import { RegistryNotDeployedState, RegistryNotice } from "../registry-states";
import { DifferenceCell, symbolsOf, TokenAddress, TokenLabel, WeightCell } from "../token-label";

export const revalidate = 0;

/** A breadcrumb link is a primary control: 44 px tall on a touch screen. */
const TOUCH_LINK = "pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center";

export const metadata: Metadata = {
  title: "Compare two indexes",
  description:
    "Two published indexes side by side: the constituents they share, the ones only one holds, and the difference of each target weight.",
  alternates: { canonical: "/indexes/compare" },
  // A comparison is chosen by the visitor: the pages of the indexes themselves are the ones to index.
  robots: { index: false },
};

type Side = "first" | "second";

/** An identifier from the query: a string, or `""` when absent or repeated. */
function identifierParameter(value: string | string[] | undefined): string {
  return typeof value === "string" ? value.trim() : "";
}

function nameOf({ latest }: IndexSummary): string {
  return latest.conformant ? latest.spec.name : `Unverified index ${shortenHash(latest.indexId)}`;
}

/** Looks an identifier up. `null` when it is empty; a lookup that finds nothing is reported, not hidden. */
async function resolveSide(identifier: string): Promise<IndexSummary | "not_found" | "registry_not_deployed" | null> {
  if (identifier === "") return null;
  const found = await getRegistryReader().getIndex(identifier);
  if (found.status === "ok") return found.index;
  return found.status === "registry_not_deployed" ? "registry_not_deployed" : "not_found";
}

function Picker({
  choices,
  total,
  first,
  second,
}: {
  choices: readonly IndexSummary[];
  total: number;
  first: string;
  second: string;
}) {
  const verified = choices.filter(({ latest }) => latest.conformant);
  const selected: Record<Side, string> = { first, second };
  return (
    <form
      action="/indexes/compare"
      method="get"
      aria-label="Indexes to compare"
      className="grid max-w-3xl gap-3 sm:grid-cols-[1fr_1fr_auto]"
    >
      {(["first", "second"] as const).map((side) => {
        const value = selected[side];
        const listed = verified.some(({ identifier }) => identifier === value);
        return (
          <Field
            key={side}
            label={side === "first" ? "First index" : "Second index"}
            hint={
              side === "first"
                ? total > MAX_PAGE_SIZE
                  ? `Verified indexes among the ${MAX_PAGE_SIZE} created most recently.`
                  : "Indexes whose latest version is verified."
                : undefined
            }
          >
            {(control) => (
              <Select {...control} name={side === "first" ? "a" : "b"} defaultValue={value} required>
                <option value="" disabled>
                  Choose an index
                </option>
                {value !== "" && !listed ? <option value={value}>{value}</option> : null}
                {verified.map((index) => (
                  <option key={index.identifier} value={index.identifier}>
                    {nameOf(index)}
                  </option>
                ))}
              </Select>
            )}
          </Field>
        );
      })}
      <Button type="submit" className="sm:mt-6">
        Compare
      </Button>
    </form>
  );
}

const GROUP_LABELS = { shared: "Both", onlyFirst: "First only", onlySecond: "Second only" } as const;

/** The two latest versions side by side, when both pass every check. */
async function Comparison({ first, second }: { first: IndexSummary; second: IndexSummary }) {
  const firstLatest = first.latest;
  const secondLatest = second.latest;
  if (!firstLatest.conformant || !secondLatest.conformant) {
    const failing = firstLatest.conformant ? second : first;
    return (
      <Callout tone="negative" title={`Not compared: the latest version of ${nameOf(failing)} fails verification.`}>
        Nothing parsed from a version that fails a check is shown or compared. Its verification report is on{" "}
        <Link href={`/indexes/${failing.identifier}`}>the page of the index</Link>.
      </Callout>
    );
  }
  const snapshot = await getMarketData()
    .getSnapshot()
    .catch((error: unknown) => {
      console.error("index comparison: market data unavailable, tokens are shown by address", error);
      return null;
    });
  const symbols = symbolsOf(snapshot);
  const comparison = compareCompositions(computeConstituents(firstLatest.spec), computeConstituents(secondLatest.spec));
  const groups = (["shared", "onlyFirst", "onlySecond"] as const).flatMap((group) =>
    comparison[group].map((row): ComparedConstituent & { group: typeof group } => ({ ...row, group })),
  );
  const firstName = nameOf(first);
  const secondName = nameOf(second);
  const title = `${firstName} and ${secondName}`;
  const same = first.identifier === second.identifier;

  return (
    <div className="flex flex-col gap-6">
      {same ? <Callout title="Both sides are the same index.">Choose two different indexes to compare.</Callout> : null}
      <dl className="flex flex-col gap-3 sm:flex-row sm:gap-8">
        {[
          { side: "First", index: first },
          { side: "Second", index: second },
        ].map(({ side, index }) => (
          <div key={side} className="flex flex-col gap-0.5">
            <dt className="text-xs text-secondary">{side}</dt>
            <dd>
              <Link href={`/indexes/${index.identifier}`}>{nameOf(index)}</Link>
              <span className="text-secondary">, version {index.latest.version}, the latest, verified</span>
            </dd>
          </div>
        ))}
      </dl>
      <StatGrid columns={4}>
        <Stat label="Shared constituents" value={formatCount(BigInt(comparison.shared.length))} />
        <Stat label="Overlap" value={formatPercent(comparison.overlapBps)} />
        <Stat label="Only in the first" value={formatCount(BigInt(comparison.onlyFirst.length))} />
        <Stat label="Only in the second" value={formatCount(BigInt(comparison.onlySecond.length))} />
      </StatGrid>
      <p className="-mt-3 max-w-measure text-sm text-secondary">
        Overlap is the sum, over the shared constituents, of the smaller of the two target weights: 100% for two indexes
        with the same weights, 0% for two that share no token.
      </p>
      <section aria-labelledby="constituents-heading">
        <h2 id="constituents-heading" className="text-lg font-medium">
          Constituents and target weights
        </h2>
        <p className="mt-1 mb-3 max-w-measure text-secondary">
          Shared constituents first, largest difference first. The difference is the weight in the second index minus
          the weight in the first, in percentage points.
        </p>
        <Table label={title}>
          <TableCaption>
            <span>{title}</span>
          </TableCaption>
          <TableHead>
            <TableRow>
              <TableHeader>Asset</TableHeader>
              <TableHeader>Held by</TableHeader>
              <TableHeader numeric>First weight</TableHeader>
              <TableHeader numeric>Second weight</TableHeader>
              <TableHeader numeric>Difference</TableHeader>
              <TableHeader>Token</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {groups.map(({ token, group, firstBps, secondBps, differenceBps }) => (
              <TableRow key={token} data-group={group}>
                <TableRowHeader>
                  <TokenLabel token={token} symbols={symbols} />
                </TableRowHeader>
                <TableCell>{GROUP_LABELS[group]}</TableCell>
                <TableCell numeric>
                  <WeightCell bps={firstBps} />
                </TableCell>
                <TableCell numeric>
                  <WeightCell bps={secondBps} />
                </TableCell>
                <TableCell numeric>
                  <DifferenceCell bps={differenceBps} />
                </TableCell>
                <TableCell>
                  <TokenAddress token={token} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
      <FixedCaption />
    </div>
  );
}

/** Two published indexes side by side, by the target weights of their latest versions. */
export default async function CompareIndexesPage({ searchParams }: PageProps<"/indexes/compare">) {
  const query = await searchParams;
  const first = identifierParameter(query.a);
  const second = identifierParameter(query.b);
  const reader = getRegistryReader();
  const [choices, firstIndex, secondIndex] = await Promise.all([
    loadIndexChoices(reader),
    resolveSide(first),
    resolveSide(second),
  ]);

  return (
    <Container className="flex flex-col gap-6 py-8 md:py-12">
      <header>
        <nav aria-label="Breadcrumb" className="text-sm text-secondary">
          <Link href="/indexes" variant="quiet" className={TOUCH_LINK}>
            Indexes
          </Link>
          <span aria-hidden="true"> / </span>
          <span>Compare</span>
        </nav>
        <h1 className="mt-2 text-xl font-medium">Compare two indexes</h1>
        <p className="mt-2 max-w-measure text-md text-secondary">
          The latest versions of two indexes side by side: the constituents they share, the ones only one of them holds,
          and the difference of each target weight. Both versions are verified before they are compared.
        </p>
      </header>
      {choices.status !== "ok" ? (
        <RegistryNotDeployedState {...choices} />
      ) : choices.indexes.length === 0 ? (
        <EmptyState title="No index has been published yet" action={<Link href="/indexes">Open the explorer</Link>}>
          A comparison needs two published indexes.
        </EmptyState>
      ) : (
        <>
          <RegistryNotice chainId={reader.chainId} />
          <Picker choices={choices.indexes} total={choices.total} first={first} second={second} />
          {[
            { side: "first", identifier: first, found: firstIndex },
            { side: "second", identifier: second, found: secondIndex },
          ].flatMap(({ side, identifier, found }) =>
            found === "not_found" || found === "registry_not_deployed" ? (
              <Callout key={side} tone="warning" title={`No index matches the ${side} identifier.`}>
                <span className="font-mono text-sm break-all">{identifier}</span> does not name an index of the
                registry. Choose one from the list.
              </Callout>
            ) : (
              []
            ),
          )}
          {typeof firstIndex === "object" &&
          firstIndex !== null &&
          typeof secondIndex === "object" &&
          secondIndex !== null ? (
            <Comparison first={firstIndex} second={secondIndex} />
          ) : null}
        </>
      )}
    </Container>
  );
}
