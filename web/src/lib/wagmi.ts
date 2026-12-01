"use client";

import { injected } from "@wagmi/core";
import { createConfig, http } from "wagmi";
import { aevumTestnet } from "./chain";

// WalletConnect stays opt-in. Do not import wagmi/connectors here: that barrel
// pulls Coinbase/CDP modules this build does not install. Mobile users can
// open the site in MetaMask's in-app browser from the connect sheet.
export const wagmiConfig = createConfig({
  chains: [aevumTestnet],
  connectors: [injected({ shimDisconnect: true })],
  transports: {
    [aevumTestnet.id]: http("https://rpc-test.qday.info"),
  },
  ssr: true,
});
