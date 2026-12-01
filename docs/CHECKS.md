# PayPilot quality checks

Recorded Tuesday 1 December 2026, evening, Asia/Calcutta (IST). Run against the v2 desk in this repository. Local static export was served at `http://127.0.0.1:8765/`.

## Foundry

Command: `cd contracts && forge test` (no fork).

| Suite | Result |
|---|---|
| `PayPilotTest` | 28 passed |
| `PayPilotSecurityTest` | 8 passed |
| `PayPilotInvariantTest` | 3 invariants passed. 256 runs, 128,000 calls, 0 reverts |
| `AevumForkTest` | skipped (needs `--fork-url aevum`) |

Security coverage includes: reentrancy on approve and release against `ReentrantUSD8`, agent cannot move funds, fuzz bounds on caps and session length, stranger cannot reject or `setAgent`, a second approve consumes the remaining cap, expiry plus refund, revoke.

Invariants:

- `accounted` equals the contract's tUSD8 balance
- settled + locked fits the session cap
- per-payment cap never exceeds the session cap

Notes: a reentrant inner `approve` hits the custom guard. The outer token call is wrapped as `TransferFailed`, so the tests assert that selector, plus no fund movement and unchanged request status. That is intentional.

## Assistant

`cd web && npm test`: 17 passed, 0 failed. Parser, advice, address rewrite, and the boundary that settlement stays out of the assistant and the invoice panel.

## Shanghai

`node tools/check-shanghai.mjs`: 8 bytecode blobs checked, all Shanghai-safe.

## Slither

`slither` on `contracts/src/PayPilot.sol` (102 detectors): 8 results, none high or critical.

- `reentrancy-no-eth` / `reentrancy-benign` on `deposit`, `openSession`, and `_pull`. The contract uses a custom `nonReentrant` that Slither does not fully recognise. Foundry reentrancy tests confirm the guard.
- `timestamp` on session expiry comparisons. Intentional.
- `low-level-calls` in `_call`. Used to wrap ERC-20 failures as `TransferFailed`.

## API hardening

`web/functions/api/intent.ts`:

- JSON `content-type` required (415 otherwise)
- text capped at 4,000 characters (413 otherwise)
- 30 requests per minute per `CF-Connecting-IP` (429 otherwise)
- CORS allowlist: `https://paypilot-buq.pages.dev` and local `http://localhost:3000` / `http://localhost:8765` / `http://127.0.0.1:8765`
- `Cache-Control: no-store` on intent and health
- No private keys, seed phrases, or WalletConnect secrets in the client. A public `NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID` can be added later; this build uses injected wallets plus a MetaMask in-app-browser link.

`web/public/_headers`: `nosniff`, strict referrer, `X-Frame-Options: DENY`, permissions policy, and a CSP that allows the Aevum RPC, the explorer, and WalletConnect/Reown endpoints.

## Lighthouse

Chrome headless, same local export. Categories: performance / accessibility / best practices / SEO.

| Form | Perf | A11y | BP | SEO | Notes |
|---|---:|---:|---:|---:|---|
| Desktop (preset) | 100 | 100 | 100 | 100 | FCP and LCP 0.2 s, TBT 0 ms, CLS 0 |
| Mobile (390×844) | 98 | 100 | 100 | 100 | FCP and LCP 0.9 s, CLS 0. TBT about 120–180 ms on a throttled mobile profile |

One earlier mobile run scored 96 best-practices after a transient React minified error `#418` in the console. A rerun on the same build had no console errors and scored 100 best-practices. Unused JS in the wagmi/viem chunk is expected for a wallet desk; it did not drop the performance category below 98.

## Accessibility

- Lighthouse accessibility: 100 on desktop and mobile after fixes.
- axe-core 4 (puppeteer) after those fixes: 0 violations on home desktop light, home desktop dark, home mobile light, and `/privacy`.
- Fixes applied in this pass: primary button contrast (teal fill darkened to at least 4.5:1 on small type), a `<main id="main">` landmark and skip link, flow steps changed from `button role="listitem"` to a real `<ol>/<li>`, 44×44 px touch targets, connect sheet portaled to `document.body` so `backdrop-filter` on the nav cannot clip it.

## Responsive and mobile wallet

Puppeteer, real layout (not cropped mockups):

| Width | Horizontal overflow | Targets under 24×24 (also checked at 44 px for buttons) |
|---|---|---|
| 360 | none | none |
| 390 | none | none |
| 768 | none | none |
| 1024 | none | none |
| 1440 | none | none |

Panel order on small screens follows the story: Write the request, Your clearance, then Spend session. At 768 and 1024 the request and clearance sit side by side, with the session under them.

Connect wallet on a 360×800 viewport with no injected provider opens a bottom sheet: disabled "No browser wallet detected", "Open in MetaMask" (`metamask.app.link/dapp/paypilot-buq.pages.dev/`), and Close. All three controls are 44 px tall and 305 px wide. The sheet stays inside the viewport (top 497, bottom 784 on an 800 px frame). Headless Chrome cannot complete a real wallet handshake; that still needs a phone or an injected wallet.

Shots: `docs/screenshots/v2-*.png`.
