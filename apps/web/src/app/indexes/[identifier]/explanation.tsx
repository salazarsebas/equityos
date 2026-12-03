import type { ReactNode } from "react";
import { Skeleton } from "@/components/ui/skeleton";
import { Tag } from "@/components/ui/tag";
import { formatUtcDateTime, toIsoInstant } from "@/lib/format";
import { type ExplanationInput, explanationFields, type FieldCatalog } from "@/lib/indexes/explain";
import { createExplanationCache, explainVersion, explanationWriterFromEnv } from "@/server/explain";
import type { IndexVersionView } from "@/server/registry";
import { symbolsOf } from "../token-label";
import type { SnapshotResult } from "./composition";

type VerifiedVersion = Extract<IndexVersionView, { conformant: true }>;

/** Read once per server process: the key is part of the deployment, not of a request. */
const writer = explanationWriterFromEnv(process.env);
const cache = createExplanationCache();

/** What each sentence states, in words. A symbol is left out when the weight of the same token is cited. */
function sources(fields: readonly string[], catalog: FieldCatalog): string {
  const labels = fields
    .filter((id) => !(id.endsWith(".symbol") && fields.includes(id.replace(/\.symbol$/, ".weight"))))
    .flatMap((id) => catalog.get(id)?.label ?? []);
  return [...new Set(labels)].join(", ");
}

function Frame({ children }: { children: ReactNode }) {
  return (
    <section aria-labelledby="explanation-heading">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <h2 id="explanation-heading" className="text-lg font-medium">
          Explanation
        </h2>
        <Tag tone="info">Generated analysis</Tag>
      </div>
      {children}
    </section>
  );
}

type ExplanationProps = {
  view: VerifiedVersion;
  /** The version before the one shown, when it is in the history the page read. */
  previous: IndexVersionView | undefined;
  snapshot: SnapshotResult;
};

/**
 * The composition, rules and changes of a verified version in plain sentences, each with the fields it states.
 * It is computed from the published specs only and states no price.
 */
export async function Explanation({ view, previous, snapshot }: ExplanationProps) {
  const market = await snapshot;
  const symbols = symbolsOf(market);
  const input: ExplanationInput = {
    version: view.version,
    spec: view.spec,
    previous:
      previous?.conformant === true && previous.version === view.version - 1
        ? { version: previous.version, spec: previous.spec }
        : null,
    symbols,
  };
  const catalog = explanationFields(input);
  const { source, sentences } = await explainVersion(input, writer, {
    key: `${view.chainId}:${view.indexId}:${view.version}:${market === null ? "addresses" : "symbols"}`,
    cache,
  });

  return (
    <Frame>
      <p className="mt-1 max-w-measure text-secondary">
        {source === "model"
          ? "Written by a language model from the published spec, then checked: every number and asset in it matches a field it cites. It is shown only when every sentence passes."
          : "Written by fixed templates from the published spec: the same spec always gives the same text."}{" "}
        It states no prices and is not advice.
      </p>
      <ol data-source={source} className="mt-3 flex max-w-measure flex-col gap-3">
        {sentences.map(({ text, fields }) => (
          <li key={text}>
            <p>{text}</p>
            <p className="text-xs text-secondary">From: {sources(fields, catalog)}</p>
          </li>
        ))}
      </ol>
      <p className="mt-3 text-xs text-secondary">
        Data: the spec of version {view.version}
        {input.previous === null ? "" : ` and of version ${input.previous.version}`}, published{" "}
        <time dateTime={toIsoInstant(view.publishedAt)} className="num">
          {formatUtcDateTime(view.publishedAt)}
        </time>
        {market === null ? (
          ". Tokens are named by address: the asset list could not be read."
        ) : (
          <>
            ; symbols from the issuer asset list read{" "}
            <time dateTime={toIsoInstant(BigInt(market.assetList.fetchedAt))} className="num">
              {formatUtcDateTime(BigInt(market.assetList.fetchedAt))}
            </time>
            .
          </>
        )}
      </p>
    </Frame>
  );
}

/** The frame of the explanation while the asset list, and a model answer when one is configured, load. */
export function ExplanationSkeleton() {
  return (
    <Frame>
      <div aria-busy="true" className="mt-3 flex max-w-measure flex-col gap-2">
        <span className="sr-only">Loading the explanation</span>
        <Skeleton className="h-4 w-full" />
        <Skeleton className="h-4 w-5/6" />
        <Skeleton className="h-4 w-2/3" />
      </div>
    </Frame>
  );
}
