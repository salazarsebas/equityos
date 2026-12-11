# Index profile and verification

What the index pages of the web app show, and what each verification check means for someone reading them. The
pages are `/indexes` (the explorer), `/indexes/{identifier}` (the latest version of one index),
`/indexes/{identifier}/versions/{n}` (one version), `/indexes/{identifier}/diff` (two versions compared) and
`/indexes/compare` (two indexes compared). The data behind them is described in the
[Indexes API](../api/indexes.md).

## What an index is

An index is a published methodology: a fixed list of tokens, a target weight for each and a rebalance rule. It
is not a fund. It holds no assets, and it does nothing by itself. A published version never changes. A change is
a new version with its own hash, and earlier versions stay readable.

## The explorer

A table of the indexes in the registry, newest first, with a link to sort oldest first. The order is in the URL
(`?sort=oldest`) and rendered by the server.

The page distinguishes these states:

| State                                       | What the page shows                                                        |
| ------------------------------------------- | -------------------------------------------------------------------------- |
| The registry is not deployed on the network | A statement of that, with the address the registry will have. Not an error |
| The registry is deployed and holds no index | "No index has been published yet"                                          |
| The registry cannot be read                 | An error with a retry. Never an empty table                                |
| An index fails verification                 | Its row, with "Fails C5" and without name, weighting or weights            |
| Recorded or local data                      | A notice above the table saying so                                         |

The registry is deployed on Base mainnet, where the seed indexes are published. It is not deployed on Base Sepolia,
so there the first state is what a visitor sees. A [local chain](../development/local-chain.md) holds the example
indexes of the local seed.

## The profile

One version of one index, in a fixed order:

1. **Header.** Name, version, whether it is the latest, deprecation, description, creator, publication time and
   spec hash. A verified version links to "Compare a wallet with this index", the
   [portfolio page](portfolio.md) with the index, and the version when it is not the latest, filled in. When
   the connected wallet is the creator and the index is not deprecated, it also links to "Publish a new
   version", the [Studio](index-studio.md#a-new-version-of-an-existing-index) with the index loaded. The link
   is added in the browser, so the page itself is the same for every visitor. A verified version also links to
   "Compare with another index".
