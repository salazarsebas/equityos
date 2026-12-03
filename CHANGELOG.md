# Changelog

All notable changes to this project are documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/), and this project adheres to
[Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [Unreleased]

### Added

- Bun workspaces monorepo with a shared strict TypeScript configuration and Biome formatting and linting.
- `@equityos/core` package with fixed-point helpers on `bigint`: `BPS`, `mulDivDown` and `mulDivUp`.
- `@equityos/sdk` package skeleton exporting `SDK_VERSION`.
- Next.js web app with a static home page.
- Foundry project with a pinned compiler, EVM version and formatter configuration.
- CI workflow with `web` and `contracts` jobs.
- Contributor documentation: `README.md`, `AGENTS.md`, `CONTRIBUTING.md` and the `docs` index.
- Design tokens for color, type, spacing and radius as CSS custom properties mapped to Tailwind CSS, with light
  and dark themes, a persisted theme toggle and an automated WCAG AA contrast test.
- Self-hosted IBM Plex Sans and IBM Plex Mono through `next/font`.
- Component library in `apps/web/src/components/ui`: button, link, field, input, select, checkbox, tabs, tag,
  callout, data table, stat, source line, skeleton, empty state, error state and dialog.
- Number and time formatting utilities on `bigint` in `apps/web/src/lib/format.ts`.
- Application shell with header, typed primary navigation, footer, skip link and a 12-column layout grid.
- Component reference page at `/dev/components`, excluded from search indexing.
- `robots.txt`, `sitemap.xml` and an SVG icon for the web app.
- Playwright smoke test, run by the `web` CI job.
- Design system documentation in `docs/product/design-system.md`.
- Methodology spec `equityos.index/1` in `@equityos/core`: strict validator, published JSON Schema, RFC 8785
  canonicalization, keccak256 spec hash, equal and fixed weight calculation, verification checks and test vectors.
- Market data layer: tokenized stock list client, onchain token and reference feed reads, eligibility rules,
  staleness classification with a US market calendar, and position value math on `bigint`.
- `IndexRegistry` and `RebalanceLog` contracts with unit, fuzz and invariant tests, gas snapshots and a
  deterministic deployment script. Not audited and not deployed.
- Public API v1: `GET /api/v1/assets`, `GET /api/v1/assets/{address}`, `GET /api/v1/status` and an OpenAPI 3.1
  document at `/api/v1/openapi.json`.
- Assets page listing the tokenized stock universe with reference prices and their staleness.
- Architecture, API and security documentation for the above.
- Public API v1.1.0: `GET /api/v1/indexes`, `GET /api/v1/indexes/{identifier}`,
  `GET /api/v1/indexes/{identifier}/versions/{version}` and `GET /api/v1/indexes/{identifier}/composition`. On a
  chain without the registry they answer 409 `registry_not_deployed`. `GET /api/v1/status` reports the registry.
- Index explorer at `/indexes`, and index profile pages at `/indexes/{identifier}` and
  `/indexes/{identifier}/versions/{n}` with composition, a verification panel with reproducible commands, a
  plain-language methodology and a version history with the changes between versions.
- Registry replay (`REGISTRY_REPLAY_DIR`) and a recorder, so that tests serve a recorded local registry.
- The local seed publishes an index that fails verification and a deprecated index next to the three examples.
- Documentation of the indexes API and of the index profile and its verification checks.
- Public API v1.2.0: `GET /api/v1/portfolio` compares any address on Base mainnet with a published index version
  (balances, values, current and target weights, drift, holdings outside the index, findings), and
  `GET /api/v1/portfolio/plan` returns the reference-price rebalance plan of `@equityos/core`. Nothing is stored.
- Balance read of the market data layer (`balanceOf` by multicall), a recorded Base mainnet fixture, a recorder,
  and constructed balances served by the market data replay for tests.
- Index Studio at `/studio`: an editor that builds a valid `equityos.index/1` spec with a live preview of the
  composition, the canonical JSON and the spec hash, a draft kept in the browser, an export of the canonical
  bytes, and a reviewed, simulated and verified `createIndex` publication where the registry is deployed.
- Reusable transaction state machine and contract error decoding in `apps/web/src/lib/tx`.
- Browser test of the publish flow against a local Anvil node, run by the `integration` CI job.
- Portfolio page at `/portfolio`: any address compared with a published index version, with a drift table, the
  holdings outside the index and a reference-price plan preview in rebalance or buy-only mode. Linked from the
  index profile and the primary navigation.
- Landing page at `/`: what an index is and is not, an example spec with its hash and weights computed by
  `@equityos/core`, the commands that verify a published version, the asset universe and registry state with
  their sources and times, the portfolio comparison, the keyless API and the current limitations. Rendered on
  request. Open Graph image at `/opengraph-image`.
- `@equityos/sdk`: a typed client of every endpoint of the public API v1 with runtime decoding, amounts as
  `bigint` and typed errors including `registry_not_deployed`; `verifyIndexVersion`, which reads a version from
  the registry contract and runs checks C1 to C5 without calling the API; and the methodology functions of
  `@equityos/core` from the same entry. A test keeps its types equal to the OpenAPI document.
- Recorded example responses of the API in `apps/web/src/server/api/examples.json`, regenerated with
  `record:api-examples` and checked against the handlers.
- Developer pages: `/developers` with the conventions, three keyless requests, the SDK and verification from the
  contract; `/developers/api`, the API reference generated from the OpenAPI document; and `/developers/spec`, the
  methodology spec reference generated from its JSON Schema with an example hashed at build time. Linked from the
  primary navigation and listed in the sitemap.
- `CodeBlock` component: monospace text with a title bar and a copy button.
- Public API v1.3.0: `POST /api/v1/portfolio/execution-plan` quotes the reference-price plan for execution on
  Base mainnet through the KyberSwap aggregator, verifies the calldata against an allowlisted router, runs
  pre-trade checks at one block (jurisdiction, reference freshness, price deviation, pause, B20 policies,
  pending multiplier, balances at minimum amounts out, exact approvals), simulates the calls and returns either
  the blocking checks or the ordered calls with `planHash`. Nothing is signed or sent. Rate limited per address
  and per instance, with a 20 second deadline. The calldata verification is a browser-safe module.
- `@equityos/sdk`: `executionPlan` for the new endpoint.
- Network metrics at `/network` and `GET /api/v1/network`, computed from chain events only: published indexes,
  versions, creators and deprecations, rebalance attestations by tier (A: matching constituent flows in the same
  transaction, B: linked within 900 seconds, unmatched), distinct accounts, accounts within tolerance and the
  reference value moved, each with its definition and block range. Excluded accounts are set with
  `EQUITYOS_EXCLUDED_ACCOUNTS` and shown apart. Public API v1.4.0, and `getNetworkMetrics` in `@equityos/sdk`.
  Linked from the current state on the landing page.
- The local seed records example usage with mock tokens and feeds, and the registry replay carries the
  requests of the network metrics.
- Public API v1.5.0: every successful response carries `meta.mode`, `live` or `replay`, which is `replay` as soon
  as one source of the response is a replayed recording. The SDK decodes it.
- `transferWarnings` on `GET /api/v1/portfolio` and `GET /api/v1/portfolio/plan`: a typed `transfers_paused`
  warning for each constituent whose issuer paused transfers, and a line in the plan statement of the page.
- Execution from the user's wallet on the portfolio page: "Prepare to execute" requests an executable plan,
  the browser verifies every call against the plan's legs and the connected account and recomputes `planHash`,
  and a review built on a frozen snapshot shows each call, the totals, the checks, a checkbox per warning, the
  expiry and three fixed statements. One pure send decision returns the exact wallet request or a typed refusal,
  with the expiry measured by the latest block. Atomic wallets sign one EIP-5792 batch with `atomicRequired`;
  others sign one transaction at a time, each after the previous one confirmed, stopping at the first failure
  with an exact report of what confirmed, failed and was not sent. Receipts are checked against the account and
  the plan's transfer bounds; balances are read again and drift recomputed. Executions are recorded in the
  browser's local storage only.
- `RebalanceLog` attestation where the log is deployed: the last call of an atomic batch, or an optional
  transaction after every swap confirmed one at a time. Not on Base, where the contracts are not deployed.
- The browser bounds every swap of a plan with its own reads before it can be signed: `decimals()` of every token
  and the pinned Chainlink feed of every leg, at the latest block, with the server's validity and staleness
  rules; a minimum out more than 200 bps worse than that reference, a closed or stale feed, other decimals, or a
  plan for another index or version than the comparison is refused. The feed map is shared with the server.
- ERC-8021 Builder Code attribution with `NEXT_PUBLIC_BUILDER_CODE`: the suffix on each transaction sent one at a
  time and the optional `dataSuffix` capability of a batch; nothing when no code is configured.
- Browser tests of execution on a local Anvil node, with a mock router, executor and tokens installed at the
  pinned addresses, and of the review states with mocked plans.
- Index Studio publishes a new version of an existing index: `/studio?index=<identifier>` opens the latest
  version, verified in the browser, prefilled in the editor, with its changes in the words of the version
  history. `publishVersion` is sent only by the creator, with `expectedVersion` read again at the click, and
  success is shown only after the `VersionPublished` event and the version read back are verified. A deprecated
  index, a version that fails verification and an unchanged spec are refused with the reason, and a version
  published first elsewhere offers to load the latest version and keep the draft.
- The index profile offers "Publish a new version" to its creator, and the Studio lists the indexes of the
  connected account.
- Deployment runbook in `docs/development/deployment.md`: preconditions, the Base Sepolia then Base mainnet
  deployment with a Foundry keystore, source verification on Basescan or Sourcify, post-deployment checks,
  recording the deployment map, the seed, the Vercel project settings, a production environment variable
  checklist and the release order.
- `contracts/script/check-deployment.sh`: read-only post-deployment checks of code hashes, constants, the log's
  registry and the deployment block, also run against the local Anvil deployment in CI.
- `seed:public`: publishes three seed indexes on Base Sepolia or Base mainnet, chosen from live market data by
  stated rules. A dry run by default; sending needs the key in `SEED_PRIVATE_KEY` and the digest of the reviewed
  plan, and `SEED_MAINNET=true` on Base mainnet.
- A production server checks its configuration at startup and refuses to serve when a required variable is
  missing, a replay variable is set, the chain is the local one, or `EQUITYOS_REQUIRE_REGISTRY=true` names a chain
  the deployment map records no registry on.
- Security headers on every response: a Content-Security-Policy that allows the configured RPC origins and the
  wallet connectors only, `Strict-Transport-Security`, `X-Content-Type-Options`, `Referrer-Policy`,
  `Permissions-Policy` and `frame-ancestors 'none'`.
- `smoke:deployment`: read-only smoke checks of a deployment (live data, registry deployed, prices with feeds and
  times, key pages, security headers) with a short report.
- `INDEX_REGISTRY_CODE_HASH` and `REBALANCE_LOG_CODE_HASH` in `@equityos/contracts-abi`, checked against the
  deployment script.

- Automated accessibility check with axe-core over every route in both themes, which fails on any serious or
  critical violation.
- A not-found page for any unknown path, inside the application shell, and an error state for the portfolio page
  when its data sources do not answer.
- Contract gates in the `contracts` CI job: line and branch coverage of at least 95% per file under `src/`,
  Slither and Aderyn compared with a reviewed baseline in `contracts/static-analysis/baseline.json`, and an
  invariant that index ids never collide (I14). The log's storage writes are now checked inside the invariant
  campaign too (I13).
- Core gates in the `web` CI job: statement and branch coverage of `packages/core/src` of at least 95%, measured
  with Istanbul (`bun run test:coverage:core`), and a Stryker mutation score of at least 80%
  (`bun run test:mutation`, set up in `tools/mutation`).
- Property tests for canonicalization and the spec hash over random specs, plan properties for the tie between
  the two candidates and for holdings too small to have a value, and 22 rebalance plan vectors (60 in all), each
  recomputed by the independent implementation.
- Example contract `IndexSliceSender` in `contracts/test/examples`: it reads a pinned version from the registry and
  sends the same share of every constituent the caller holds to a recipient, without custody. Tests and a guide,
  `docs/development/consuming-an-index.md`.
- Performance and SEO budgets checked in CI: mobile Lighthouse on the landing page, the explorer and an index
  page (performance at least 95, other categories 100, LCP, CLS and TBT ceilings), a first-load JavaScript budget
  per route, and a metadata, structured data, sitemap and font check on every public page.
  `docs/development/performance.md` describes them.
- schema.org structured data: `WebSite` on the landing page and `Dataset` on index pages.
- The sitemap lists every published index at its canonical URL with the time of its latest version.
- Browser journeys that move only by links and controls (verify, drift and plan, publish, new version, execute with
  a mocked wallet, a blocked plan, the jurisdiction gate), keyboard-only runs of publish and execute with a check of
  the focus indicator at every stop, and screenshot baselines of six pages at 375, 768 and 1440 px in both themes,
  rendered on Linux with `bun run test:visual:update`. `docs/development/testing.md` describes them.
- Version diff at `/indexes/{identifier}/diff?from=&to=`: any two versions of an index compared from their verified
  specs, with every constituent added, removed or reweighted and every other methodology field that differs. The
  version history links each version to the comparison with the one before it.
- Index comparison at `/indexes/compare?a=&b=`: the latest versions of two verified indexes side by side, with the
  shared and distinct constituents, the difference of each target weight and their overlap.
- Embeddable verification badge at `/indexes/{identifier}/badge.svg`: an SVG that states the index id, its latest
  version and whether it passes every check, read from the registry on each load. An index that cannot be read, or
  is not found, gets a badge that says so and claims nothing. The index page shows the badge with copyable Markdown
  and HTML.
- An explanation on each index page: the composition, rules and changes from the previous version in plain
  sentences, labelled as generated analysis, each with the fields it states and the time of its data. Fixed
  templates write it by default. With `EXPLANATION_ANTHROPIC_API_KEY` set on the server, a model writes it instead,
  and its answer is shown only when every number and asset in it matches a field it cites.

### Changed

- The `ci` Foundry profile runs every fuzz test 10,000 times instead of 5,000.
- Public API v1.6.0: `GET /api/v1/status` answers `executionAvailable: true` for every request the jurisdiction
  gate lets through.
  The `not_released` reason is no longer returned, and the SDK and the OpenAPI document no longer list it.

- The home page uses the application shell and the design tokens.
- The home page states that indexes can be browsed and verified, and what a network without the registry shows.
- IBM Plex Sans and IBM Plex Mono load from pinned Fontsource packages with `next/font/local`, so the build
  makes no network request.

- Drift bars beyond the threshold use the warning tone instead of the accent, which is kept for interaction.
- The weighting of an equal weight index reads "Equal weights", parallel to "Fixed weights". The drift table
  names its columns "Target weight" and "Current weight", and the network page puts units in parentheses like
  every other table.
- The default page title uses the product line "Open, verifiable index infrastructure for tokenized stocks on
  Base", and the Studio page title matches its heading, "Index Studio".

### Fixed

- The browser refuses an execution plan that expires later than a plan's lifetime after its own reads of the chain,
  or that was built with another slippage tolerance or deviation band than the page asks for. The page now states
  both parameters in its request. Before, a server could have stretched how long a checked plan stayed signable.
- Index pages no longer shift on load (cumulative layout shift 0.215, now 0): the mono font is preloaded, and
  the copy button holds its place before the page is interactive.
- The index explorer sends its table in the first response instead of a placeholder: the swap moved the footer on
  slow servers, and the list now also reads without JavaScript.
- The independent implementation of the plan in the tests reports a `price_delayed` or `market_closed` warning
  for a held token to exit, as `@equityos/core` does. `docs/architecture/calculation.md` states it.
- Narrow screens: the top bar keeps one row at 320 px, tables fade the scrolling edge, long text in callouts wraps,
  and primary controls and links in tables reach 44 px on touch devices. A browser test checks every route.
- The execution review states every pre-trade check and warning in plain language, with its codes kept in mono
  for developers. The text is a typed map over the server's checks and reasons, and a test fails when the server
  reports a reason without text.
- The calls of the execution review fit a 1440 px screen: contracts are named and their addresses shortened with a
  copy control, and each call expands to its full addresses, exact amounts in base units and full calldata.
- A transaction that is mined and reverts is reported as reverted, in the Studio as in execution, instead of as
  not found: its receipt is read with viem, which returns a reverted receipt, rather than wagmi, which throws.

- A deployment can no longer serve a replayed recording: `MARKET_REPLAY_DIR` and `REGISTRY_REPLAY_DIR` are
  refused on Vercel (`VERCEL_ENV` set) and in a production build without the test-only flag
  `EQUITYOS_REPLAY_FOR_TESTS=1`, with a typed configuration error at startup and on every request. A replayed
  reference price is never `live` or `delayed`: it is reported as `last_close`.
- Balances are never served stale: a cache with a stale window of zero no longer serves a value that is exactly
  at its TTL when its reload fails, and the portfolio endpoints refuse a balance read served stale with `503`. Any
  response built from an input served stale is `no-store`, on every caching route.
- A constituent missing from the balance read (the asset list changed between the snapshot and the balance read)
  answers `502 upstream_malformed` instead of being valued at zero, so a plan can no longer propose buying a
  position whose balance is unknown.
- The home page no longer says "None yet" for the newest index of a registry that holds indexes when the read of
  the newest one fails: it says that the registry cannot be read right now.
- `@equityos/core`: when the capped candidate of a rebalance is chosen, its sells are scaled again to what its
  own buys spend, so a plan no longer sells a constituent only to leave the proceeds uninvested. A deposit that
  adds less than one quote base unit no longer counts as a deposit in the tie between the two candidates.
- The deposit field of the portfolio plan accepts at most 6 decimals, the precision of USDC, and says so,
  instead of 8 decimals that could not be deposited.
- A test fails from October 1 of any year unless the market calendar covers the whole of the next year, so the
  end of the holiday table on 2027-12-31 cannot pass unnoticed.
- The separator of a source line no longer starts or ends a wrapped line.
- The network page no longer names "the configured chain" as if it were a chain name when the chain cannot be
  read.
- A stat label that wraps no longer overlaps its value, and values in a row stay level.
- Accessibility: the account button and token address links have names that contain their visible text, code
  blocks that scroll can be scrolled with the keyboard, the version table and the API schemas no longer repeat
  the name of another landmark, and the Studio composition preview has no empty column header.
