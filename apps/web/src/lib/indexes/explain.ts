import { computeConstituents, type IndexSpec } from "@equityos/core";
import type { Address } from "viem";
import { formatCount, formatPercent, shortenAddress } from "@/lib/format";
import { diffSpecs } from "./diff";
import { formatDuration, formatPoints } from "./methodology";

/**
 * What an explanation may state: the verified spec of one version and, when it is verified too, the spec of the
 * version before it. Nothing else: no price, no balance, no market data other than the display symbol of a token.
 */
export interface ExplanationInput {
  readonly version: number;
  readonly spec: IndexSpec;
  /** The verified spec of the version before, with its number. `null` for version 1 or when it is not verified. */
  readonly previous: { readonly version: number; readonly spec: IndexSpec } | null;
  /** Display symbols by lowercase token address. A token without one is named by its shortened address. */
  readonly symbols: ReadonlyMap<Address, string>;
}

/** One field an explanation can cite: where it comes from, in words, and its value as display text. */
export interface ExplanationField {
  readonly label: string;
  readonly value: string;
}

/** Every citable field, by id. The ids are stable keys, not text. */
export type FieldCatalog = ReadonlyMap<string, ExplanationField>;

/** One sentence and the fields it states. */
export interface ExplanationSentence {
  readonly text: string;
  readonly fields: readonly string[];
}

/** How many of the largest constituents are named. All are named when only one more would be left over. */
const NAMED_CONSTITUENTS = 3;

function namedCount(total: number): number {
  return total <= NAMED_CONSTITUENTS + 1 ? total : NAMED_CONSTITUENTS;
}

function plural(count: number, singular: string, pluralForm = `${singular}s`): string {
  return count === 1 ? singular : pluralForm;
}

function count(value: number): string {
  return formatCount(BigInt(value));
}

/** The constituents of a spec, largest target weight first, then ascending token address. */
function ranked(spec: IndexSpec) {
  return computeConstituents(spec).sort(
    (a, b) => b.weightBps - a.weightBps || (a.token < b.token ? -1 : a.token > b.token ? 1 : 0),
  );
}

/**
 * Every field an explanation of the input may cite, with the exact text it is written as. Derived fields, such as
 * the weight of the constituents that are not named, are computed here from the spec with exact integer math.
 */
export function explanationFields({ version, spec, previous, symbols }: ExplanationInput): FieldCatalog {
  const fields = new Map<string, ExplanationField>();
  const add = (id: string, label: string, value: string) => fields.set(id, { label, value });
  const constituents = ranked(spec);
  add("name", "Name", spec.name);
  add("version", "Version", String(version));
  add("constituentCount", "Number of constituents", count(constituents.length));
  add("weighting", "Weighting", spec.weighting.type === "equal" ? "equal" : "fixed");
  for (const { token, weightBps } of constituents) {
    const symbol = symbols.get(token) ?? shortenAddress(token);
    add(`constituent.${token}.symbol`, `Symbol of ${symbol}`, symbol);
    add(`constituent.${token}.weight`, `Target weight of ${symbol}`, formatPercent(BigInt(weightBps)));
  }
  const others = constituents.slice(namedCount(constituents.length));
  if (others.length > 0) {
    add("others.count", "Constituents not named", count(others.length));
    const total = others.reduce((sum, { weightBps }) => sum + BigInt(weightBps), 0n);
    add("others.weight", "Combined target weight of the constituents not named", formatPercent(total));
  }
  const { constraints, rebalance } = spec;
  if (constraints?.maxWeightBps !== undefined) {
    add("maxWeight", "Maximum weight", formatPercent(BigInt(constraints.maxWeightBps)));
  }
  if (constraints?.minWeightBps !== undefined) {
    add("minWeight", "Minimum weight", formatPercent(BigInt(constraints.minWeightBps)));
  }
  add("driftThreshold", "Drift threshold", formatPoints(rebalance.driftThresholdBps));
  if (rebalance.minIntervalSeconds > 0) {
    add("minInterval", "Minimum rebalance interval", formatDuration(rebalance.minIntervalSeconds));
  }
  if (previous !== null) {
    const { added, removed, reweighted, rules } = diffSpecs(previous.spec, spec);
    add("previous.version", "Previous version", String(previous.version));
    add("previous.added", `Constituents added since version ${previous.version}`, count(added.length));
    add("previous.removed", `Constituents removed since version ${previous.version}`, count(removed.length));
    add("previous.reweighted", `Weights changed since version ${previous.version}`, count(reweighted.length));
    add("previous.rules", `Other rule changes since version ${previous.version}`, count(rules.length));
  }
  return fields;
}

