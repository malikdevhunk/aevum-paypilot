# PayPilot — DoraHacks BUIDL draft (do not submit yet)

Malik sir has approved the v2 UI (1 Dec 2026). **Still do not register or submit** on https://dorahacks.io/hackathon/qday until the demo video is on the form and he has seen the final package. Deadline: Fri 11 Dec 2026, 1:30 PM IST (11 Dec 08:00 UTC).

If a field name on the form differs slightly, keep the same facts. Do not invent users, volumes, or hit rates.

## Suggested field values

**Title:** PayPilot

**Tagline / one line:** An assistant that stages tUSD8 invoice payments on QDay Aevum. Funds move only after you approve, and only inside an on-chain spend cap.

**Track:** Native AI Assistants

**Team:** Solo — Saddam Malik

**GitHub:** https://github.com/malikdevhunk/aevum-paypilot

**Live demo:** https://paypilot-buq.pages.dev/

**Agent health:** https://paypilot-buq.pages.dev/api/health

**Demo video:** (paste the YouTube / Drive / DoraHacks upload link after you record your copy from the Hinglish reference)

**Network:** QDay Aevum Testnet, chain ID 44005

**Token:** official tUSD8 at `0x456569838f1d43009A91ebA4263147Afd7233483` (6 decimals)

**Contracts (broadcast 1 Dec 2026, block 4611896):**

