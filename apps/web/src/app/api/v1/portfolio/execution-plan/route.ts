import { executionPlanHandler } from "@/server/api/execution";
import { createExecutionLimits, getExecutionClient, getQuoteProvider } from "@/server/execution";
import { getMarketData, marketDataMode } from "@/server/market";
import { getRegistryReader, registryMode } from "@/server/registry";

export { preflightPost as OPTIONS } from "@/server/api/http";

export const dynamic = "force-dynamic";
/** Longer than the request deadline of 45 seconds, so the handler answers before the platform stops it. */
export const maxDuration = 60;

export const POST = executionPlanHandler({
  registry: getRegistryReader,
  mode: registryMode,
  marketData: getMarketData,
  marketMode: marketDataMode,
  provider: getQuoteProvider,
  executionClient: getExecutionClient,
  limits: createExecutionLimits(),
});
