import { describe, expect, test } from "bun:test";
import { BADGE_LABEL, type BadgeState, badgeEmbeds, badgeText, renderBadge } from "../../src/lib/indexes/badge";
import { badgeHandler, loadBadgeState } from "../../src/server/badge";
import { identifierContext, recordedRegistry } from "../api/support";

const DIVERSIFIED_ID = "0xd622e2a5c14a9c3da33be82cea76e20adeaf4a26ca46413ee21307d2c850d610";
const MISMATCHED_ID = "0x50f8aacd30bddc6f9e0fbca1501526b2ac01106e626678eab50a7867eb94d759";

const STATES: readonly BadgeState[] = [
  { status: "verified", chainId: 8453, indexId: DIVERSIFIED_ID, version: 2 },
  { status: "unverified", chainId: 8453, indexId: MISMATCHED_ID, version: 1, failedCheck: "C5" },
  { status: "not_found" },
  { status: "unavailable", reason: "registry_not_deployed" },
  { status: "unavailable", reason: "read_failed" },
];

describe("badgeText", () => {
  test("a verified version names the chain, the version and the index id", () => {
    const text = badgeText({ status: "verified", chainId: 8453, indexId: DIVERSIFIED_ID, version: 2 });
    expect(text).toMatchObject({ label: BADGE_LABEL, message: "verified on Base · v2 · 0xd622e2a5", tone: "positive" });
    expect(text.title).toContain(DIVERSIFIED_ID);
    expect(text.title).toContain("version 2");
  });

  test("a version that fails a check names the check and is not called verified", () => {
    const text = badgeText(STATES[1] as BadgeState);
    expect(text.message).toBe("fails check C5 · v1 · 0x50f8aacd");
    expect(text.tone).toBe("negative");
    expect(text.title).toContain("It is not verified.");
  });

  test("only the verified state claims verification", () => {
    for (const state of STATES) {
      const { message, title, tone } = badgeText(state);
      const claims = message.startsWith("verified") || tone === "positive";
      expect(claims).toBe(state.status === "verified");
      if (state.status !== "verified") expect(`${message} ${title}`).not.toMatch(/all checks pass/i);
    }
  });

  test("a registry that cannot be read says so instead of claiming anything", () => {
    expect(badgeText({ status: "unavailable", reason: "read_failed" })).toMatchObject({
      message: "cannot be read now",
      tone: "neutral",
    });
    expect(badgeText({ status: "not_found" }).message).toBe("not found");
  });
});

describe("renderBadge", () => {
  test("is a standalone SVG whose accessible name is the full statement", () => {
    const text = badgeText(STATES[0] as BadgeState);
    const svg = renderBadge(text);
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain(`<title>${text.title}</title>`);
    expect(svg).toContain(`aria-label="${text.title}"`);
    expect(svg).toContain(text.message);
    expect(svg).not.toContain("<script");
  });

  test("escapes every character that is markup", () => {
    const svg = renderBadge({ label: "a<b>", message: `"x" & 'y'`, title: "<t>", tone: "neutral" });
    expect(svg).toContain("a&lt;b&gt;");
    expect(svg).toContain("&quot;x&quot; &amp; &apos;y&apos;");
    expect(svg).toContain("<title>&lt;t&gt;</title>");
  });

  test("the width grows with the text, counted in characters", () => {
    const width = (message: string) =>
      Number(/width="(\d+)"/.exec(renderBadge({ label: "L", message, title: "", tone: "neutral" }))?.[1]);
    expect(width("ab") - width("a")).toBe(7);
    expect(width("··")).toBe(width("ab"));
  });
});

describe("badgeEmbeds", () => {
  test("link the badge image to the page of the index, on the site origin", () => {
    const { html, markdown } = badgeEmbeds("https://equityos.example", "diversified-equity-d622e2a5");
    const page = "https://equityos.example/indexes/diversified-equity-d622e2a5";
    const image = `${page}/badge.svg`;
    expect(html).toBe(
      `<a href="${page}"><img src="${image}" alt="${BADGE_LABEL} verification status" height="20"></a>`,
    );
    expect(markdown).toBe(`[![${BADGE_LABEL} verification status](${image})](${page})`);
  });
});

describe("loadBadgeState on the recorded registry", () => {
  const reader = recordedRegistry();

  test("an index whose latest version passes every check is verified", async () => {
    expect(await loadBadgeState(reader, "diversified-equity-d622e2a5")).toEqual({
      status: "verified",
      chainId: 31_337,
      indexId: DIVERSIFIED_ID,
      version: 2,
    });
  });

  test("an index whose latest version fails a check names it", async () => {
    expect(await loadBadgeState(reader, MISMATCHED_ID)).toEqual({
      status: "unverified",
      chainId: 31_337,
      indexId: MISMATCHED_ID,
      version: 1,
      failedCheck: "C5",
    });
  });

  test("an unknown or malformed identifier is not found", async () => {
    expect(await loadBadgeState(reader, "diversified-equity-ffffffff")).toEqual({ status: "not_found" });
    expect(await loadBadgeState(reader, "not an identifier")).toEqual({ status: "not_found" });
  });
});

describe("GET /indexes/{identifier}/badge.svg", () => {
  test("serves the SVG of a verified index, cached for the TTL of the registry heads", async () => {
    const response = await badgeHandler({ registry: recordedRegistry })(
      new Request("http://localhost/indexes/diversified-equity-d622e2a5/badge.svg"),
      identifierContext("diversified-equity-d622e2a5"),
    );
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("image/svg+xml; charset=utf-8");
    expect(response.headers.get("Cache-Control")).toBe("public, max-age=10");
    expect(response.headers.get("X-EquityOS-Badge-State")).toBe("verified");
    expect(await response.text()).toContain("verified on Local development chain · v2 · 0xd622e2a5");
  });

  test("a registry read that fails gives a badge that says so, never cached", async () => {
    const original = console.error;
    console.error = () => {};
    try {
      const response = await badgeHandler({
        registry: () => ({
          getIndex: () => Promise.reject(new Error("rpc down")),
        }),
      })(new Request("http://localhost/indexes/x/badge.svg"), identifierContext("x"));
      expect(response.status).toBe(200);
      expect(response.headers.get("Cache-Control")).toBe("no-store");
      expect(response.headers.get("X-EquityOS-Badge-State")).toBe("unavailable");
      const svg = await response.text();
      expect(svg).toContain("cannot be read now");
      expect(svg).not.toContain("verified on");
    } finally {
      console.error = original;
    }
  });

  test("an unknown index is answered with a badge, not cached", async () => {
    const response = await badgeHandler({ registry: recordedRegistry })(
      new Request("http://localhost/indexes/missing-ffffffff/badge.svg"),
      identifierContext("missing-ffffffff"),
    );
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.text()).toContain("not found");
  });
});
