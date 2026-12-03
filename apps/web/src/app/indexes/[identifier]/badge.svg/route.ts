import { badgeHandler } from "@/server/badge";
import { getRegistryReader } from "@/server/registry";

export const dynamic = "force-dynamic";

export const GET = badgeHandler({ registry: getRegistryReader });