- PayPilot: [`0xCFe9F9D24b5bD17109AB82a286d0482b35E4B85c`](https://explorer-test.qday.info/address/0xCFe9F9D24b5bD17109AB82a286d0482b35E4B85c)
- PayeeDirectory: [`0xc0b9D7C83c3777579c972C68336b210Fa1505ce6`](https://explorer-test.qday.info/address/0xc0b9D7C83c3777579c972C68336b210Fa1505ce6)
- Deployer: `0xd739584234cC13464cd854118aC083f1D6846De9`
- PayeeDirectory create: [`0xca266dbdc3f7826c3ec5d0d41e87e1ec7cc9995da806675e007171d6dd443999`](https://explorer-test.qday.info/tx/0xca266dbdc3f7826c3ec5d0d41e87e1ec7cc9995da806675e007171d6dd443999)
- PayPilot create: [`0x1321792cd13c2c295f5f43ad60880541053a930b73e36201093d0037c219e3c3`](https://explorer-test.qday.info/tx/0x1321792cd13c2c295f5f43ad60880541053a930b73e36201093d0037c219e3c3)

**Worked escrow on official tUSD8 (1.25 tUSD8 to a registered studio):**

- Payee (Northwind Studio): `0x3DC3a970f6Fb186d863284bA34aFc65D1C6EFD2f`
- Register name: [`0x4c7854ad6e1cb0a08343d8e78c5174b197241d56b19fe6229c9a0f8ebdedc6c1`](https://explorer-test.qday.info/tx/0x4c7854ad6e1cb0a08343d8e78c5174b197241d56b19fe6229c9a0f8ebdedc6c1)
- Open session (cap 5, per-payment 2, deposit 3 tUSD8): [`0xa9ad34510c8affadc869a6c2f78594461b49e8e2713206a3ceb7068e175de543`](https://explorer-test.qday.info/tx/0xa9ad34510c8affadc869a6c2f78594461b49e8e2713206a3ceb7068e175de543)
- Stage 1.25 tUSD8 escrow: [`0x16da9ca56ded6e6aaacd71f4459d9b165c355e2e056149d16402c2a54949e3ee`](https://explorer-test.qday.info/tx/0x16da9ca56ded6e6aaacd71f4459d9b165c355e2e056149d16402c2a54949e3ee)
- Approve lock (payee balance still 0): [`0x98df7997b591c985b5e793b2194bd6c3e30262ab31fa118e8a9cedb8295da751`](https://explorer-test.qday.info/tx/0x98df7997b591c985b5e793b2194bd6c3e30262ab31fa118e8a9cedb8295da751)
- Release / Receipt (1.25 tUSD8 arrived): [`0xb396e0e96bc2cef64fb721138fd0042d53a170010b62abc50a1afa8578f8ff30`](https://explorer-test.qday.info/tx/0xb396e0e96bc2cef64fb721138fd0042d53a170010b62abc50a1afa8578f8ff30)

## Short description (paste)

PayPilot is a human-approved payment desk for freelancer and studio invoices in tUSD8 on QDay Aevum testnet.

You type a payment in plain English, for example “Pay 1.25 tUSD8 to Northwind Studio at 0x… for Milestone 1 as escrow.” The assistant parses the request, checks the payee name against a local directory, and checks the session spend cap and expiry. It then prepares a staged transaction. It cannot transfer tokens.

The payer’s wallet records the stage (or an optional staging-only agent can do that one step). A separate approval pays a subscription immediately, or locks an escrow inside the contract. Escrow pays the studio only on a second approval (`release`). Revoke stops new stages, approvals, and releases. Refund and withdraw still work after revoke or expiry.

This is testnet only, with official tUSD8. Accounts are ordinary ECDSA wallets. The payee check is a local directory, clearly labelled, not QDay’s ERC-8004 registry, which is still in internal testing. Contracts are live on chain 44005. The hosted demo still includes a labelled preview so a judge can walk the flow without a wallet.

## Longer description / problem and solution

Freelancers and small studios send milestone invoices and monthly retainers. If you hand an AI your wallet key, one bad parse can drain the balance. The name, the address, and the amount can disagree. PayPilot splits the jobs. The assistant reads and stages. The contract enforces a session cap, a per-payment cap, an expiry, and a payee-name check. Only the payer can approve, release, withdraw, or revoke.

Two complete flows ship in one contract:

- Subscription: stage, then approve-and-pay. Receipt is an explorer-visible event.
- Commercial escrow: stage, approve to lock, then release to pay. The payee cannot pull funds. A locked escrow can be refunded to the payer.

A full escrow of 1.25 official tUSD8 has already been settled on Aevum testnet. The release transaction is the explorer receipt linked above.

## How to try in 60 seconds (for judges)

1. Open https://paypilot-buq.pages.dev/ on desktop or a phone.
2. Toggle Light / Dark if you want. Click through the four steps, or turn Preview on to see a sample Northwind invoice.
3. In “Write the request”, keep the English sample or type your own. “Clean up with the agent” calls `/api/intent`.
4. To go on-chain: connect a wallet on chain 44005, open a session, record the stage, then use Your clearance. Every payment transaction has an explorer link. Do not use a personal or prize wallet.

## Tech

Solidity 0.8.28, Foundry, EVM Shanghai. Next.js 15, React, wagmi, viem, Geist. Agent API on Cloudflare Pages Functions. Official tUSD8 only on chain 44005. License: MIT.

## Tests (from docs/CHECKS.md, 1 Dec 2026, IST — do not invent other numbers)

- Foundry: 28 unit + 8 security + 3 invariants (256 runs, 128,000 calls, 0 reverts).
- Assistant parser and advice: 17 passing.
- Shanghai bytecode: 8 blobs, all safe.
- Slither on PayPilot.sol: 8 findings, none high or critical.
- Lighthouse (local static export): desktop 100 / 100 / 100 / 100 (performance, accessibility, best practices, SEO). Mobile 98 / 100 / 100 / 100.
- axe-core: 0 violations on home (light/dark, desktop/mobile) and /privacy.
- Layout: no horizontal overflow at 360, 390, 768, 1024, or 1440. Touch targets at least 44×44 px.

## Honest limits (say these if asked)

- This is not a mainnet product and does not custody funds beyond the session the payer opened.
- ERC-8004 and post-quantum signatures are not claimed.
- Explorer source verification may still be unavailable on this testnet; the addresses, create transactions, and bytecode on-chain are the proof.
- Do not use a personal or prize wallet with this demo.

## Demo Day note

If PayPilot is in the top 5, at least one team member must join the live call on Tue 15 Dec 2026, 11:30 AM IST. A pre-recorded video cannot replace that attendance.
