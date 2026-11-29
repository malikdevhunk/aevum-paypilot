import { defineChain } from "viem";

/** QDay Aevum testnet. Settlement for PayPilot happens only here. */
export const aevumTestnet = defineChain({
  id: 44005,
  name: "QDay Aevum Testnet",
  nativeCurrency: { name: "Test QDAY", symbol: "tQDAY", decimals: 18 },
  rpcUrls: { default: { http: ["https://rpc-test.qday.info"] } },
  blockExplorers: {
    default: { name: "Aevum Explorer", url: "https://explorer-test.qday.info" },
  },
  contracts: {
    multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" },
  },
  testnet: true,
});

export const explorer = "https://explorer-test.qday.info";
export const faucetUrl = "https://faucet.qday.info/en";

export function txUrl(hash: string): string {
  return `${explorer}/tx/${hash}`;
}

export function addressUrl(address: string): string {
  return `${explorer}/address/${address}`;
}
