# PayPilot

PayPilot is a testnet prototype for the Aevum Builder Challenge #1 (QDay / PQA Labs).

Entrant: **Saddam Malik**, solo. Track: **Native AI Assistants**, covering a commercial escrow and a subscription payment, with on-chain safety controls.

An assistant reads an invoice and prepares a staged tUSD8 payment. It cannot send funds. The payer's wallet records the stage, then approves. A subscription pays on that approval. An escrow only locks, and pays on a second approval. The session has a spend cap, a per-payment cap, an expiry, and a one-click revoke.

This is **Aevum testnet only**. It is not a mainnet product and it does not custody anyone's funds beyond the session the payer opened.

## Problem

A payment request is easy to misread. The amount, the payee name, and the payee address can disagree, and an assistant that can sign would be able to move the balance. PayPilot splits those jobs. The assistant checks the invoice against a name the payee claimed and against the payer's session limits. Only the payer's transactions can lock or transfer tUSD8.

## What is live, and what is not

| Piece | Status |
|---|---|
| Contracts, unit tests, Shanghai bytecode check | In this repo. `forge test` passes offline. |
| Fork test against real tUSD8 | Passed against `https://rpc-test.qday.info` (chain 44005). The test deploys PayPilot on a local fork and settles an escrow in the real token. |
| Web app | Runs locally. The assistant, the session form, and the approval panel render and respond. |
| Aevum deployment | **Not done.** A deploy was simulated on chain 44005 and was not broadcast. No PayPilot contract is on the explorer. |
| ERC-8004 registry | **Not used.** QDay's registry is still in internal testing and is not open for this challenge. |
| Post-quantum signatures | **Not implemented.** Aevum accounts today are ECDSA. Nothing here pretends otherwise. |
| Hosted demo | None. Run the app locally. |
| DoraHacks submission | Not submitted. |

tUSD8 on Aevum testnet is the real token at `0x456569838f1d43009A91ebA4263147Afd7233483` (6 decimals). The fork test calls it. The UI will not send a transaction until contract addresses are configured, and it only offers chain 44005.

## Architecture

```
invoice text
    │
    ▼
browser assistant          parses the invoice, reads the directory and the session
    │                      prepares PayPilot.stage only
    ▼
payer wallet               signs stage (no token transfer)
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

## Payee directory, not ERC-8004

The Aevum starter kit says QDay's ERC-8004 registry is still in internal testing and is not open for this challenge, and that a project should keep the name-to-address mapping in its own contract.

`PayeeDirectory` does that, and labels itself on-chain with `KIND = "local-confirmation-of-payee"`. The payer confirms the exact UTF-8 display name (`keccak256` of that string, 1 to 64 bytes, no leading or trailing space, no control characters). The same display name can exist on two addresses. Confirmation is name **and** address. That is the point: the invoice name has to be the name that address currently claims.

Upgrade path, once QDay publishes an open registry address: implement `IPayeeCheck` against that registry and deploy a new PayPilot pointing at the adapter. Do not treat this directory as ERC-8004, and do not treat a name hash as a post-quantum signature.

## Tech

- Solidity 0.8.28, Foundry, EVM Shanghai (`forge test`, plus `tools/check-shanghai.mjs` adapted from the [Aevum Starter Kit](https://github.com/qday-io/aevum-starter-kit), MIT, PQA Labs).
- Next.js, React, wagmi, viem. One chain: Aevum testnet, id 44005, RPC `https://rpc-test.qday.info`, explorer `https://explorer-test.qday.info`.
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

The app is at http://localhost:3000. Connect a browser wallet (MetaMask or Rabby) and add Aevum testnet if it is not there:

| | |
|---|---|
| Network | QDay Aevum Testnet |
| Chain ID | 44005 |
| RPC | https://rpc-test.qday.info |
| Explorer | https://explorer-test.qday.info |
| Currency | tQDAY, 18 decimals |

Until `NEXT_PUBLIC_PAY_PILOT` and `NEXT_PUBLIC_PAYEE_DIRECTORY` are set, or those fallbacks in `web/src/lib/deployment.ts` are filled after a deploy, the buttons stay disabled and the assistant says the build is a preview. Parsing still works.

## How to demo (after a deploy)

Use two wallets, or one wallet for a loopback. Test tokens only.

1. Fund the payer with tQDAY and tUSD8 from the faucet.
2. Connect the payee wallet. Register `Northwind Studio`.
3. Connect the payer. Open a session: cap 50, per payment 15, 72 hours, deposit 20. Allow tUSD8 first if asked.
4. Load the escrow sample. Put the payee address on the `address` line (or "Use my address" for a loopback). The assistant should say the directory matches and that recording the stage does not pay.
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

What was tried here: a fresh key was created in the cloud environment (not in git). Its address is `0xF3589C958B6996b32E17287F0EF2fa85cdfBa385`. The balance is 0. The faucet relay reported `eligible: false` for that address and requires a captcha token. `forge script` was run **without** `--broadcast`. It simulated both deploys against real tUSD8 on chain 44005 and stopped. Those simulated addresses have no code on the explorer. Do not treat them as a deployment.

Explorer verification is not available yet (the starter kit notes the verifier is down). After a real deploy, publish the addresses and the commit hash in this README.

## License

MIT. Copyright (c) 2026 Saddam Malik. See [LICENSE](LICENSE) and [NOTICE.md](NOTICE.md).

The Shanghai bytecode check is adapted from the Aevum Starter Kit (MIT, Copyright (c) 2026 PQA Labs). PayPilot's contracts and interface are not that kit's checkout.
