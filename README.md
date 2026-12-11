<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/brand/logo-dark.svg">
    <img alt="EquityOS" src="docs/brand/logo.svg" height="64">
  </picture>
</h1>

<h3 align="center">Open, verifiable indexes for tokenized stocks on Base.</h3>

<p align="center">
  An index is a published rule set, not a fund. Its exact bytes and hash live onchain, anyone can recompute its
  weights, and whoever follows it keeps the tokens in their own wallet.
</p>

<p align="center">
  <a href="https://github.com/salazarsebas/equityos/actions/workflows/ci.yml?query=branch%3Amain"><img alt="CI" src="https://github.com/salazarsebas/equityos/actions/workflows/ci.yml/badge.svg?branch=main"></a>
  <a href="https://basescan.org/address/0x4BD4D49A9C88f75FB97674488E23A7Fa59F9506c#code"><img alt="Network: Base mainnet" src="https://img.shields.io/badge/network-Base%20mainnet-0052FF"></a>
  <a href="https://basescan.org/address/0x4BD4D49A9C88f75FB97674488E23A7Fa59F9506c#code"><img alt="Source verified on Basescan" src="https://img.shields.io/badge/source-verified-2ea44f"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue"></a>
</p>

<p align="center">
  <a href="https://equityos.acachete.xyz"><b>Open the app</b></a> &nbsp;·&nbsp;
  <a href="https://equityos.acachete.xyz/developers"><b>Developers</b></a> &nbsp;·&nbsp;
  <a href="docs/api/README.md"><b>API</b></a> &nbsp;·&nbsp;
  <a href="docs/architecture/methodology-spec.md"><b>Methodology spec</b></a> &nbsp;·&nbsp;
  <a href="https://basescan.org/address/0x4BD4D49A9C88f75FB97674488E23A7Fa59F9506c#code"><b>IndexRegistry on Basescan</b></a>
</p>

> [!IMPORTANT]
> **Live on Base mainnet, not audited.** The two contracts are deployed on Base mainnet (chain 8453) and their source
> is verified on Basescan and Sourcify. They have not been externally audited. Reference prices are not executable
> prices, nothing here is investment advice, and execution is not offered to requests from the United States and its
> territories.

---

**EquityOS** is open index infrastructure for the tokenized stocks on Base. An author writes an index as a small JSON
document (which tokens, how they are weighted, when a holder should rebalance) and publishes its canonical bytes to
`IndexRegistry`, an ownerless contract that keeps every version forever. Anyone can read those bytes back, check
them against their hash and recompute the weights with the open calculator. A holder compares their own wallet
with the index and rebalances from it, signing every transaction themselves; the site holds no key and no funds.

## Contents

