"use client";

import { injected } from "@wagmi/core";
import { createConfig, http } from "wagmi";
import { aevumTestnet } from "./chain";

export const wagmiConfig = createConfig({
  chains: [aevumTestnet],
  connectors: [injected({ shimDisconnect: true })],
  transports: {
    [aevumTestnet.id]: http("https://rpc-test.qday.info"),
  },
  ssr: true,
});
