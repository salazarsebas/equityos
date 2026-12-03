import "server-only";
import { type BadgeState, badgeText, renderBadge } from "@/lib/indexes/badge";
import { HEADS_CACHE, type IndexSummary, type RegistryReader } from "./registry";

/** The state of the badge of an index that was read: its latest version and whether it passes every check. */
export function badgeStateOf({ latest }: Pick<IndexSummary, "latest">): BadgeState {
  const failed = latest.verification.checks.find(({ status }) => status === "fail");
  const named = { chainId: latest.chainId, indexId: latest.indexId, version: latest.version };
  if (latest.conformant) return { status: "verified", ...named };
  // A version that is not conformant fails a check; C1 is named if the report somehow has none.
  return { status: "unverified", ...named, failedCheck: failed?.id ?? "C1" };
}

/** The state of the badge of an identifier, read from the registry. */
export async function loadBadgeState(
  reader: Pick<RegistryReader, "getIndex">,
  identifier: string,
): Promise<BadgeState> {
  const found = await reader.getIndex(identifier);
  if (found.status === "registry_not_deployed") return { status: "unavailable", reason: "registry_not_deployed" };
  if (found.status !== "ok") return { status: "not_found" };
  return badgeStateOf(found.index);
}

export interface BadgeHandlerOptions {
  readonly registry: () => Pick<RegistryReader, "getIndex">;
}

type BadgeContext = { params: Promise<{ identifier: string }> };

/**
 * `GET /indexes/{identifier}/badge.svg`: the badge of the latest version of an index. Every state is answered with
 * an image and status 200, so an embed never shows a broken image, and the state is repeated in a header for
 * machines. Only a verified version is cached, for the TTL of the registry heads: a new version shows within
 * seconds. A read that fails says that the index cannot be read; it never claims verification.
 */
export function badgeHandler({ registry }: BadgeHandlerOptions) {
  return async (_request: Request, context: BadgeContext): Promise<Response> => {
    const { identifier } = await context.params;
    let state: BadgeState;
    try {
      state = await loadBadgeState(registry(), identifier);
    } catch (error) {
      console.error(`badge ${identifier}: the registry could not be read`, error);
      state = { status: "unavailable", reason: "read_failed" };
    }
    return new Response(renderBadge(badgeText(state)), {
      status: 200,
      headers: {
        "Content-Type": "image/svg+xml; charset=utf-8",
        "Cache-Control": state.status === "verified" ? `public, max-age=${HEADS_CACHE.ttlSeconds}` : "no-store",
        "X-Content-Type-Options": "nosniff",
        "X-EquityOS-Badge-State": state.status,
      },
    });
  };
}