2. **Key facts.** Number of constituents, largest weight, rebalance rule, date of the last publication.
3. **Composition.** Every constituent with its target weight, its reference price and its status now.
4. **Explanation.** The composition, rules and changes in plain sentences, described [below](#the-explanation).
5. **Verification.** The panel described below.
6. **Embeddable badge.** The [verification badge](#verification-badge) with Markdown and HTML to copy.
7. **Methodology.** The rules of the spec in plain language.
8. **Version history.** Every recent version with what it changed.
9. **Performance.** A statement that none is shown.

The name, the description, the composition and the methodology come from the spec, and are shown only when the
version passes every check. For a version that fails one, the page shows the failed check first and nothing
computed from the spec: the title is "Unverified index" followed by the first digits of the index id.

A request by index id, or in another letter case, is redirected to the canonical URL. An identifier whose slug
is not the one of the index is a 404, never a redirect, so a link cannot show one name and open another index.

### Target weights, reference prices and status now

- A **target weight** is a published rule. It is the same on every visit.
- A **reference price** is the latest value of the oracle feed of the token. It is an indication of value and
  not an executable price: no trade is guaranteed at it. Its status says how recent it is, as on the assets
  page.
- **Status now** says whether the token is still index-eligible, whether its issuer paused transfers and
  whether it has a usable price. A token can stop being eligible after a version is published. The row then
  says so. It is never removed.

Nothing on the page is advice.

## The verification panel

The panel answers one question: is the methodology shown on this page the one that was published? It does so in
a way a reader can repeat without trusting the page.

### Stored onchain

The facts the registry holds for the version: the spec hash, the index id, the registry address, the chain, the
block and time of publication and the size of the spec. None of them can change after publication.

### The five checks

They are computed by `verifyVersion` in `@equityos/core` from the stored bytes, the stored hash, the stored
constituents and the chain id, and from nothing else. Their result is the same forever. They are specified in
the [methodology spec](../architecture/methodology-spec.md#verifying-a-published-version).

| Check | On the page          | If it passes                                                            | If it fails                                                                       |
| ----- | -------------------- | ----------------------------------------------------------------------- | --------------------------------------------------------------------------------- |
| C1    | Hash matches         | The document shown is the one whose hash the registry recorded          | The bytes and the hash do not belong together                                     |
| C2    | Well-formed document | The bytes are text, and one JSON document with no repeated property     | The bytes are not a document. Nothing can be read from them                       |
| C3    | Canonical form       | The document has its one canonical spelling, so it has exactly one hash | The same rules could be published again under another hash                        |
| C4    | Valid methodology    | The document follows the schema and every rule, and names this chain    | The document is not a methodology this version of EquityOS can read               |
| C5    | Composition matches  | The tokens and weights the registry stores are the ones the rules imply | A contract reading the registry would see other weights than a reader of the spec |

Each row shows its result and the reason the verifier gave, for example the hash it computed. A check is "Not
evaluated" when an earlier one failed: C3 needs C2, C4 needs C3 and C5 needs C4. "Not evaluated" is never a
pass.

A version is conformant only when all five pass. The registry accepts any bytes, so a version that fails is a
normal thing to find, not a malfunction. It says nothing about intent.

What the checks do not say:

- They do not say the index is good, suitable or likely to gain value. They say the published document is well
  formed and consistent with what the chain stores.
- They do not say the tokens exist, trade or can be held by a given wallet.

### Status of the assets now

Below the checks, and deliberately apart from them: whether every constituent is index-eligible, transferable
and priced at the latest block read. This can change at any block, so it is not part of conformance and never
changes the result above.

### Verify it yourself

The disclosure shows the exact spec the registry stores, as one line of text, the spec hash, and three commands
built from the real address, index id and version. `cast` is the command line client of Foundry.

For version 2 of the seeded index `diversified-equity-d622e2a5` on a local chain:

```sh
cast call 0x4bd4d49a9c88f75fb97674488e23a7fa59f9506c "specOf(bytes32,uint32)(bytes)" 0xd622e2a5c14a9c3da33be82cea76e20adeaf4a26ca46413ee21307d2c850d610 2 --rpc-url http://127.0.0.1:8545
```

This prints the stored spec as hexadecimal, 969 bytes starting with `0x7b2263616c63223a`. They are the bytes of
the text shown on the page.

```sh
cast call 0x4bd4d49a9c88f75fb97674488e23a7fa59f9506c "specOf(bytes32,uint32)(bytes)" 0xd622e2a5c14a9c3da33be82cea76e20adeaf4a26ca46413ee21307d2c850d610 2 --rpc-url http://127.0.0.1:8545 | cast keccak
```

This prints `0x90d5104e4313a341690a14046df6da168cd3c1924f5ceca79cdc8b3b51fe74f6`, the spec hash on the page.
That is check C1, done by the reader.

```sh
curl -s http://localhost:3000/api/v1/indexes/0xd622e2a5c14a9c3da33be82cea76e20adeaf4a26ca46413ee21307d2c850d610/versions/2
```

This returns the same hash, bytes, text, constituents and checks as JSON.

The first two commands talk to the chain only. The RPC endpoint in them is the public one of the chain, never
the endpoint the server is configured with. The origin in the third is `NEXT_PUBLIC_SITE_URL` of the deployment.

## The methodology section

Every line is generated from one field of the spec by a fixed template in
`apps/web/src/lib/indexes/methodology.ts`. No text is written by a language model, and the same spec always
produces the same text. The rules are, in order: universe, weighting, weight bounds, rebalance trigger, minimum
interval and pricing source, followed by four fixed sentences on what an index does not do.

## The explanation

A few sentences, labelled "Generated analysis", that say what the version holds: the number of constituents and
the weighting, the largest target weights, the combined weight of the others, the weight bounds, the rebalance rule
and, when the version before is verified, how many constituents were added and removed, weights changed and other
rules changed. Under each sentence the page lists the fields it states, and under the section the data it was built
from: the published spec of the version (and of the version before), and the time the asset list that gives the
token symbols was read. It uses no market data other than those symbols and states no price.

`apps/web/src/lib/indexes/explain.ts` builds it:

- `explanationFields` is the catalog of every field a sentence may cite, each with the exact text it is written as.
- `templateExplanation` writes the sentences with fixed templates. It needs no service, and the same spec always
  gives the same text.
- `checkSentence` accepts a sentence only when it cites at least one field of the catalog, every number, address
  and ticker-like word in it appears in the value of a field it cites, it uses none of a list of words about prices,
  trades, returns or advice, and it is at most 320 characters.

When the server has `EXPLANATION_ANTHROPIC_API_KEY`, `apps/web/src/server/explain.ts` asks `claude-opus-5-5` for the
same explanation in its own words, from the catalog, as JSON. The answer is shown only when every sentence passes
`checkSentence`; an answer that fails, a refusal, a timeout or an error shows the template text instead. The
outcome is kept in memory per version, which never changes. The page says which of the two it shows. Without the
key, the template text is shown and no request is made; the browser tests run that way.

## Version history

Each row compares a version with the one before it. The comparison is computed from the two specs by
`diffSpecs` in `apps/web/src/lib/indexes/diff.ts`: constituents added and removed, weights changed, and each
rule that changed. A version is not compared when it, or the one before it, fails verification. The table lists
the 50 most recent versions.

Each compared row links to the version diff with the one before it, and the section links to the diff of any
two versions.

## Version diff

`/indexes/{identifier}/diff?from={n}&to={m}` compares two versions of one index. Without parameters it compares
the latest version with the one before it. The page shows:

- a summary in the same phrases as the version history;
- every token of either version, marked added, removed, reweighted or unchanged, with both target weights and
  their difference in percentage points, computed by `weightChanges`;
- every other field of the spec whose value differs, with both values, computed by `fieldChanges`: chain, name,
  slug, description, weighting, weight bounds, the price feed of each token, drift threshold, minimum interval
  and parent.

Two versions are compared only when both pass every check. Otherwise the page names the version that fails and
shows nothing parsed from it. A pair of identical version numbers says there is nothing to compare. Both
functions are in `apps/web/src/lib/indexes/diff.ts`.

## Index comparison

`/indexes/compare?a={identifier}&b={identifier}` puts the latest versions of two indexes side by side. The
choices are the indexes whose latest version passes verification, among the 50 created most recently; any
identifier can be given in the URL. The page shows the number of shared constituents, the number held by only
one index, and the overlap: the sum, over the shared constituents, of the smaller of the two target weights,
100% for identical weights and 0% for two indexes with no token in common. The table lists every token with its
weight in each index and the difference, second minus first, in percentage points. `compareCompositions` in
`apps/web/src/lib/indexes/compare.ts` computes it. When the latest version of either index fails verification,
nothing is compared.

## Verification badge

`/indexes/{identifier}/badge.svg` is an SVG image for a README or a website. It is read from the registry each
time it loads and describes the latest version of the index:

| State                                 | Badge text                                      |
| ------------------------------------- | ----------------------------------------------- |
| The latest version passes every check | `verified on <chain> · v<version> · <index id>` |
| The latest version fails a check      | `fails check <check> · v<version> · <index id>` |
| The identifier names no index         | `not found`                                     |
| The registry is not deployed          | `registry not deployed`                         |
| The registry read fails               | `cannot be read now`                            |

Only the first state claims verification, and it is the only one cached, for 10 seconds, the cache of the
registry heads. Every state is answered with an image and status 200, so an embed never shows a broken image,
and the state is repeated in the `X-EquityOS-Badge-State` header. The full statement, with the whole index id, is
the title and accessible name of the image. The index page shows the badge with the Markdown and HTML that embed
it linked to the page.

## Performance

No performance is shown. An index level is not calculated yet, so there is no history, and none is estimated or
back-calculated to fill the section. The page says so in one paragraph instead of leaving the section out, so
that the absence of a chart is not read as a loading failure or an omission.

## Recorded data in tests

The browser tests run the pages against a recording, so that they need no chain:

- `REGISTRY_REPLAY_DIR` names a directory with `registry.json`, the read calls of the registry of a local chain
  at one block, written by `bun run --filter @equityos/web record:registry <directory>` from a running Anvil
  node. The reader serves it through the same code as a live chain.
- `apps/web/test/fixtures/registry` is the local chain after the deployment script and the seed, and
  `apps/web/test/fixtures/registry-empty` is the chain after the deployment script alone.
- While a recording is served, every index page shows a warning that says so, the API reports `meta.mode` and
  `meta.registry.mode` as `"replay"`, and `GET /api/v1/status` reports `registry.mode: "replay"`.

A deployment refuses the variable: see [Registry reader](../architecture/registry-reader.md#replay-of-a-recording).
