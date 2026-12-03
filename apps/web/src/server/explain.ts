import "server-only";
import Anthropic from "@anthropic-ai/sdk";
import {
  acceptExplanation,
  type ExplanationInput,
  type ExplanationSentence,
  explanationFields,
  type FieldCatalog,
  MAX_SENTENCES,
  templateExplanation,
} from "@/lib/indexes/explain";

/**
 * The variable that enables the explanation written by a model. Unset or empty, the page shows the template
 * explanation and makes no request to any service. It is read on the server only and never sent to the browser.
 */
export const EXPLANATION_KEY_VARIABLE = "EXPLANATION_ANTHROPIC_API_KEY";

export const EXPLANATION_MODEL = "claude-opus-5-5";

/** Writes candidate sentences for a catalog. Returns whatever the model produced, still unchecked. */
export interface ExplanationWriter {
  write(catalog: FieldCatalog, example: readonly ExplanationSentence[]): Promise<unknown>;
}

/** Where an explanation shown on the page comes from. */
export type ExplanationSource = "template" | "model";

export interface Explanation {
  readonly source: ExplanationSource;
  readonly sentences: readonly ExplanationSentence[];
}

const SYSTEM_PROMPT = `You explain one published version of a stock index methodology in plain English, for someone reading its page.

You receive a catalog of fields: each has an id, a label and a value. Write two to six short sentences about the composition of the index, its largest target weights, its weight bounds, its rebalance rule and, when the catalog has them, the changes from the previous version.

Every sentence lists the ids of the catalog fields it states. Every number, ticker symbol and address in a sentence must be written exactly as it appears in the value of a field the sentence lists. State nothing that is not in the catalog: no prices, no market conditions, no history, no returns, no opinions and no advice about buying, selling or holding. Do not use the words price, trade, buy, sell, invest, return, performance, should or advice.

The example sentences show the facts available; you may reorder and rephrase them for a reader, keeping every value exact.`;

const OUTPUT_SCHEMA = {
  type: "object",
  properties: {
    sentences: {
      type: "array",
      items: {
        type: "object",
        properties: {
          text: { type: "string" },
          fields: { type: "array", items: { type: "string" } },
        },
        required: ["text", "fields"],
        additionalProperties: false,
      },
    },
  },
  required: ["sentences"],
  additionalProperties: false,
} as const;

/** How long one request may take before the template explanation is shown instead, in milliseconds. */
const REQUEST_TIMEOUT_MS = 20_000;

/**
 * A writer backed by the Claude API, or `null` when no key is configured. The key is passed explicitly, so no other
 * credential of the environment can enable requests by accident.
 */
export function explanationWriterFromEnv(env: Readonly<Record<string, string | undefined>>): ExplanationWriter | null {
  const apiKey = env[EXPLANATION_KEY_VARIABLE]?.trim() ?? "";
  if (apiKey === "") return null;
  const client = new Anthropic({ apiKey, timeout: REQUEST_TIMEOUT_MS, maxRetries: 1 });
  return {
    async write(catalog, example) {
      const fields = Object.fromEntries([...catalog].map(([id, { label, value }]) => [id, { label, value }]));
      const response = await client.beta.messages.create({
        model: EXPLANATION_MODEL,
        max_tokens: 4_000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        output_config: { effort: "low", format: { type: "json_schema", schema: OUTPUT_SCHEMA } },
        system: SYSTEM_PROMPT,
        messages: [
          {
            role: "user",
            content: JSON.stringify({ catalog: fields, example: { sentences: example } }),
          },
        ],
      });
      if (response.stop_reason !== "end_turn") return null;
      const text = response.content.flatMap((block) => (block.type === "text" ? [block.text] : [])).join("");
      return JSON.parse(text);
    },
  };
}

/** The sentences of a model answer, or `null` when the answer does not have the expected shape. */
export function parseSentences(raw: unknown): ExplanationSentence[] | null {
  if (typeof raw !== "object" || raw === null || !("sentences" in raw)) return null;
  const { sentences } = raw;
  if (!Array.isArray(sentences) || sentences.length > MAX_SENTENCES) return null;
  const parsed: ExplanationSentence[] = [];
  for (const sentence of sentences) {
    if (typeof sentence !== "object" || sentence === null) return null;
    if (!("text" in sentence) || !("fields" in sentence)) return null;
    const { text, fields } = sentence;
    if (typeof text !== "string" || !Array.isArray(fields)) return null;
    if (!fields.every((field): field is string => typeof field === "string")) return null;
    parsed.push({ text: text.trim(), fields });
  }
  return parsed;
}

/** Kept per version: a published version never changes, so neither does what may be said about it. */
const MAX_CACHED_EXPLANATIONS = 1_000;

export type ExplanationCache = Map<string, Promise<Explanation>>;

export function createExplanationCache(): ExplanationCache {
  return new Map();
}

/**
 * The explanation of a version. Without a writer it is the template, and nothing is requested. With one, the model
 * answer is shown only when every sentence passes `acceptExplanation` against the same catalog; an answer that
 * fails, a refusal, a timeout or any error gives the template instead. The outcome is kept per `key`.
 */
export function explainVersion(
  input: ExplanationInput,
  writer: ExplanationWriter | null,
  options: { readonly key: string; readonly cache?: ExplanationCache },
): Promise<Explanation> {
  const template = templateExplanation(input);
  if (writer === null) return Promise.resolve({ source: "template", sentences: template });
  const cached = options.cache?.get(options.key);
  if (cached !== undefined) return cached;
  const catalog = explanationFields(input);
  const result = writer
    .write(catalog, template)
    .then((raw): Explanation => {
      const sentences = parseSentences(raw);
      if (sentences !== null && acceptExplanation(sentences, catalog)) return { source: "model", sentences };
      console.error(`explanation ${options.key}: the model answer was rejected, the template is shown`);
      return { source: "template", sentences: template };
    })
    .catch((error: unknown): Explanation => {
      console.error(`explanation ${options.key}: the model request failed, the template is shown`, error);
      return { source: "template", sentences: template };
    });
  if (options.cache !== undefined) {
    if (options.cache.size >= MAX_CACHED_EXPLANATIONS) {
      const oldest = options.cache.keys().next();
      if (!oldest.done) options.cache.delete(oldest.value);
    }
    options.cache.set(options.key, result);
  }
  return result;
}
