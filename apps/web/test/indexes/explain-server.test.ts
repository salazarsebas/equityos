import { afterEach, describe, expect, spyOn, test } from "bun:test";
import type { Address } from "viem";
import { type ExplanationInput, templateExplanation } from "../../src/lib/indexes/explain";
import {
  createExplanationCache,
  EXPLANATION_KEY_VARIABLE,
  type ExplanationWriter,
  explainVersion,
  explanationWriterFromEnv,
  parseSentences,
} from "../../src/server/explain";
import { buildSpec } from "../registry/support";

const T1 = "0xb200000000000000000000000000000000000001" as const;
const T2 = "0xb200000000000000000000000000000000000002" as const;
const INPUT: ExplanationInput = {
  version: 1,
  spec: buildSpec({ tokens: [T1, T2], weightsBps: [6_000, 4_000] }).spec,
  previous: null,
  symbols: new Map<Address, string>([
    [T1, "AAPLc"],
    [T2, "MSFTc"],
  ]),
};
const TEMPLATE = templateExplanation(INPUT);

function writerAnswering(answer: unknown): ExplanationWriter & { calls: number } {
  return {
    calls: 0,
    async write() {
      this.calls += 1;
      if (answer instanceof Error) throw answer;
      return answer;
    },
  };
}

/** Silences the logged rejections of a test; restored after it. */
let quiet: { mockRestore(): void } | null = null;
const silence = () => {
  quiet = spyOn(console, "error").mockImplementation(() => {});
};

afterEach(() => {
  quiet?.mockRestore();
  quiet = null;
});

describe("explanationWriterFromEnv", () => {
  test("no key, or an empty one, gives no writer", () => {
    expect(explanationWriterFromEnv({})).toBeNull();
    expect(explanationWriterFromEnv({ [EXPLANATION_KEY_VARIABLE]: "  " })).toBeNull();
    // Another credential of the environment does not enable it.
    expect(explanationWriterFromEnv({ ANTHROPIC_API_KEY: "sk-ant-test" })).toBeNull();
  });

  test("a key gives a writer, which requests nothing until it writes", () => {
    const fetchSpy = spyOn(globalThis, "fetch");
    expect(explanationWriterFromEnv({ [EXPLANATION_KEY_VARIABLE]: "sk-ant-test" })).not.toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });
});

describe("explainVersion", () => {
  test("without a writer it is the template, and no request is made", async () => {
    const fetchSpy = spyOn(globalThis, "fetch");
    expect(await explainVersion(INPUT, null, { key: "k" })).toEqual({ source: "template", sentences: TEMPLATE });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  test("a model answer whose every sentence traces to its fields is shown", async () => {
    const sentences = [
      {
        text: "AAPLc is the larger holding at 60.00%.",
        fields: [`constituent.${T1}.symbol`, `constituent.${T1}.weight`],
      },
      {
        text: "MSFTc makes up the remaining 40.00%.",
        fields: [`constituent.${T2}.symbol`, `constituent.${T2}.weight`],
      },
    ];
    expect(await explainVersion(INPUT, writerAnswering({ sentences }), { key: "k" })).toEqual({
      source: "model",
      sentences,
    });
  });

  test("an answer with a number, an asset or a claim no field supports gives the template", async () => {
    silence();
    for (const text of [
      "AAPLc is the larger holding at 65.00%.",
      "TSLAc is the larger holding at 60.00%.",
      "AAPLc at 60.00% is a good buy.",
    ]) {
      const answer = { sentences: [{ text, fields: [`constituent.${T1}.symbol`, `constituent.${T1}.weight`] }] };
      expect(await explainVersion(INPUT, writerAnswering(answer), { key: text })).toEqual({
        source: "template",
        sentences: TEMPLATE,
      });
    }
  });

  test("a malformed answer, a refusal or a failed request gives the template", async () => {
    silence();
    for (const answer of [
      null,
      "text",
      { sentences: "x" },
      { sentences: [{ text: 1, fields: [] }] },
      new Error("down"),
    ]) {
      expect((await explainVersion(INPUT, writerAnswering(answer), { key: "k" })).source).toBe("template");
    }
  });

  test("the outcome is kept per key, so a version is written once", async () => {
    const writer = writerAnswering({ sentences: TEMPLATE });
    const cache = createExplanationCache();
    await explainVersion(INPUT, writer, { key: "v1", cache });
    await explainVersion(INPUT, writer, { key: "v1", cache });
    expect(writer.calls).toBe(1);
  });
});

describe("parseSentences", () => {
  test("keeps the shape it expects and trims the text", () => {
    expect(parseSentences({ sentences: [{ text: " A. ", fields: ["name"] }] })).toEqual([
      { text: "A.", fields: ["name"] },
    ]);
    expect(parseSentences({ sentences: [{ text: "A.", fields: [1] }] })).toBeNull();
    expect(parseSentences({})).toBeNull();
  });
});
