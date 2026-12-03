import type { CheckId } from "@equityos/core";
import { shortenHash } from "@/lib/format";
import { chainName } from "./chains";

/**
 * What a badge states about the latest version of an index, or why it states nothing about it. Only `verified`
 * claims verification, and only for the version and the index named.
 */
export type BadgeState =
  | {
      readonly status: "verified";
      readonly chainId: number;
      readonly indexId: string;
      readonly version: number;
    }
  | {
      readonly status: "unverified";
      readonly chainId: number;
      readonly indexId: string;
      readonly version: number;
      /** The first check the version fails. */
      readonly failedCheck: CheckId;
    }
  /** The identifier does not name an index of the registry. */
  | { readonly status: "not_found" }
  /** The registry has no code on the configured chain, or the read failed: nothing is known. */
  | { readonly status: "unavailable"; readonly reason: "registry_not_deployed" | "read_failed" };

export interface BadgeText {
  readonly label: string;
  readonly message: string;
  /** The full statement, for the accessible name and the tooltip. */
  readonly title: string;
  readonly tone: "positive" | "negative" | "neutral";
}

export const BADGE_LABEL = "EquityOS index";

/** The words of a badge, from its state alone. */
export function badgeText(state: BadgeState): BadgeText {
  switch (state.status) {
    case "verified":
      return {
        label: BADGE_LABEL,
        message: `verified on ${chainName(state.chainId)} · v${state.version} · ${shortenHash(state.indexId)}`,
        title: `Index ${state.indexId}, version ${state.version}: all checks pass against the index registry on ${chainName(state.chainId)}.`,
        tone: "positive",
      };
    case "unverified":
      return {
        label: BADGE_LABEL,
        message: `fails check ${state.failedCheck} · v${state.version} · ${shortenHash(state.indexId)}`,
        title: `Index ${state.indexId}, version ${state.version}: fails check ${state.failedCheck} against the index registry on ${chainName(state.chainId)}. It is not verified.`,
        tone: "negative",
      };
    case "not_found":
      return {
        label: BADGE_LABEL,
        message: "not found",
        title: "No index with this identifier is published in the index registry. Nothing is verified.",
        tone: "neutral",
      };
    case "unavailable":
      return {
        label: BADGE_LABEL,
        message: state.reason === "registry_not_deployed" ? "registry not deployed" : "cannot be read now",
        title:
          state.reason === "registry_not_deployed"
            ? "The index registry is not deployed on the configured chain. Nothing is verified."
            : "The index registry could not be read. Verification is unknown, not confirmed.",
        tone: "neutral",
      };
  }
}

/** Background of the message half. Each one has a contrast ratio of at least 4.5 with white text. */
const TONE_COLORS: Readonly<Record<BadgeText["tone"], string>> = {
  positive: "#166534",
  negative: "#b91c1c",
  neutral: "#52525b",
};
const LABEL_COLOR = "#27272a";

/** Advance of one character of an 11 px monospace font, in pixels: 0.6 em. */
const CHAR_WIDTH = 6.6;
const PADDING = 6;
const HEIGHT = 20;

function escapeXml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&apos;");
}

/** Width a run of text takes, rounded up to a whole pixel. Characters are counted, not UTF-16 units. */
function textWidth(text: string): number {
  return Math.ceil([...text].length * CHAR_WIDTH);
}

/** The size of the badge of a text, in pixels, as `renderBadge` draws it. */
export function badgeSize(text: BadgeText): { width: number; height: number } {
  return { width: textWidth(text.label) + textWidth(text.message) + 4 * PADDING, height: HEIGHT };
}

/**
 * The badge as a standalone SVG document: two halves, label and message, with the full statement as its title.
 * Each text run is drawn at the width computed for it, so a fallback font cannot overflow its half.
 */
export function renderBadge(text: BadgeText): string {
  const labelText = textWidth(text.label);
  const messageText = textWidth(text.message);
  const labelWidth = labelText + 2 * PADDING;
  const messageWidth = messageText + 2 * PADDING;
  const { width } = badgeSize(text);
  const title = escapeXml(text.title);
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${HEIGHT}" viewBox="0 0 ${width} ${HEIGHT}" role="img" aria-label="${title}">`,
    `<title>${title}</title>`,
    `<rect width="${labelWidth}" height="${HEIGHT}" fill="${LABEL_COLOR}"/>`,
    `<rect x="${labelWidth}" width="${messageWidth}" height="${HEIGHT}" fill="${TONE_COLORS[text.tone]}"/>`,
    `<g fill="#ffffff" font-family="'IBM Plex Mono', ui-monospace, SFMono-Regular, Menlo, Consolas, monospace" font-size="11">`,
    `<text x="${PADDING}" y="14" textLength="${labelText}" lengthAdjust="spacingAndGlyphs">${escapeXml(text.label)}</text>`,
    `<text x="${labelWidth + PADDING}" y="14" textLength="${messageText}" lengthAdjust="spacingAndGlyphs">${escapeXml(text.message)}</text>`,
    "</g>",
    "</svg>",
  ].join("");
}

/** The path of the badge of an index. It always describes the latest version. */
export function badgePath(identifier: string): string {
  return `/indexes/${identifier}/badge.svg`;
}

/** Markup to paste elsewhere: the badge, linked to the page of the index. */
export function badgeEmbeds(siteUrl: string, identifier: string): { html: string; markdown: string } {
  const page = new URL(`/indexes/${identifier}`, siteUrl).toString();
  const image = new URL(badgePath(identifier), siteUrl).toString();
  const alt = `${BADGE_LABEL} verification status`;
  return {
    html: `<a href="${page}"><img src="${image}" alt="${alt}" height="20"></a>`,
    markdown: `[![${alt}](${image})](${page})`,
  };
}
