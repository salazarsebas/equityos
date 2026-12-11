import { defineConfig, devices } from "@playwright/test";

/** First of three consecutive ports. Set `E2E_PORT` when the default ones are taken. */
const port = Number(process.env.E2E_PORT ?? 3100);
const MARKET_REPLAY_DIR = "test/fixtures/market";
/**
 * A production build refuses to replay a recording unless this flag is `1`, and a deployment refuses it
 * always. Only these smoke tests set it: see `src/server/data-mode.ts`.
 */
const EQUITYOS_REPLAY_FOR_TESTS = "1";

function server(serverPort: number, env: Record<string, string>) {
  return {
    command: `bun run start --port ${serverPort}`,
    url: `http://127.0.0.1:${serverPort}`,
    env: { ...env, MARKET_REPLAY_DIR, EQUITYOS_REPLAY_FOR_TESTS },
    reuseExistingServer: !process.env.CI,
    timeout: 30_000,
  };
}

/**
 * Smoke tests against the production build. Run `bun run build` first. No server makes network access, and
 * each one sees the same values on every run:
 *
 * - The main server replays the recorded market data of `test/fixtures/market`, with the clock fixed at the
 *   recorded block, and the recorded registry of `test/fixtures/registry`: a local chain after the seed.
 * - The second server has no registry: it reads Base Sepolia, where the deployment map records no deployment, so
 *   nothing is requested from it.
 * - The third server replays a registry that is deployed and holds no index.
 *
 * `e2e/servers.ts` gives the tests the address of the second and the third.
 */
export default defineConfig({
  testDir: "e2e",
  testMatch: "**/*.e2e.ts",
  // Rendered on Linux only (see e2e/visual.e2e.ts), so the path carries no platform suffix.
  snapshotPathTemplate: "{testDir}/__screenshots__/{testFileName}/{arg}{ext}",
  fullyParallel: true,
  forbidOnly: Boolean(process.env.CI),
  retries: 0,
  reporter: "list",
  timeout: 20_000,
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    ...devices["Desktop Chrome"],
  },
  webServer: [
    server(port, {
      REGISTRY_REPLAY_DIR: "test/fixtures/registry",
      // The account of the usage seed that stands for a team or test account.
      EQUITYOS_EXCLUDED_ACCOUNTS: "0x5eed00000000000000000000000000000000000e=Local seed test account",
    }),
    server(port + 1, { EQUITYOS_CHAIN_ID: "84532" }),
    server(port + 2, { REGISTRY_REPLAY_DIR: "test/fixtures/registry-empty" }),
  ],
});
