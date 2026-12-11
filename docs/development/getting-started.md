# Getting started

How to set up the repository, run it and verify a change.

## Prerequisites

- [Bun](https://bun.sh) 1.3.14. The version is pinned in the `packageManager` field of the root `package.json`
  and CI uses the same one.
- [Node.js](https://nodejs.org) 22 or newer. The Next.js CLI runs on Node.js. `.nvmrc` holds the version CI uses.
- [Foundry](https://getfoundry.sh) 1.5.1, installed with `foundryup --install v1.5.1`.
- Git.

## Clone and install

```sh
git clone --recurse-submodules https://github.com/salazarsebas/equityos.git
cd equityos
bun install
```

Solidity dependencies are git submodules under `contracts/lib`. In an existing clone, fetch them with:

```sh
git submodule update --init --recursive
```

## Workspaces

| Workspace                 | Path                     | Notes                                               |
| ------------------------- | ------------------------ | --------------------------------------------------- |
| `@equityos/web`           | `apps/web`               | Next.js app, sources in `src/`                      |
| `@equityos/core`          | `packages/core`          | Compiled with `tsc` to `dist/`, tests in `test/`    |
| `@equityos/contracts-abi` | `packages/contracts-abi` | Typed contract ABIs and addresses, same build setup |
| `@equityos/sdk`           | `packages/sdk`           | Compiled with `tsc` to `dist/`, tests in `test/`    |

`contracts` is a Foundry project and is not a Bun workspace.

## Run the web app

```sh
bun run dev
```

The app is served at <http://localhost:3000>. To run the production build instead:

```sh
bun run build
bun run --filter @equityos/web start
```

A production server checks its configuration when it starts and answers 500 until the required variables are set:
see [Deployment](deployment.md#startup-check).

## Checks

Run from the repository root. These are the checks CI runs, in the same order.

```sh
bun run format:check
bun run lint
bun run typecheck
bun run test
bun run build
bun run test:e2e
```

`test:e2e` is a Playwright smoke test that runs against the production build. Install its browser once with
`bunx playwright install chromium` from `apps/web`. It starts three servers on ports 3100 to 3102, each on
recorded data: set `E2E_PORT` to use three other consecutive ports.

```sh
bun run contracts:fmt:check
bun run contracts:build
bun run contracts:test
```

`bun run test:integration` needs Foundry as well as Bun. It is described in [Local chain](local-chain.md).

`bun run format` rewrites files to match the formatter. `forge fmt --root contracts` does the same for Solidity.

To run a script in a single workspace, filter by package name:

```sh
bun run --filter @equityos/core test
```

### Coverage and mutation testing of the core

`bun run test:coverage:core` runs the tests of `packages/core` with every source file instrumented by Istanbul
(`scripts/core-coverage-preload.ts`), because Bun's own coverage reports neither statements nor branches. It
prints the coverage of each file and fails when statement or branch coverage of `packages/core/src` as a whole
is below 95%, or when a source file is not loaded by any test.

`bun run test:mutation` runs [Stryker](https://stryker-mutator.io) on `packages/core/src` and fails below a
mutation score of 80%. It is installed separately in `tools/mutation`, with its own lockfile, because Stryker
reads `tsconfig.json` with TypeScript 6 and the workspace uses TypeScript 7. Its Bun runner needs Bun 1.4 or
later and runs on Linux and macOS only; on Windows, run it in a Linux container. A full run takes about 30
minutes on 12 cores. `tools/mutation/incremental.json` keeps the result of every mutant, and a run tests again
only the mutants whose code or covering tests changed since. Commit the updated file with a change to
`packages/core`.

## Environment

| Variable                               | Used by    | Purpose                                                                                         |
| -------------------------------------- | ---------- | ----------------------------------------------------------------------------------------------- |
| `NEXT_PUBLIC_SITE_URL`                 | `apps/web` | Public origin for canonical URLs, `robots.txt` and the sitemap. Defaults to localhost.          |
| `BASE_RPC_URL`                         | `apps/web` | Base mainnet JSON-RPC endpoint for server-side market data. Required in production.             |
| `EQUITYOS_CHAIN_ID`                    | `apps/web` | Chain the index registry is read from: 8453 (default), 84532 or 31337.                          |
| `BASE_REGISTRY_RPC_URL`                | `apps/web` | Optional Base mainnet endpoint of the registry reads and event scan, instead of `BASE_RPC_URL`. |
| `EQUITYOS_RPC_URL`                     | `apps/web` | JSON-RPC endpoint of the registry chain when it is 84532 or 31337.                              |
| `EQUITYOS_LOG_CHUNK_BLOCKS`            | `apps/web` | Blocks per `eth_getLogs` request of the registry event scan. Defaults to 2000.                  |
| `EQUITYOS_REQUIRE_REGISTRY`            | `apps/web` | `true`: a production server refuses to start if the map has no registry on the chain.           |
| `KYBERSWAP_CLIENT_ID`                  | `apps/web` | `x-client-id` sent to the KyberSwap API for execution plans. Defaults to `equityos`.            |
| `NEXT_PUBLIC_BASE_RPC_URL`             | `apps/web` | Base mainnet JSON-RPC endpoint the browser reads balances from. Set it in production.           |
| `NEXT_PUBLIC_BASE_SEPOLIA_RPC_URL`     | `apps/web` | Base Sepolia JSON-RPC endpoint for the browser. Set it in production.                           |
| `NEXT_PUBLIC_ANVIL_RPC_URL`            | `apps/web` | Local Anvil endpoint, development builds only. Defaults to `http://127.0.0.1:8545`.             |
| `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` | `apps/web` | Enables the WalletConnect option of the connect dialog. Unset: the option is absent.            |

`apps/web/.env.example` lists the variables. A production server (`next start` or Vercel) checks them at startup
and refuses to serve when a required one is missing or two contradict each other; the production checklist is in
[Deployment](deployment.md). Outside production, an unset `BASE_RPC_URL` falls back to the public
Base endpoint, which is rate limited. The market data layer is described in
[Market data layer](../architecture/market-data.md), the registry variables in
[Registry reader](../architecture/registry-reader.md), and running against a local node in
[Local chain](local-chain.md).

The `NEXT_PUBLIC_*` variables are compiled into the browser bundle when the app is built, so they are public and
a change needs a new build. The two browser RPC endpoints fall back to the public Base endpoints, which are rate
limited: that is acceptable for local development and not for a deployment. The wallet layer is described in
[Wallet connection](../architecture/wallet.md).

## TypeScript configuration

Every workspace extends `tsconfig.base.json`. The packages have two configurations: `tsconfig.json` type-checks
sources and tests without emitting, and `tsconfig.build.json` emits `dist/` from `src/` only. The web app
type-checks its unit tests with `tsconfig.test.json`, which adds the Bun types that application code must not see.

The web app imports `@equityos/core` and `@equityos/contracts-abi` from source through `paths` entries in
`apps/web/tsconfig.json`, so type-checking and unit tests do not depend on a prior build of the packages.

`apps/web/test/market/live.test.ts` reads the live issuer API and Base mainnet, and
`apps/web/test/registry/live.test.ts` checks the deployment map against Base mainnet and Base Sepolia. Both are
read-only, skipped unless `LIVE_TESTS=1` is set, and not part of CI.

## Solidity toolchain

`contracts/foundry.toml` pins the compiler to solc 0.8.39 with the optimizer enabled and targets the `prague`
EVM version, which Base supports. `contracts/test/Setup.t.sol` asserts the EVM version so that a change to it is
deliberate. CI runs the tests with `FOUNDRY_PROFILE=ci`, which raises the number of fuzz runs.

## Continuous integration

`.github/workflows/ci.yml` runs on every pull request and on every push to `main`:

- `web`: install with a frozen lockfile, format check, lint, typecheck, test, core coverage, build, Playwright
  smoke test, mutation testing of the core.
- `contracts`: format check, build, test with the gas snapshot check, local deployment, coverage, Slither and
  Aderyn against the reviewed baseline ([Static analysis](../security/static-analysis.md)).
- `integration`: builds the contracts, checks the committed ABI modules against the build artifacts, then runs
  the deployment script, the seed and the registry reader against a local Anvil node.

When a dependency changes, commit the updated `bun.lock`. CI fails if the lockfile does not match
`package.json`.
