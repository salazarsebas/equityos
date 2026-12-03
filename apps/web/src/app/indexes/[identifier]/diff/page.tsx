import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import { Container } from "@/components/shell/container";
import { Button } from "@/components/ui/button";
import { Callout } from "@/components/ui/callout";
import { Field, Select } from "@/components/ui/field";
import { Link } from "@/components/ui/link";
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
import { formatUtcDate, shortenHash, toIsoInstant } from "@/lib/format";
import { diffSpecs, fieldChanges, summarizeDiff, type WeightChangeKind, weightChanges } from "@/lib/indexes/diff";
import { loadVersionPair } from "@/server/indexes";
import { getMarketData } from "@/server/market";
import { getRegistryReader, type IndexVersionView } from "@/server/registry";
import { FixedCaption } from "../../fixed-caption";
import { RegistryNotDeployedState, RegistryNotice } from "../../registry-states";
import { DifferenceCell, symbolsOf, TokenAddress, TokenLabel, WeightCell } from "../../token-label";
import { parseVersionSegment } from "../profile";

/** Rendered on every request, like the profile: the pair is read through the cache of the registry reader. */
export const revalidate = 0;

/** A breadcrumb link is a primary control: 44 px tall on a touch screen. */
const TOUCH_LINK = "pointer-coarse:inline-flex pointer-coarse:min-h-11 pointer-coarse:items-center";

type Props = PageProps<"/indexes/[identifier]/diff">;

/** A version number from the query, `undefined` when absent, `null` when present and not a version number. */
function versionParameter(value: string | string[] | undefined): number | null | undefined {
  if (value === undefined) return undefined;
  return typeof value === "string" ? parseVersionSegment(value) : null;
}

type VerifiedVersion = Extract<IndexVersionView, { conformant: true }>;

function nameOf(view: IndexVersionView): string {
  return view.conformant ? view.spec.name : `Unverified index ${shortenHash(view.indexId)}`;
}

export async function generateMetadata({ params, searchParams }: Props): Promise<Metadata> {
  const [{ identifier }, query] = await Promise.all([params, searchParams]);
  const from = versionParameter(query.from);
  const to = versionParameter(query.to);
  if (from === null || to === null) return { title: "Index not found", robots: { index: false } };
  const pair = await loadVersionPair(getRegistryReader(), identifier, from, to);
  if (pair.status !== "ok") return { title: "Index not found", robots: { index: false } };
  return {
    title: `${nameOf(pair.to)}: version ${pair.from.version} to version ${pair.to.version}`,
    description: `What changed in the methodology of an index between two published versions, computed from the two verified specs.`,
    robots: { index: false },
  };
}

const KIND_LABELS: Readonly<Record<WeightChangeKind, string>> = {
  added: "Added",
  removed: "Removed",
  reweighted: "Reweighted",
  unchanged: "Unchanged",
};

function diffHref(identifier: string, from: number, to: number): string {
  return `/indexes/${identifier}/diff?${new URLSearchParams({ from: String(from), to: String(to) })}`;
}

function VersionPicker({
  identifier,
  history,
  from,
  to,
}: {
  identifier: string;
  history: readonly IndexVersionView[];
  from: number;
  to: number;
}) {
  const numbers = [...new Set([...history.map(({ version }) => version), from, to])].sort((a, b) => b - a);
  return (
    <form
      action={`/indexes/${identifier}/diff`}
      method="get"
      className="grid max-w-xl gap-3 sm:grid-cols-[1fr_1fr_auto]"
      aria-label="Versions to compare"
    >
      {(["from", "to"] as const).map((side) => (
        <Field key={side} label={side === "from" ? "From version" : "To version"}>
          {(control) => (
            <Select {...control} name={side} defaultValue={String(side === "from" ? from : to)}>
              {numbers.map((number) => (
                <option key={number} value={number}>
                  v{number}
                </option>
              ))}
            </Select>
          )}
        </Field>
      ))}
      <Button type="submit" className="sm:mt-6">
        Compare
      </Button>
    </form>
  );
}

