# Third-party notices

PayPilot is MIT licensed, Copyright (c) 2026 Saddam Malik. See [LICENSE](LICENSE).

Network parameters (chain id 44005, RPC, explorer, tUSD8 address, Shanghai EVM, the 1,000-block `eth_getLogs` limit) come from the public Aevum docs. The Shanghai bytecode check in `tools/check-shanghai.mjs` is adapted from the Aevum Starter Kit.

| Project | License | How it is used |
|---|---|---|
| [Aevum Starter Kit](https://github.com/qday-io/aevum-starter-kit) | MIT, Copyright (c) 2026 PQA Labs | `tools/check-shanghai.mjs` is adapted from that repo. PayPilot contracts and the web app are not copies of `Checkout`. |
| [forge-std](https://github.com/foundry-rs/forge-std) v1.9.6 | MIT or Apache-2.0 | Vendored under `contracts/lib/forge-std` (library sources and licenses; its test suite is not included). |
| Next.js, React, wagmi, viem, TanStack Query, Fontsource | MIT | Installed from npm. See `web/package.json`. |

PayPilot does not copy or import any existing product client.
