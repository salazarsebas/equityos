import { describe, expect, test } from "bun:test";
import { loadIndexChoices, loadVersionPair } from "../../src/server/indexes";
import { recordedRegistry } from "../api/support";

const DIVERSIFIED = "diversified-equity-d622e2a5";

describe("loadVersionPair on the recorded registry", () => {
  const reader = recordedRegistry();

  test("defaults to the latest version and the one before it", async () => {
    const pair = await loadVersionPair(reader, DIVERSIFIED);
    if (pair.status !== "ok") throw new Error(`unexpected ${pair.status}`);
    expect([pair.from.version, pair.to.version]).toEqual([1, 2]);
    expect(pair.from.conformant && pair.to.conformant).toBe(true);
    expect(pair.history.map(({ version }) => version)).toEqual([1, 2]);
  });

  test("loads the versions asked for, in either order", async () => {
    const pair = await loadVersionPair(reader, DIVERSIFIED, 2, 1);
    if (pair.status !== "ok") throw new Error(`unexpected ${pair.status}`);
    expect([pair.from.version, pair.to.version]).toEqual([2, 1]);
  });

  test("an index with one version compares it with itself", async () => {
    const pair = await loadVersionPair(reader, "single-asset-fdc98c0f");
    if (pair.status !== "ok") throw new Error(`unexpected ${pair.status}`);
    expect([pair.from.version, pair.to.version]).toEqual([1, 1]);
  });

  test("a version past the latest, or an unknown index, is reported", async () => {
    expect(await loadVersionPair(reader, DIVERSIFIED, 1, 3)).toEqual({ status: "version_not_found" });
    expect(await loadVersionPair(reader, DIVERSIFIED, 0, 2)).toEqual({ status: "version_not_found" });
    expect((await loadVersionPair(reader, "diversified-equity-ffffffff")).status).toBe("index_not_found");
  });
});

describe("loadIndexChoices", () => {
  test("lists the recorded indexes newest first", async () => {
    const choices = await loadIndexChoices(recordedRegistry());
    if (choices.status !== "ok") throw new Error(`unexpected ${choices.status}`);
    expect(choices.total).toBe(5);
    expect(choices.indexes[0]?.identifier).toBe(DIVERSIFIED);
  });

  test("an empty registry has no choice", async () => {
    expect(await loadIndexChoices(recordedRegistry("registry-empty"))).toEqual({ status: "ok", total: 0, indexes: [] });
  });
});
