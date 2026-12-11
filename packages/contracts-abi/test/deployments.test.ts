import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import {
  BASE_MAINNET_CHAIN_ID,
  BASE_SEPOLIA_CHAIN_ID,
  DEPLOYMENTS,
  INDEX_REGISTRY_ADDRESS,
  INDEX_REGISTRY_CODE_HASH,
  isSupportedChainId,
  LOCAL_CHAIN_ID,
  REBALANCE_LOG_ADDRESS,
  REBALANCE_LOG_CODE_HASH,
} from "../src/index.ts";

const deployScript = readFileSync(new URL("../../../contracts/script/Deploy.s.sol", import.meta.url), "utf8");

/** The literal assigned to a `constant` of the deployment script. */
function scriptConstant(name: string): string {
  const match = new RegExp(`constant ${name} =\\s*([0-9a-fA-Fx_]+);`).exec(deployScript);
  if (match?.[1] === undefined) throw new Error(`Deploy.s.sol has no constant ${name}`);
  return match[1];
}

test("the addresses are the ones the deployment script expects", () => {
  expect<string>(INDEX_REGISTRY_ADDRESS).toBe(scriptConstant("EXPECTED_REGISTRY"));
  expect<string>(REBALANCE_LOG_ADDRESS).toBe(scriptConstant("EXPECTED_REBALANCE_LOG"));
});

test("the runtime code hashes are the ones the deployment script checks", () => {
  expect<string>(INDEX_REGISTRY_CODE_HASH).toBe(scriptConstant("EXPECTED_REGISTRY_CODE_HASH"));
  expect<string>(REBALANCE_LOG_CODE_HASH).toBe(scriptConstant("EXPECTED_REBALANCE_LOG_CODE_HASH"));
});

test("the chain ids are the ones the deployment script accepts", () => {
  const chainId = (name: string) => Number(scriptConstant(name).replaceAll("_", ""));
  expect(BASE_MAINNET_CHAIN_ID).toBe(chainId("BASE_MAINNET_CHAIN_ID"));
  expect(BASE_SEPOLIA_CHAIN_ID).toBe(chainId("BASE_SEPOLIA_CHAIN_ID"));
  expect(LOCAL_CHAIN_ID).toBe(chainId("LOCAL_CHAIN_ID"));
  expect(Object.keys(DEPLOYMENTS).map(Number).sort()).toEqual(
    [BASE_MAINNET_CHAIN_ID, BASE_SEPOLIA_CHAIN_ID, LOCAL_CHAIN_ID].sort(),
  );
});

test("every chain uses the deterministic addresses", () => {
  for (const deployment of Object.values(DEPLOYMENTS)) {
    expect(deployment.registry).toBe(INDEX_REGISTRY_ADDRESS);
    expect(deployment.rebalanceLog).toBe(REBALANCE_LOG_ADDRESS);
  }
});

test("a live network is either not deployed or deployed at a positive block", () => {
  // Recording a deployment changes null to the block of the deployment receipt. Block 0 is the genesis of a
  // live chain, where nothing of this project can exist. Whether the chain agrees is checked by
  // apps/web/test/registry/live.test.ts, which reads it.
  for (const chainId of [BASE_MAINNET_CHAIN_ID, BASE_SEPOLIA_CHAIN_ID] as const) {
    const { deployBlock } = DEPLOYMENTS[chainId];
    if (deployBlock !== null) expect(deployBlock).toBeGreaterThan(0n);
  }
  expect(DEPLOYMENTS[LOCAL_CHAIN_ID].deployBlock).toBe(0n);
});

test("Base mainnet records the block of its deployment", () => {
  // Deployed directly to Base mainnet after the full sequence was rehearsed on a fork. Block of the IndexRegistry
  // transaction 0xb573d870661398386ffe6958ad4f398cdf04d7cb94ab51224017c1da6cd6a29f.
  expect(DEPLOYMENTS[BASE_MAINNET_CHAIN_ID].deployBlock).toBe(68_906_842n);
});

test("isSupportedChainId accepts exactly the chains of the map", () => {
  expect(isSupportedChainId(8453)).toBe(true);
  expect(isSupportedChainId(84_532)).toBe(true);
  expect(isSupportedChainId(31_337)).toBe(true);
  expect(isSupportedChainId(1)).toBe(false);
  expect(isSupportedChainId(Number.NaN)).toBe(false);
});