function VersionFacts({ identifier, view, side }: { identifier: string; view: IndexVersionView; side: string }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-xs text-secondary">{side}</dt>
      <dd>
        <Link href={`/indexes/${identifier}/versions/${view.version}`}>Version {view.version}</Link>
        <span className="text-secondary">
          , published{" "}
          <time dateTime={toIsoInstant(view.publishedAt)} className="num">
            {formatUtcDate(view.publishedAt)}
          </time>
          , spec hash{" "}
          <span className="font-mono text-sm" title={view.specHash}>
            {shortenHash(view.specHash)}
          </span>
        </span>
      </dd>
    </div>
  );
}

/** The comparison of two verified specs: a summary, every constituent with both weights, every other field. */
async function Changes({ from, to }: { from: VerifiedVersion; to: VerifiedVersion }) {
  const snapshot = await getMarketData()
    .getSnapshot()
    .catch((error: unknown) => {
      console.error("version diff: market data unavailable, tokens are shown by address", error);
      return null;
    });
  const symbols = symbolsOf(snapshot);
  const summary = summarizeDiff(diffSpecs(from.spec, to.spec));
  const weights = weightChanges(from.spec, to.spec);
  const fields = fieldChanges(from.spec, to.spec);
  const title = `Constituents of version ${from.version} and version ${to.version}`;

  return (
    <div className="flex flex-col gap-6">
      <section aria-labelledby="summary-heading">
        <h2 id="summary-heading" className="text-lg font-medium">
          Summary
        </h2>
        {summary.length === 0 ? (
          <p className="mt-1 max-w-measure">
            Same methodology: the two specs give the same constituents, weights and rules.
          </p>
        ) : (
          <ul aria-label="Changes" className="mt-2 flex max-w-measure list-disc flex-col gap-1 pl-4">
            {summary.map((change) => (
              <li key={change}>{change}</li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="weights-heading">
        <h2 id="weights-heading" className="text-lg font-medium">
          Constituents and target weights
        </h2>
        <p className="mt-1 mb-3 max-w-measure text-secondary">
          Every token of either version, with the target weight each version publishes. A difference is in percentage
          points.
        </p>
        <Table label={title}>
          <TableCaption>
            <span>{title}</span>
          </TableCaption>
          <TableHead>
            <TableRow>
              <TableHeader>Asset</TableHeader>
              <TableHeader>Change</TableHeader>
              <TableHeader numeric>v{from.version} weight</TableHeader>
              <TableHeader numeric>v{to.version} weight</TableHeader>
              <TableHeader numeric>Difference</TableHeader>
              <TableHeader>Token</TableHeader>
            </TableRow>
          </TableHead>
          <TableBody>
            {weights.map(({ token, kind, fromBps, toBps, changeBps }) => (
              <TableRow key={token} data-kind={kind}>
                <TableRowHeader>
                  <TokenLabel token={token} symbols={symbols} />
                </TableRowHeader>
                <TableCell className={kind === "unchanged" ? "text-secondary" : undefined}>
                  {KIND_LABELS[kind]}
                </TableCell>
                <TableCell numeric>
                  <WeightCell bps={fromBps} />
                </TableCell>
                <TableCell numeric>
                  <WeightCell bps={toBps} />
                </TableCell>
                <TableCell numeric>
                  <DifferenceCell bps={changeBps} />
                </TableCell>
                <TableCell>
                  <TokenAddress token={token} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>

      <section aria-labelledby="fields-heading">
        <h2 id="fields-heading" className="text-lg font-medium">
          Methodology fields
        </h2>
        {fields.length === 0 ? (
          <p className="mt-1 max-w-measure text-secondary">No field other than the weights differs.</p>
        ) : (
          <>
            <p className="mt-1 mb-3 max-w-measure text-secondary">
              Every field of the spec, other than the weights, whose value differs.
            </p>
            <Table label="Fields that differ">
              <TableCaption>
                <span>Fields that differ</span>
              </TableCaption>
              <TableHead>
                <TableRow>
                  <TableHeader>Field</TableHeader>
                  <TableHeader>Version {from.version}</TableHeader>
                  <TableHeader>Version {to.version}</TableHeader>
                </TableRow>
              </TableHead>
              <TableBody>
                {fields.map((change) => (
                  <TableRow key={`${change.field}-${change.token ?? ""}`}>
                    <TableRowHeader>
                      {change.field}
                      {change.token === null ? null : (
                        <>
                          {" "}
                          <TokenLabel token={change.token} symbols={symbols} />
                        </>
                      )}
                    </TableRowHeader>
                    <TableCell className="max-w-80 break-words whitespace-normal">{change.from}</TableCell>
                    <TableCell className="max-w-80 break-words whitespace-normal">{change.to}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </>
        )}
      </section>
      <FixedCaption />
    </div>
  );
}

/** Two versions of one index compared field by field, from their verified specs. */
export default async function VersionDiffPage({ params, searchParams }: Props) {
  const [{ identifier }, query] = await Promise.all([params, searchParams]);
  const from = versionParameter(query.from);
  const to = versionParameter(query.to);
  if (from === null || to === null) notFound();
  const pair = await loadVersionPair(getRegistryReader(), identifier, from, to);
  if (pair.status === "registry_not_deployed") {
    return (
      <Container className="py-8 md:py-12">
        <h1 className="text-xl font-medium">Indexes</h1>
        <div className="mt-6">
          <RegistryNotDeployedState {...pair} />
        </div>
      </Container>
    );
  }
  if (pair.status !== "ok") notFound();
  const { index, history } = pair;
  if (index.identifier !== identifier) {
    redirect(diffHref(index.identifier, pair.from.version, pair.to.version));
  }
  const name = nameOf(index.latest);
  const failing = [pair.from, pair.to].find((view) => !view.conformant);

  return (
    <Container className="flex flex-col gap-8 py-8 md:py-12">
      <header>
        <nav aria-label="Breadcrumb" className="text-sm text-secondary">
          <Link href="/indexes" variant="quiet" className={TOUCH_LINK}>
            Indexes
          </Link>
          <span aria-hidden="true"> / </span>
          <Link href={`/indexes/${index.identifier}`} variant="quiet" className={TOUCH_LINK}>
            {name}
          </Link>
          <span aria-hidden="true"> / </span>
          <span>Compare versions</span>
        </nav>
        <h1 className="mt-2 text-xl font-medium">
          {name}: version {pair.from.version} to version {pair.to.version}
        </h1>
        <p className="mt-2 max-w-measure text-secondary">
          Both versions stay published and verifiable. The changes below are computed by comparing the two specs, and
          only when both pass every check.
        </p>
        <dl className="mt-4 flex flex-col gap-3 sm:flex-row sm:gap-8">
          <VersionFacts identifier={index.identifier} view={pair.from} side="From" />
          <VersionFacts identifier={index.identifier} view={pair.to} side="To" />
        </dl>
      </header>
      <RegistryNotice chainId={pair.to.chainId} />
      {index.head.latestVersion > 1 ? (
        <VersionPicker identifier={index.identifier} history={history} from={pair.from.version} to={pair.to.version} />
      ) : null}
      {pair.from.version === pair.to.version ? (
        <Callout title={`Both sides are version ${pair.to.version}.`}>
          {index.head.latestVersion === 1
            ? "This index has one version, so there is nothing to compare yet."
            : "Choose two different versions to see what changed."}
        </Callout>
      ) : failing !== undefined ? (
        <Callout tone="negative" title={`Not compared: version ${failing.version} fails verification.`}>
          Nothing parsed from a version that fails a check is shown or compared. Its verification report is on{" "}
          <Link href={`/indexes/${index.identifier}/versions/${failing.version}`}>its page</Link>.
        </Callout>
      ) : pair.from.conformant && pair.to.conformant ? (
        <Changes from={pair.from} to={pair.to} />
      ) : null}
    </Container>
  );
}
