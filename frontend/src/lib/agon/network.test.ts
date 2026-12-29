import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import {
  AGON_DEFAULT_NETWORK_KEY,
  AGON_NETWORKS,
  getAgonBalanceTarget,
  getAgonNetworkKey,
  getPublicAgonNetworkKey,
  loginHref,
  networkHref,
} from "./network.ts";

test("Arc Testnet is the public Agon context", () => {
  assert.equal(AGON_DEFAULT_NETWORK_KEY, "arc-testnet");
  assert.equal(AGON_NETWORKS[AGON_DEFAULT_NETWORK_KEY].chainId, 5042002);
  assert.equal(AGON_NETWORKS[AGON_DEFAULT_NETWORK_KEY].brand, "ARC");
});

test("sign-in keeps a same-site way back and never names the network", () => {
  assert.equal(loginHref("arc-testnet", "/account"), "/login?returnTo=%2Faccount");
  assert.equal(loginHref("arc-testnet", "/account?network=arc-testnet#wallet"), "/login?returnTo=%2Faccount%23wallet");
  assert.equal(loginHref("arc-testnet", "/?agent=a%3A1&network=arc-testnet"), "/login?returnTo=%2F%3Fagent%3Da%253A1");
  // Home is where sign-in ends up anyway, so it is not spelled out; another site never is.
  for (const to of ["/", "/?network=arc-testnet", undefined, "https://hostile.example", "//hostile.example/x", "/\\hostile"]) assert.equal(loginHref("arc-testnet", to), "/login", String(to));
});

test("Arc is the only network context; parked BNB keys are gone and old links reopen on Arc", () => {
  assert.deepEqual(Object.keys(AGON_NETWORKS), ["arc-testnet"]);
  assert.equal(AGON_NETWORKS["arc-testnet"].explorerUrl, "https://explorer.testnet.arc.io");
  assert.equal(AGON_NETWORKS["arc-testnet"].apiUrl !== null, true);
  assert.equal(getAgonBalanceTarget("arc-testnet")?.chainId, 5042002);
  assert.equal(getAgonNetworkKey("bnb-mainnet"), "arc-testnet");
  assert.equal(getAgonNetworkKey("not-a-network"), "arc-testnet");
  assert.equal(getPublicAgonNetworkKey("bnb-testnet"), "arc-testnet");
});

test("page links keep their own query and never name the network", () => {
  assert.equal(networkHref("/agents", "arc-testnet"), "/agents");
  assert.equal(networkHref("/agents", "arc-testnet", "?category=trading&network=other"), "/agents?category=trading");
});

test("an address that still names the network is cleaned in place", () => {
  const gate = readFileSync(new URL("../../components/AgonAccessGate.tsx", import.meta.url), "utf8");
  assert.match(gate, /history\.replaceState\(null, "", `\$\{networkHref\(/);
});
