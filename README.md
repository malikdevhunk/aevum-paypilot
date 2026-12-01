# PayPilot

PayPilot is a testnet prototype for the Aevum Builder Challenge #1 (QDay / PQA Labs).

Entrant: **Saddam Malik**, solo. Track: **Native AI Assistants**, covering a commercial escrow and a subscription payment, with on-chain safety controls.

An assistant reads a plain-English payment request, or a structured invoice, and prepares a staged tUSD8 payment. It cannot send funds. The payer's wallet records the stage, then approves. An optional session agent may call `stageFor` only; it still cannot approve, release, withdraw, or revoke. A subscription pays on that approval. An escrow only locks, and pays on a second approval. The session has a spend cap, a per-payment cap, an expiry, and a one-click revoke.

This is **Aevum testnet only**. It is not a mainnet product and it does not custody anyone's funds beyond the session the payer opened.

## Problem

Freelancers and small studios send milestone invoices and monthly retainers in tUSD8. If you hand an AI your wallet key, one bad parse can drain the balance. The amount, the payee name, and the payee address can disagree. PayPilot splits those jobs. The assistant can prepare a staged bill. It cannot pay it. You approve inside an on-chain spend cap you can revoke in one click.

## What is live, and what is not

| Piece | Status |
|---|---|
| Contracts, unit tests, Shanghai bytecode check | In this repo. `forge test`: 28 unit + 8 security + 3 invariants (256 runs, 128,000 calls, 0 reverts). Bytecode is Shanghai-safe. |
| Fork test against real tUSD8 | `forge test --match-contract AevumForkTest --fork-url aevum` deploys PayPilot on a local fork of chain 44005 and settles an escrow in the official tUSD8. |
| Web app + agent | Hosted at **https://paypilot-buq.pages.dev/**. Light default, dark toggle, usable at 360–1440px. Type a payment in plain English or paste a structured invoice. `/api/intent` parses it (4,000-character cap, 30 req/min, CORS allowlist, no secrets in the client); `/api/health` is the agent health check. A labelled preview walkthrough works without a wallet or faucet gas. On a phone, Connect wallet opens a sheet with a MetaMask in-app-browser link. |
| Aevum deployment | **Live on chain 44005, block 4611896.** PayPilot [`0xCFe9F9D24b5bD17109AB82a286d0482b35E4B85c`](https://explorer-test.qday.info/address/0xCFe9F9D24b5bD17109AB82a286d0482b35E4B85c). PayeeDirectory [`0xc0b9D7C83c3777579c972C68336b210Fa1505ce6`](https://explorer-test.qday.info/address/0xc0b9D7C83c3777579c972C68336b210Fa1505ce6). A 1.25 tUSD8 escrow was staged, locked, and released; the receipt is [`0xb396e0e9…f8ff30`](https://explorer-test.qday.info/tx/0xb396e0e96bc2cef64fb721138fd0042d53a170010b62abc50a1afa8578f8ff30). |
| ERC-8004 registry | **Not used.** QDay's registry is still in internal testing and is not open for this challenge. |
| Post-quantum signatures | **Not implemented.** Aevum accounts today are ECDSA. Nothing here pretends otherwise. |
| DoraHacks submission | **Not submitted.** Register and submit only after the UI has been reviewed. |

tUSD8 on Aevum testnet is the real token at `0x456569838f1d43009A91ebA4263147Afd7233483` (6 decimals). The fork test calls it. The UI will not send a transaction until contract addresses are configured, and it only offers chain 44005.

## Architecture

```
plain English or invoice text
    │
    ▼
agent (/api/intent)        parses the request, checks caps and the payee name
    │                      prepares PayPilot.stage or stageFor only
    ▼
payer wallet               signs stage (no token transfer), or has already
    │                      allowed a staging-only agent
    │
    ▼
PayPilot                   cap, per-payment cap, expiry, revoke
    │
    ├─ approve (subscription) ── transfer tUSD8 ──▶ payee
    │                         └── Receipt event
    └─ approve (escrow) ── lock inside PayPilot
              │
              └─ release ── transfer tUSD8 ──▶ payee
                        └── Receipt event
              └─ refund ── back to the payer's free balance

PayeeDirectory.confirm(payee, keccak256(name))
    checked at stage, approve, and release
```

`PayPilot` holds tUSD8 that the payer deposited. `accounted` tracks that balance. Tokens sent straight to the contract, outside `deposit`, are not credited and are not withdrawable.

`IPayeeCheck` is the only payee dependency. The shipped check is `PayeeDirectory`. A later deployment can point a new PayPilot at an adapter for a published ERC-8004 identity registry. The check address is immutable, so a live PayPilot cannot be switched after deploy.

## Workflows

**Escrow (the demo path)**

1. The payee wallet calls `register` with a display name, for example `Northwind Studio`.
2. The payer opens a session: cap, per-payment cap, expiry, and a tUSD8 deposit.
3. The assistant parses the invoice. If the directory name matches and the amount fits the cap, the payer signs `stage`. Balances do not change.
4. The payer signs `approve`. The amount moves from the free balance into escrow. The payee still has nothing.
5. The payer signs `release`. tUSD8 is transferred to the payee. `Receipt` is the explorer-visible receipt.
6. `revoke` blocks stage, approve, and release. A locked escrow can still be `refund`ed to the payer.

**Subscription**

Same stage. `approve` transfers tUSD8 immediately and emits `Receipt`. There is no second step and no `release`.

**After expiry**

Stage, approve, and release revert. Refund and withdraw still work.

## Safety

- `stage`, `reject`, and `register` do not transfer tUSD8 to a payee.
- `approve` and `release` require `msg.sender` to be the session payer. The payee cannot pull the funds.
- Caps are checked again at approve, not only at stage. Staged invoices do not reserve the cap. Two staged invoices can each look fine, and the second approve reverts if they no longer fit.
- The payee name is checked again at approve and at release. If the payee clears or changes the name, release reverts and the payer can refund.
- Revoke is a single transaction. It does not send the lock to the payee.
- Replacing a session is blocked while anything is locked, so a payer cannot reset the cap to skip a refund.
- The browser assistant module exports stage arguments only. The invoice panel's only contract call is `stage`.
- Reentrancy on approve and release is covered in Foundry: a malicious token cannot complete an inner settle, and balances and request status stay unchanged.
- Access control, cap overflow, expiry, and revoke are covered in `contracts/test/PayPilot.security.t.sol`. Invariants live in `contracts/test/PayPilot.invariants.t.sol`.

## Payee directory, not ERC-8004

The Aevum starter kit says QDay's ERC-8004 registry is still in internal testing and is not open for this challenge, and that a project should keep the name-to-address mapping in its own contract.

`PayeeDirectory` does that, and labels itself on-chain with `KIND = "local-confirmation-of-payee"`. The payer confirms the exact UTF-8 display name (`keccak256` of that string, 1 to 64 bytes, no leading or trailing space, no control characters). The same display name can exist on two addresses. Confirmation is name **and** address. That is the point: the invoice name has to be the name that address currently claims.

Upgrade path, once QDay publishes an open registry address: implement `IPayeeCheck` against that registry and deploy a new PayPilot pointing at the adapter. Do not treat this directory as ERC-8004, and do not treat a name hash as a post-quantum signature.

## Design

Cool paper and navy ink, with one teal clearance accent. Geist Sans and Geist Mono. Light is the default. The hero always shows a sample Northwind Studio invoice waiting for approval, and a four-step rail tells the story: write the request, the agent stages, you approve, funds move. The clearance panel is the only place a payee can be paid.

Screenshots: `docs/screenshots/v2-*.png` (desktop dark/light, mobile, 360/390/768/1024/1440, and the connect sheet).

## Tech

- Solidity 0.8.28, Foundry, EVM Shanghai (`forge test`, plus `tools/check-shanghai.mjs` adapted from the [Aevum Starter Kit](https://github.com/qday-io/aevum-starter-kit), MIT, PQA Labs).
- Next.js 15 static export, React, wagmi, viem, Geist. One chain: Aevum testnet, id 44005, RPC `https://rpc-test.qday.info`, explorer `https://explorer-test.qday.info`.
- Gas token tQDAY. Settlement token tUSD8. Faucet: https://faucet.qday.info/en
- Legacy transactions for a real deploy (`--legacy`), matching the network's own faucet.

Chain 44001 and chain 44003 are not used. The deploy script reverts on any chain other than 44005 and local anvil (31337). Anvil gets a `TestUSD8` mint. Aevum uses the real tUSD8 only.

## How to run

You need Node 22, npm, and [Foundry](https://book.getfoundry.sh/getting-started/installation).

```bash
make test          # contract unit tests, no network
make test-fork     # escrow flow against real tUSD8 on a fork of Aevum
make build         # compile and reject Cancun-only opcodes
cd web && npm ci && npm test && npm run dev
```

The hosted demo is https://paypilot-buq.pages.dev/ (Cloudflare Pages). For a local app: `cd web && npm ci && npm test && npm run dev`, then open http://localhost:3000. Connect a browser wallet (MetaMask or Rabby) and add Aevum testnet if it is not there:

| | |
|---|---|
| Network | QDay Aevum Testnet |
| Chain ID | 44005 |
| RPC | https://rpc-test.qday.info |
| Explorer | https://explorer-test.qday.info |
| Currency | tQDAY, 18 decimals |

Live addresses are filled in `web/src/lib/deployment.ts`. Connect a wallet on chain 44005 to open a session and approve. Preview still works without a wallet.

## How to demo (after a deploy)

Use two wallets, or one wallet for a loopback. Test tokens only.

1. Fund the payer with tQDAY and tUSD8 from the faucet.
2. Connect the payee wallet. Register `Northwind Studio`.
3. Connect the payer. Open a session: cap 50, per payment 15, 72 hours, deposit 20. Allow tUSD8 first if asked.
4. Load “Escrow in English” (or type your own request). Put the payee address in the text, or use “Use my address” for a loopback. The assistant should say the directory matches and that recording the stage does not pay.
5. Record the staged invoice. On the explorer, the payer's tUSD8 balance is unchanged aside from gas.
6. In Human approval, choose **Approve lock**. The payee's tUSD8 balance is still unchanged. The session shows the amount as locked.
7. Choose **Release to payee**. That transaction is the receipt. Open it from the explorer link.
8. Revoke the session, stage another invoice, and confirm approve reverts.

A subscription invoice uses **Approve and pay** instead of lock and release.

## Deploy to Aevum testnet

Not done in this repository. Do this with a **new test wallet**. Do not use a personal wallet, a prize wallet, or a seed. Do not commit the key.

```bash
cast wallet import paypilot-deployer --interactive
cast wallet address --account paypilot-deployer
# Fund that address with tQDAY from https://faucet.qday.info/en
# You want at least 0.01 tQDAY. A simulated deploy used about 3.56M gas.
# At the RPC gas price of 1 gwei, that is about 0.0036 tQDAY.
# The web faucet's published gas drip is 0.0002 tQDAY, which is not enough on its own.

cd contracts
forge script script/Deploy.s.sol:DeployPayPilot \
  --rpc-url aevum \
  --account paypilot-deployer \
  --broadcast \
  --legacy

# Then put the two addresses and the deploy block into web/src/lib/deployment.ts
# or into web/.env.local:
#   NEXT_PUBLIC_PAY_PILOT=0x...
#   NEXT_PUBLIC_PAYEE_DIRECTORY=0x...
#   NEXT_PUBLIC_DEPLOY_BLOCK=<block>
```

The script refuses every chain except 44005 and local anvil. On 44005 it uses tUSD8 and does not deploy a stand-in token.

Dedicated testnet wallet for this project (not a prize wallet, key kept out of git): `0xd739584234cC13464cd854118aC083f1D6846De9`. Funded from the Discord faucet (1 tQDAY + 5 tUSD8, one claim). Contracts were broadcast on 1 Dec 2026, IST, in block 4611896, then a 1.25 tUSD8 escrow was settled. Remaining after those transactions: about 0.976 tQDAY and 2 tUSD8 in the deployer, plus 1.75 tUSD8 still in the live session. Addresses are in `web/src/lib/deployment.ts` and in the table above.

Explorer verification may still be down (the starter kit notes the verifier is down). After a real deploy, publish the addresses, the deploy transaction, and the commit hash in this README.

## Quality checks

Latest results are in [`docs/CHECKS.md`](docs/CHECKS.md). Summary from 1 December 2026, Asia/Calcutta:

- Foundry: 28 unit + 8 security + 3 invariants (256 runs, 128,000 calls, 0 reverts). Aevum fork test is skipped unless `--fork-url aevum` is set.
- Assistant parser and advice: 17 passing.
- Shanghai bytecode: 8 blobs checked, all safe.
- Slither on `PayPilot.sol`: 8 findings, none high or critical (custom `nonReentrant` is not fully recognised; timestamp is used for expiry; low-level calls wrap ERC-20).
- Lighthouse (local static export): desktop 100 / 100 / 100 / 100 (performance, accessibility, best practices, SEO). Mobile 98 / 100 / 100 / 100. axe-core: 0 violations on home (light/dark, desktop/mobile) and `/privacy`.
- Responsive: no horizontal overflow at 360, 390, 768, 1024, or 1440. Interactive targets are at least 44×44px, including the mobile connect sheet.

## License

MIT. Copyright (c) 2026 Saddam Malik. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).

The Shanghai bytecode check is adapted from the Aevum Starter Kit (MIT, Copyright (c) 2026 PQA Labs). PayPilot's contracts and interface are not that kit's checkout.
