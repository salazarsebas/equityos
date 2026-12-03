import { describe, expect, test } from "bun:test";
import type { IndexSpec } from "@equityos/core";
import type { Address } from "viem";
import { buildSeedIndexes } from "../../scripts/seed/indexes";
import {
  acceptExplanation,
  checkSentence,
  type ExplanationInput,
  explanationFields,
  templateExplanation,
} from "../../src/lib/indexes/explain";
import { buildSpec } from "../registry/support";

const T1 = "0xb200000000000000000000000000000000000001" as const;
const T2 = "0xb200000000000000000000000000000000000002" as const;
const T3 = "0xb200000000000000000000000000000000000003" as const;
const T4 = "0xb200000000000000000000000000000000000004" as const;
const SYMBOLS = new Map<Address, string>([
  [T1, "AAPLc"],
  [T2, "MSFTc"],
  [T3, "NVDAc"],
  [T4, "TSLAc"],
]);

function input(spec: IndexSpec, previous: ExplanationInput["previous"] = null, version = 1): ExplanationInput {
  return { version, spec, previous, symbols: SYMBOLS };
}

describe("templateExplanation", () => {
  test("names up to four constituents", () => {
    const { spec } = buildSpec({ tokens: [T1, T2, T3, T4], weightsBps: [4_000, 3_000, 2_000, 1_000] });
    expect(templateExplanation(input(spec))[1]?.text).toBe(
      "The target weights are AAPLc at 40.00%, MSFTc at 30.00%, NVDAc at 20.00% and TSLAc at 10.00%.",
    );
  });

  test("states the composition, the largest weights, the rest and the rebalance rule", () => {
    const T5 = "0xb200000000000000000000000000000000000005" as const;
    const base = buildSpec({ tokenCount: 4 }).spec;
    const tokens = [T1, T2, T3, T4, T5];
    // Five tokens, one more than the test registry builds: the template reads the spec only, so it is assembled here.
    const spec: IndexSpec = {
      ...base,
      universe: { type: "static", tokens },
      weighting: { type: "fixed", weightsBps: [4_000, 3_000, 1_500, 1_000, 500] },
      pricing: { ...base.pricing, feeds: tokens.map((token): Address => `0xfeed${token.slice(6)}`) },
    };
    expect(templateExplanation(input(spec)).map(({ text }) => text)).toEqual([
      "Version 1 of Test Index holds 5 constituents with fixed target weights.",
      "The largest target weights are AAPLc at 40.00%, MSFTc at 30.00% and NVDAc at 15.00%.",
      "The other 2 constituents have 15.00% together.",
      "A rebalance is due when a holding drifts 5.00 pp from its target weight, and two rebalances are at least 1 day apart.",
    ]);
  });

  test("a token without a symbol is named by its shortened address", () => {
    const { spec } = buildSpec({ tokens: [T1, T2], weightsBps: [6_000, 4_000] });
    const sentences = templateExplanation({ ...input(spec), symbols: new Map() });
    expect(sentences[1]?.text).toBe("The target weights are 0xb200...0001 at 60.00% and 0xb200...0002 at 40.00%.");
  });

  test("names the weight bounds and the changes from the previous version", () => {
    const [first, second] = buildSeedIndexes(31_337).at(-1)?.versions ?? [];
    if (first === undefined || second === undefined) throw new Error("the seed has no index with two versions");
    const sentences = templateExplanation({
      version: 2,
      spec: second.spec,
      previous: { version: 1, spec: first.spec },
      symbols: new Map(),
    });
    const texts = sentences.map(({ text }) => text);
    expect(texts).toContain("No target weight may be above 25.00%.");
    expect(texts.at(-1)).toBe(
      "Compared with version 1: constituents added 1, removed 0, weights changed 1, other rule changes 3.",
    );
  });

  test("every sentence of every seeded version traces to its fields and is accepted", () => {
    for (const index of buildSeedIndexes(31_337)) {
      index.versions.forEach((version, i) => {
        const previousSpec = index.versions[i - 1]?.spec;
        const explanation: ExplanationInput = {
          version: i + 1,
          spec: version.spec,
          previous: previousSpec === undefined ? null : { version: i, spec: previousSpec },
          symbols: new Map(),
        };
        const catalog = explanationFields(explanation);
        const sentences = templateExplanation(explanation);
        for (const sentence of sentences) expect(checkSentence(sentence, catalog)).toEqual([]);
        expect(acceptExplanation(sentences, catalog)).toBe(true);
      });
    }
  });

  test("is the same for the same input", () => {
    const { spec } = buildSpec();
    expect(templateExplanation(input(spec))).toEqual(templateExplanation(input(structuredClone(spec))));
  });
});