/** `a`, `a and b`, `a, b and c`. */
function list(items: readonly string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/**
 * The explanation written by fixed templates: the same input always gives the same sentences, and every value in
 * a sentence is the text of a field it cites. It needs no service and is always available.
 */
export function templateExplanation(input: ExplanationInput): ExplanationSentence[] {
  const fields = explanationFields(input);
  const value = (id: string): string => {
    const field = fields.get(id);
    if (field === undefined) throw new Error(`no field ${id}`);
    return field.value;
  };
  const constituents = ranked(input.spec);
  const n = constituents.length;
  const sentences: ExplanationSentence[] = [
    {
      text: `Version ${value("version")} of ${value("name")} holds ${value("constituentCount")} ${plural(n, "constituent")} with ${value("weighting")} target weights.`,
      fields: ["version", "name", "constituentCount", "weighting"],
    },
  ];
  const named = constituents.slice(0, namedCount(n));
  const namedText = named.map(
    ({ token }) => `${value(`constituent.${token}.symbol`)} at ${value(`constituent.${token}.weight`)}`,
  );
  const namedFields = named.flatMap(({ token }) => [`constituent.${token}.symbol`, `constituent.${token}.weight`]);
  sentences.push(
    n === 1
      ? { text: `Its only constituent is ${namedText.join("")}.`, fields: namedFields }
      : {
          text: `${named.length < n ? "The largest target weights are" : "The target weights are"} ${list(namedText)}.`,
          fields: namedFields,
        },
  );
  if (fields.has("others.count")) {
    sentences.push({
      text: `The other ${value("others.count")} constituents have ${value("others.weight")} together.`,
      fields: ["others.count", "others.weight"],
    });
  }
  const bounds = [
    ...(fields.has("maxWeight") ? [{ text: `above ${value("maxWeight")}`, id: "maxWeight" }] : []),
    ...(fields.has("minWeight") ? [{ text: `below ${value("minWeight")}`, id: "minWeight" }] : []),
  ];
  if (bounds.length > 0) {
    sentences.push({
      text: `No target weight may be ${bounds.map(({ text }) => text).join(" or ")}.`,
      fields: bounds.map(({ id }) => id),
    });
  }
  sentences.push(
    fields.has("minInterval")
      ? {
          text: `A rebalance is due when a holding drifts ${value("driftThreshold")} from its target weight, and two rebalances are at least ${value("minInterval")} apart.`,
          fields: ["driftThreshold", "minInterval"],
        }
      : {
          text: `A rebalance is due when a holding drifts ${value("driftThreshold")} from its target weight.`,
          fields: ["driftThreshold"],
        },
  );
  if (fields.has("previous.version")) {
    sentences.push({
      text: `Compared with version ${value("previous.version")}: constituents added ${value("previous.added")}, removed ${value("previous.removed")}, weights changed ${value("previous.reweighted")}, other rule changes ${value("previous.rules")}.`,
      fields: ["previous.version", "previous.added", "previous.removed", "previous.reweighted", "previous.rules"],
    });
  }
  return sentences;
}

/** Why a sentence is rejected. */
export type SentenceProblem =
  | { readonly kind: "no_field" }
  | { readonly kind: "unknown_field"; readonly field: string }
  | { readonly kind: "unsupported_number"; readonly number: string }
  | { readonly kind: "unsupported_asset"; readonly asset: string }
  | { readonly kind: "forbidden_claim"; readonly word: string }
  | { readonly kind: "too_long" };

export const MAX_SENTENCE_LENGTH = 320;
export const MAX_SENTENCES = 8;

/**
 * Words an explanation never uses: it states the published rules and does not speak of prices, trades, returns or
 * what anyone should do. A price is never stated, so none can be read as executable.
 */
const FORBIDDEN =
  /\b(prices?|priced|pricing|executable|execute[sd]?|buy|buying|sell|selling|trade[sd]?|trading|invest(?:ed|ing|ment|ments)?|returns?|performance|profits?|gains?|loss(?:es)?|guarantee[sd]?|recommend(?:ed|s|ation)?|should|advice|safe|risky?|outperform\w*|cheap|expensive)\b|\$|USD/i;

const NUMBER = /\d+(?:[.,]\d+)*/g;
const ADDRESS = /0x[0-9a-fA-F]{4,}(?:\.\.\.[0-9a-fA-F]{4})?/g;
/** A word that reads as a ticker or a code: two or more capitals, optionally a lowercase suffix such as `AAPLc`. */
const TICKER = /\b[A-Z][A-Z0-9]+[a-z]?\b/g;

function tokens(text: string, pattern: RegExp): string[] {
  return [...text.matchAll(pattern)].map(([match]) => match);
}

/**
 * Checks one sentence against the catalog: it cites at least one field, every cited field exists, and every number,
 * address and ticker-like word in it appears in the value of a cited field. It uses no forbidden word and stays
 * short. Returns every problem found, none for an accepted sentence.
 */
export function checkSentence(sentence: ExplanationSentence, catalog: FieldCatalog): SentenceProblem[] {
  const problems: SentenceProblem[] = [];
  if (sentence.fields.length === 0) problems.push({ kind: "no_field" });
  const cited: string[] = [];
  for (const id of sentence.fields) {
    const field = catalog.get(id);
    if (field === undefined) problems.push({ kind: "unknown_field", field: id });
    else cited.push(field.value);
  }
  const citedText = cited.join(" ");
  const citedNumbers = new Set(tokens(citedText, NUMBER));
  const citedAssets = new Set([...tokens(citedText, ADDRESS), ...tokens(citedText, TICKER)]);
  const withoutAddresses = sentence.text.replace(ADDRESS, " ");
  for (const asset of tokens(sentence.text, ADDRESS)) {
    if (!citedAssets.has(asset)) problems.push({ kind: "unsupported_asset", asset });
  }
  for (const number of tokens(withoutAddresses, NUMBER)) {
    if (!citedNumbers.has(number)) problems.push({ kind: "unsupported_number", number });
  }
  for (const asset of tokens(withoutAddresses, TICKER)) {
    if (!citedAssets.has(asset)) problems.push({ kind: "unsupported_asset", asset });
  }
  const forbidden = FORBIDDEN.exec(sentence.text);
  if (forbidden !== null) problems.push({ kind: "forbidden_claim", word: forbidden[0] });
  if (sentence.text.length > MAX_SENTENCE_LENGTH) problems.push({ kind: "too_long" });
  return problems;
}

/**
 * Whether a whole explanation may be shown: one to `MAX_SENTENCES` sentences, each accepted by `checkSentence`.
 * A single rejected sentence rejects the explanation: it is shown whole or not at all.
 */
export function acceptExplanation(sentences: readonly ExplanationSentence[], catalog: FieldCatalog): boolean {
  return (
    sentences.length > 0 &&
    sentences.length <= MAX_SENTENCES &&
    sentences.every((sentence) => checkSentence(sentence, catalog).length === 0)
  );
}