- [The problem](#the-problem)
- [How EquityOS works](#how-equityos-works)
- [System architecture](#system-architecture)
- [Index lifecycle](#index-lifecycle)
- [Verification](#verification)
- [Rebalancing from your wallet](#rebalancing-from-your-wallet)
- [Network metrics](#network-metrics)
- [Deployments](#deployments)
- [What the app does today](#what-the-app-does-today)
- [Build on EquityOS](#build-on-equityos)
- [Verify it yourself](#verify-it-yourself)
- [Quality and security](#quality-and-security)
- [Repository layout](#repository-layout)
- [Developing](#developing)
- [Documentation](#documentation)
- [License](#license)

---

## The problem

An index is usually three things: a name, a list of weights and a methodology document. Whoever publishes it can
change any of them, and a reader cannot tell which version of the rules produced the weights they see. Following
the index usually means buying a fund or an index token, so the holder gives up custody to follow rules they
cannot check.

Tokenized stocks on Base change what is possible. The constituents are tokens with public state, reference prices
come from onchain feeds, and a wallet can hold the stocks directly. What is missing is a neutral place to publish
the rules, a way for anyone to check that the weights follow from them, and a way to follow an index without
handing the tokens to anyone.

## How EquityOS works

| Idea                                 | What it means in practice                                                                                                                                                                                             |
| ------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **An index is a methodology**        | A JSON document of the schema `equityos.index/1`: a static universe of up to 64 tokens, equal or fixed weights, optional weight bounds, a Chainlink feed per token, and a drift threshold that calls for a rebalance. |
| **Its bytes are its identity**       | The document is canonicalized with RFC 8785 and hashed with keccak256. The same rules on the same chain always give the same hash, and a different hash always means different rules.                                 |
| **The registry only stores**         | `IndexRegistry` keeps the exact bytes, a hash it computes itself and a mirror of the tokens and weights. It has no owner, no admin, no upgrade path and no fee. Versions are appended and never overwritten.          |
| **Anyone recomputes**                | `@equityos/core` is a pure TypeScript implementation of the spec, the calculation and five verification checks. The web app, the API, the SDK and `cast` reach the same answer from the same bytes.                   |
| **Following happens in your wallet** | There is no pooled fund and no index token. The portfolio page compares any address with an index, and the owner rebalances by signing approvals and swaps in their own wallet.                                       |

## System architecture

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/system-architecture-dark.svg">
  <img alt="EquityOS system architecture: the web app and the user's wallet, the server with the public API, registry reader, market data and execution planner, the shared packages, the offchain APIs, and the contracts, tokens, feeds and router on Base mainnet" src="docs/diagrams/system-architecture.svg">
</picture>

1. **Browser.** The web app reads everything through the public API and renders pages that work without a wallet.
   When a transaction is needed (publishing an index, executing a plan) it decodes and checks every call again and
   asks the user's wallet to sign. The site never signs.
2. **Server.** A Next.js app that only reads and computes. The registry reader scans the contract events and reads
   versions at one block; the market data layer reads the listed tokens, their B20 state and their Chainlink
   reference prices; the execution planner turns a plan into verified calls with aggregator quotes, pre-trade checks
   and a simulation. All of it is served as the [public API v1](docs/api/README.md).
3. **Packages.** `@equityos/core` holds the methodology, the calculation and the checks, with no chain, file or clock
   access. `@equityos/sdk` is a typed client of the API plus a verifier that reads the registry directly.
   `@equityos/contracts-abi` carries the ABIs and the deployment map.
4. **Base mainnet.** `IndexRegistry` and `RebalanceLog`, the B20 tokenized stocks and USDC, the Chainlink tokenized
   equity feeds, and the aggregator router that executes the swaps the wallet signs.

## Index lifecycle

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/index-lifecycle-dark.svg">
  <img alt="Index lifecycle: write, validate, canonicalize and hash offchain, then createIndex, publishVersion and deprecate on the IndexRegistry" src="docs/diagrams/index-lifecycle.svg">
</picture>

- **Write and check offchain.** The [Index Studio](docs/product/index-studio.md) at `/studio`, or any client, builds
  the document. `validateSpec` enforces the JSON Schema and the eight rules a schema cannot express (ascending
  tokens, one feed and one weight per token, weights summing to 10,000 bps, weight bounds, NFC text, at most 8,192
  canonical bytes).
- **Publish onchain.** `createIndex(salt, spec, tokens, weightsBps)` writes version 1 in the same call. The index id is
  `keccak256(abi.encode(creator, salt))`, so nobody can publish into another creator's namespace.
- **Evolve.** Only the creator can call `publishVersion`, with `expectedVersion = latestVersion + 1`, so a duplicate or
  stale submission reverts instead of publishing twice. Every older version stays readable.
- **Retire.** `deprecate` is terminal and blocks new versions. It deletes nothing, and `RebalanceLog` still accepts
  the old versions.

The contract model, limits and gas figures are in [Index registry](docs/architecture/index-registry.md); the document
format is in [Methodology spec](docs/architecture/methodology-spec.md).

## Verification

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/verification-dark.svg">
  <img alt="Verification: the spec bytes, the stored hash, the stored constituents and the chain id are read at one block, then checks C1 to C5 decide whether the version is conformant" src="docs/diagrams/verification.svg">
</picture>

The registry accepts any bytes, so a version is trusted only after it passes five checks. `verifyVersion` computes
them from the four values read at one block and from nothing else, so the result never changes for a version:

| Check | Name                | Passes when                                                                                     |
| ----- | ------------------- | ----------------------------------------------------------------------------------------------- |
| C1    | Hash matches        | `keccak256(specBytes)` equals the hash the registry stored                                      |
| C2    | Well-formed         | The bytes are UTF-8 and one JSON value without repeated property names                          |
| C3    | Canonical form      | The bytes are exactly the RFC 8785 form of the value they parse to                              |
| C4    | Valid methodology   | The value is a valid `equityos.index/1` document whose `chainId` is the chain it was read from  |
| C5    | Composition matches | The tokens and weights the registry stores are the ones `equityos.calc/1` derives from the spec |

A version is conformant only when all five pass, and nothing (a name, a weight, a plan) is computed from one that is
not. The checks say the published rules are well formed and consistent with the chain; they say nothing about
whether an index is a good investment. Every index page shows the five results, the stored bytes and the commands to
repeat them ([Index profile](docs/product/index-profile.md)).

## Rebalancing from your wallet

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/rebalance-flow-dark.svg">
  <img alt="Rebalance flow: compare and plan at reference prices, prepare an executable plan with quotes, checks and a simulation, verify it again in the browser, sign approvals, swaps and the RebalanceLog attestation in the wallet, then read the balances again" src="docs/diagrams/rebalance-flow.svg">
</picture>

1. **Compare.** `/portfolio` compares any address with a conformant version: current weights, drift and the index's
   drift threshold, at Chainlink reference prices. Nothing is stored; the whole state is in the link.
2. **Plan.** A rebalance plan sells what is above target and buys what is below; a buy-only plan never sells. Both are
   arithmetic at reference prices, not quotes.
3. **Prepare.** For the connected owner, where execution is available, the server quotes each leg with an aggregator,
   decodes and verifies the returned calldata, reads pause state, transfer policies, the multiplier schedule, balances
   and allowances at one block, and simulates every call at that block. It answers with a ready plan, its hash and an
   expiry, or with a blocked plan and every check that ran.
4. **Review.** The browser verifies every call again, reads token decimals and feeds itself, and shows each call
   decoded. Every warning has to be acknowledged.
5. **Sign.** The wallet signs exact approvals, sells, buys and `RebalanceLog.recordRebalance`, as one atomic batch
   where the wallet supports it, or one transaction at a time. Transactions carry an
   [ERC-8021](docs/security/execution-sending.md#builder-code-erc-8021) attribution suffix.
6. **After.** The balances are read again and the drift before and after is shown.

Details: [Portfolio and drift](docs/product/portfolio.md),
[Executable plan and pre-trade checks](docs/architecture/execution.md),
[Sending an execution plan](docs/security/execution-sending.md) and
[Aggregator calldata](docs/security/aggregator-calldata.md).

## Network metrics

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/diagrams/network-metrics-dark.svg">
  <img alt="Network metrics: each RebalanceRecorded attestation is classified as tier A, tier B or unmatched from chain data, excluded accounts are removed, and headline figures count tier A only" src="docs/diagrams/network-metrics.svg">
</picture>

`RebalanceLog` records a claim, not a trade: anyone can call it without moving a token. So `/network` and
`GET /api/v1/network` count usage only from chain data that is costly to fake:

- **Tier A.** The same transaction moves at least 1.00 USD of the index's constituents to or from the account, at the
  reference prices of that block. Only tier A reaches a headline figure.
- **Tier B.** An earlier transaction of the same account, at most 900 seconds before, moved them. Shown, never in a
  headline figure.
- **Unmatched.** No flows, dust, or no usable price. Shown with the reason.

Team, test and operator accounts are listed with a label in `EQUITYOS_EXCLUDED_ACCOUNTS`, shown on the page and
removed from every figure; their activity is counted apart. The three seed indexes were created by the deployer,
which is excluded, so they appear as excluded activity. Every metric carries its definition, chain and block range.
See [Network metrics](docs/product/network-metrics.md).

## Deployments

| Contract        | Base mainnet (8453)                                                                                                          |
| --------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `IndexRegistry` | [`0x4BD4D49A9C88f75FB97674488E23A7Fa59F9506c`](https://basescan.org/address/0x4BD4D49A9C88f75FB97674488E23A7Fa59F9506c#code) |
| `RebalanceLog`  | [`0x593449aeF0Efc05528D3BC7bE9eb8d99e39AA41c`](https://basescan.org/address/0x593449aeF0Efc05528D3BC7bE9eb8d99e39AA41c#code) |

- Deployed from block 68,906,842 with CREATE2 through the deterministic deployment proxy, so the addresses follow
  from the bytecode alone. Neither contract has an owner or an initializer.
- Source verified on Basescan and on Sourcify with an exact match.
- Three seed indexes are published, and each passes C1 to C5: Large Technology Equal Weight, Large Technology Capped
  and Largest Minted Supply Equal Weight.
- Not deployed on Base Sepolia. The runbook, the post-deployment checks and the rehearsal on a local fork are in
  [Deployment](docs/development/deployment.md).

## What the app does today

| Page          | What it does                                                                                                                                                               |
| ------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `/indexes`    | Explorer of every published index, a comparison of two indexes and a diff between two versions of one                                                                      |
| Index page    | The five checks with the stored bytes, the composition at reference prices, the version history, an explanation of the rules checked against the spec, an embeddable badge |
| `/assets`     | The tokenized stocks listed on Base, with their onchain state, eligibility and reference price                                                                             |
| `/studio`     | Draft, validate and export an index, and publish it or a new version of it from your wallet                                                                                |
| `/portfolio`  | Compare any address with an index, preview a plan, and execute it from your wallet                                                                                         |
| `/network`    | Registry and usage metrics with their provenance                                                                                                                           |
| `/developers` | A quickstart, an API reference generated from the OpenAPI document and a spec reference generated from the JSON Schema                                                     |

**Not built yet:** automated or scheduled rebalancing, deprecating an index from the Studio, and publishing the
packages to a registry. Changes are recorded in [CHANGELOG.md](CHANGELOG.md).

## Build on EquityOS

### Public API

No key, JSON responses, and every integer amount as a decimal string whose scale is in the field name. The OpenAPI
3.1 document is served at [`/api/v1/openapi.json`](https://equityos.acachete.xyz/api/v1/openapi.json).

```sh
curl https://equityos.acachete.xyz/api/v1/indexes/large-technology-equal-e2582a87/composition
```

The endpoints cover assets, indexes with their versions and compositions, portfolio comparisons and plans, the
execution plan, network metrics and status. See the [API reference](docs/api/README.md).

### TypeScript SDK

`@equityos/sdk` decodes every response at run time, turns amounts into `bigint`, and can verify a version against the
registry without calling the API at all. It is built and tested in this repository and not published to a registry
yet ([install from the workspace](packages/sdk/README.md#install)).

```ts
import { createClient, INDEX_REGISTRY_ADDRESS, verifyIndexVersion } from "@equityos/sdk";

// Read through the API of a deployment.
const client = createClient({ baseUrl: "https://equityos.acachete.xyz" });
const { data } = await client.getIndexComposition("large-technology-equal-e2582a87");
data.constituents[0].targetWeightBps; //       number: 1667, one of six equal weights
data.constituents[0].referencePrice.priceE8; // bigint: USD per token scaled by 1e8, or null

// Or skip the website and check the registry yourself.
const result = await verifyIndexVersion({
  chainId: 8453,
  registry: INDEX_REGISTRY_ADDRESS,
  indexId: "0xe2582a87f23f44f0173a87ad47bede2548258bb211a3169d1a58fcdd08c44f17",
  version: 1,
  rpcUrl: "https://mainnet.base.org",
});
result.conformant; // true only if C1 to C5 all pass
```

See [TypeScript SDK](docs/api/sdk.md).

### From a contract

`IIndexRegistry` lets another contract read the composition of a version. Check the composition before using the
weights, and pin the creator or the exact `(indexId, version)` you accept:

```solidity
IIndexRegistry.VersionInfo memory info = registry.getVersion(indexId, version);
require(info.composition == IIndexRegistry.Composition.Static, "not static");
IIndexRegistry.Constituent[] memory constituents = registry.constituentsOf(indexId, version);
```

Two complete example consumers live in `contracts/test/examples`. See
[Consuming an index from a contract](docs/development/consuming-an-index.md).

## Verify it yourself

All you need is [Foundry](https://getfoundry.sh) and a public Base RPC endpoint. This repeats check C1 for version 1
of Large Technology Equal Weight without touching EquityOS:

```sh
REGISTRY=0x4BD4D49A9C88f75FB97674488E23A7Fa59F9506c
INDEX=0xe2582a87f23f44f0173a87ad47bede2548258bb211a3169d1a58fcdd08c44f17

# The exact rules, as stored onchain
cast call $REGISTRY "specOf(bytes32,uint32)(bytes)" $INDEX 1 --rpc-url https://mainnet.base.org | cast to-ascii

# Their hash: 0xdac26a2e1279413ff52d157651d3a00fa5dd60fd3893f06164300e7b9b0f48fc
cast call $REGISTRY "specOf(bytes32,uint32)(bytes)" $INDEX 1 --rpc-url https://mainnet.base.org | cast keccak

# The same version with all five checks, from the API
curl https://equityos.acachete.xyz/api/v1/indexes/$INDEX/versions/1
```

`indexCount()` and `indexIdAt(position)` list every index with `eth_call` alone, without scanning logs.

## Quality and security

Every pull request and every push to `main` runs three CI jobs ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)):

| Area        | Gate                                                                                                                                                                      |
| ----------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Contracts   | Foundry tests; line and branch coverage of `contracts/src` at least 95%; committed gas snapshots that fail on any drift                                                   |
| Contracts   | Slither and Aderyn compared with a reviewed baseline; no High or Medium finding unless shown to be a false positive ([Static analysis](docs/security/static-analysis.md)) |
| Contracts   | The deployment script run end to end against a local node                                                                                                                 |
| Core        | Statement and branch coverage of `packages/core` at least 95%; a mutation score of at least 80% with Stryker; published test vectors                                      |
| Web         | Format, lint, typecheck and unit tests; a Playwright suite with keyboard-only journeys, axe accessibility checks and visual baselines in both themes                      |
| Web         | Mobile Lighthouse budgets: performance at least 95, the other categories 100 ([Performance and SEO budgets](docs/development/performance.md))                             |
| Integration | Contracts, seed, registry reader and a publish from the Studio in a browser, against local Anvil nodes                                                                    |

The deployment was rehearsed on a local fork before it went to mainnet, and the deployment script refuses to
continue if an address or a runtime code hash differs from the expected one. Threat models and trust assumptions are
written down for the [registry](docs/security/index-registry.md),
[publishing from the Studio](docs/security/studio-publishing.md) and
[sending an execution plan](docs/security/execution-sending.md).

What remains trusted, stated plainly: the contracts are not audited; reference prices come from Chainlink feeds and
are not executable prices; quotes come from a third-party aggregator and are checked, not guaranteed; the
jurisdiction gate is a coarse network signal, not a compliance control.

## Repository layout

```text
apps/web                 Next.js app: pages, public API v1, registry reader, market data, execution planner
packages/core            @equityos/core: methodology spec, canonical form, hash, calculation, checks C1 to C5
packages/sdk             @equityos/sdk: typed API client and verifyIndexVersion
packages/contracts-abi   @equityos/contracts-abi: ABIs and the deployment map
contracts                Foundry project: IndexRegistry, RebalanceLog, tests, deployment script
docs                     Architecture, API, security, product and development documentation
docs/diagrams            The diagrams of this README, light and dark
scripts, tools           Coverage, static analysis, smoke test and mutation testing tooling
```

## Developing

| Tool                             | Version                    | Used for                              |
| -------------------------------- | -------------------------- | ------------------------------------- |
| [Bun](https://bun.sh)            | 1.3.14                     | Package manager, script runner, tests |
| [Node.js](https://nodejs.org)    | 22 or newer (see `.nvmrc`) | Runtime for the Next.js CLI           |
| [Foundry](https://getfoundry.sh) | 1.5.1                      | Solidity build, test and format       |

```sh
git clone --recurse-submodules https://github.com/salazarsebas/equityos.git
cd equityos
bun install
bun run dev        # http://localhost:3000
```

If the repository was cloned without `--recurse-submodules`, run `git submodule update --init --recursive`. To work
against a local chain with the contracts deployed and seeded, see [Local chain](docs/development/local-chain.md).

| Command                    | What it does                                         |
| -------------------------- | ---------------------------------------------------- |
| `bun run format:check`     | Verify formatting (`bun run format` writes it)       |
| `bun run lint`             | Lint with Biome                                      |
| `bun run typecheck`        | Type-check every workspace                           |
| `bun run test`             | Run the unit tests of every workspace                |
| `bun run build`            | Build the packages and the web app                   |
| `bun run test:e2e`         | Run the Playwright suite against the build           |
| `bun run test:integration` | Contracts, seed and a browser publish on local nodes |
| `bun run contracts:build`  | Compile the Solidity project                         |
| `bun run contracts:test`   | Run the Foundry tests                                |
| `bun run smoke:deployment` | Check a running deployment end to end                |

More in [Getting started](docs/development/getting-started.md) and [Browser tests](docs/development/testing.md).

## Documentation

| Section      | Pages                                                                                                                                                                                                                                                                                                                                                           |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Architecture | [Methodology spec](docs/architecture/methodology-spec.md), [Calculation](docs/architecture/calculation.md), [Index registry](docs/architecture/index-registry.md), [Registry reader](docs/architecture/registry-reader.md), [Market data](docs/architecture/market-data.md), [Execution](docs/architecture/execution.md), [Wallet](docs/architecture/wallet.md) |
| API          | [Overview](docs/api/README.md), [Assets](docs/api/assets.md), [Indexes](docs/api/indexes.md), [Portfolio](docs/api/portfolio.md), [Execution plan](docs/api/execution.md), [Network](docs/api/network.md), [TypeScript SDK](docs/api/sdk.md)                                                                                                                    |
| Security     | [Index registry](docs/security/index-registry.md), [Studio publishing](docs/security/studio-publishing.md), [Aggregator calldata](docs/security/aggregator-calldata.md), [Sending an execution plan](docs/security/execution-sending.md), [Static analysis](docs/security/static-analysis.md)                                                                   |
| Product      | [Index profile](docs/product/index-profile.md), [Index Studio](docs/product/index-studio.md), [Portfolio and drift](docs/product/portfolio.md), [Network metrics](docs/product/network-metrics.md), [Design system](docs/product/design-system.md)                                                                                                              |
| Development  | [Getting started](docs/development/getting-started.md), [Local chain](docs/development/local-chain.md), [Deployment](docs/development/deployment.md), [Consuming an index](docs/development/consuming-an-index.md), [Performance](docs/development/performance.md), [Browser tests](docs/development/testing.md)                                                |

[AGENTS.md](AGENTS.md) holds the working rules for contributors, [CONTRIBUTING.md](CONTRIBUTING.md) explains how to
propose a change, and [docs/README.md](docs/README.md) is the full documentation index.

## License

[MIT](LICENSE)