describe("checkSentence", () => {
  const { spec } = buildSpec({ tokens: [T1, T2], weightsBps: [6_000, 4_000] });
  const catalog = explanationFields(input(spec));
  const weight = `constituent.${T1}.weight`;
  const symbol = `constituent.${T1}.symbol`;

  test("accepts a sentence whose every value is in a cited field", () => {
    expect(checkSentence({ text: "AAPLc carries 60.00% of the index.", fields: [symbol, weight] }, catalog)).toEqual(
      [],
    );
  });

  test("rejects a number that no cited field holds, even when another field holds it", () => {
    expect(checkSentence({ text: "AAPLc carries 65.00% of the index.", fields: [symbol, weight] }, catalog)).toEqual([
      { kind: "unsupported_number", number: "65.00" },
    ]);
    const other = `constituent.${T2}.weight`;
    expect(checkSentence({ text: "AAPLc carries 40.00%.", fields: [symbol, weight] }, catalog)).toEqual([
      { kind: "unsupported_number", number: "40.00" },
    ]);
    expect(checkSentence({ text: "AAPLc carries 40.00%.", fields: [symbol, other] }, catalog)).toEqual([]);
  });

  test("rejects an asset that is not in a cited field", () => {
    expect(checkSentence({ text: "TSLAc carries 60.00%.", fields: [weight] }, catalog)).toEqual([
      { kind: "unsupported_asset", asset: "TSLAc" },
    ]);
    expect(checkSentence({ text: "It holds 0xb200...0009.", fields: [symbol] }, catalog)).toContainEqual({
      kind: "unsupported_asset",
      asset: "0xb200...0009",
    });
  });

  test("rejects a claim about prices, trades, returns or advice", () => {
    for (const text of [
      "AAPLc trades at a fair price.",
      "You should hold AAPLc.",
      "AAPLc gave strong returns.",
      "Buy AAPLc now.",
      "AAPLc is worth $200.",
    ]) {
      expect(checkSentence({ text, fields: [symbol] }, catalog).map(({ kind }) => kind)).toContain("forbidden_claim");
    }
  });

  test("rejects a sentence without fields, with an unknown field, or too long", () => {
    expect(checkSentence({ text: "An index.", fields: [] }, catalog)).toEqual([{ kind: "no_field" }]);
    expect(checkSentence({ text: "An index.", fields: ["nope"] }, catalog)).toEqual([
      { kind: "unknown_field", field: "nope" },
    ]);
    expect(checkSentence({ text: "a".repeat(400), fields: ["name"] }, catalog)).toEqual([{ kind: "too_long" }]);
  });
});

describe("acceptExplanation", () => {
  const { spec } = buildSpec();
  const catalog = explanationFields(input(spec));

  test("one rejected sentence rejects the whole explanation", () => {
    const good = templateExplanation(input(spec));
    expect(acceptExplanation(good, catalog)).toBe(true);
    expect(acceptExplanation([...good, { text: "It gained 12% this year.", fields: ["name"] }], catalog)).toBe(false);
  });

  test("an empty or overlong explanation is rejected", () => {
    expect(acceptExplanation([], catalog)).toBe(false);
    const many = Array.from({ length: 9 }, () => ({ text: "Test Index.", fields: ["name"] }));
    expect(acceptExplanation(many, catalog)).toBe(false);
  });
});
