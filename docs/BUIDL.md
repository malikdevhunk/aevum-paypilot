# PayPilot — DoraHacks BUIDL draft (do not submit yet)

Use this only after Malik sir has opened https://paypilot-buq.pages.dev/ and said the UI is OK. **Do not register or submit on https://dorahacks.io/hackathon/qday until then.** The form can be filled from his DoraHacks account. Deadline: Fri 11 Dec 2026, 1:30 PM IST (11 Dec 08:00 UTC).

If a field name on the form differs slightly, keep the same facts. Do not invent users, volumes, or hit rates.

## Suggested field values

**Title:** PayPilot

**Tagline / one line:** An assistant that stages tUSD8 payments on QDay Aevum. Funds move only after you approve, and only inside an on-chain spend cap.

**Track:** Native AI Assistants

**Team:** Solo — Saddam Malik

**GitHub:** https://github.com/malikdevhunk/aevum-paypilot

**Live demo:** https://paypilot-buq.pages.dev/

**Agent health:** https://paypilot-buq.pages.dev/api/health

**Demo video:** (paste the YouTube / Drive / DoraHacks upload link after the recording)

**Network:** QDay Aevum Testnet, chain ID 44005

**Token:** official tUSD8 at `0x456569838f1d43009A91ebA4263147Afd7233483` (6 decimals)

**Contract addresses:** not on-chain yet. A dedicated testnet wallet `0xd739584234cC13464cd854118aC083f1D6846De9` is ready. It needs a browser faucet claim (or Discord `/faucet`) before the contracts can be broadcast. After deploy, put PayPilot, PayeeDirectory, the deploy transaction, and the commit hash here.

## Short description (paste)

PayPilot is a human-approved payment desk for tUSD8 on QDay Aevum testnet.

You type a payment in plain English, for example “Pay 12.50 tUSD8 to Northwind Studio at 0x… for Milestone 1 as escrow.” The assistant parses the request, checks the payee name against a local directory, and checks the session spend cap and expiry. It then prepares a staged transaction. It cannot transfer tokens.

The payer’s wallet records the stage (or an optional staging-only agent can do that one step). A separate approval pays a subscription immediately, or locks an escrow inside the contract. Escrow pays the studio only on a second approval (`release`). Revoke stops new stages, approvals, and releases. Refund and withdraw still work after revoke or expiry.

This is testnet only, with official tUSD8. Accounts are ordinary ECDSA wallets. The payee check is a local directory, clearly labelled, not QDay’s ERC-8004 registry, which is still in internal testing. The hosted demo includes a labelled preview walkthrough so the flow is visible even before faucet gas arrives.

## Longer description / problem and solution

Business payments are easy to misread: the name, the address, and the amount can disagree. An assistant that can sign a wallet can empty it. PayPilot splits the jobs. The assistant reads and stages. The contract enforces a session cap, a per-payment cap, an expiry, and a payee-name check. Only the payer can approve, release, withdraw, or revoke.

Two complete flows ship in one contract:

- Subscription: stage, then approve-and-pay. Receipt is an explorer-visible event.
- Commercial escrow: stage, approve to lock, then release to pay. The payee cannot pull funds. A locked escrow can be refunded to the payer.

## How to try in 60 seconds (for judges)

1. Open https://paypilot-buq.pages.dev/ on desktop or a phone. The preview walkthrough is on by default until contracts are configured.
2. Toggle Light desk / Dark desk if you want.
3. Click through the four escrow steps. This path is labelled “Preview · not on-chain.”
4. In the staging desk, keep the English sample or type your own request. “Clean up with the agent” calls `/api/intent`.
5. After the Aevum deploy (addresses will be listed in the README and this BUIDL), connect a wallet on chain 44005, open a session, record the stage, then use Human approval. Every payment transaction has an explorer link.

## Tech

Solidity 0.8.28, Foundry, EVM Shanghai. Next.js, React, wagmi, viem. Agent API on Cloudflare Pages Functions. Official tUSD8 only on chain 44005. License: MIT.

## Honest limits (say these if asked)

- Contracts were not yet broadcast as of 1 Dec 2026 because the testnet faucet requires a browser captcha. The UI, tests, and a simulated deploy are ready.
- This is not a mainnet product and does not custody funds beyond the session the payer opened.
- ERC-8004 and post-quantum signatures are not claimed.
- Do not use a personal or prize wallet with this demo.

## Demo Day note

If PayPilot is in the top 5, at least one team member must join the live call on Tue 15 Dec 2026, 11:30 AM IST. A pre-recorded video cannot replace that attendance.
