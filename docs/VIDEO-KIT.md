# PayPilot video kit

Record this the same way as the Readback video: your camera, your voice, your screen. Keep it under 3 minutes if you can, and under 5 minutes at most. DoraHacks requires a demo video. If we reach the top 5, there is also a live 3–5 minute call on Tue 15 Dec 2026, 11:30 AM IST — this recording does not replace that call.

Film on a laptop. Show the live site https://paypilot-buq.pages.dev/ and, once contracts are on Aevum, the explorer receipts. Do not show any private key, seed phrase, or password.

Each beat has: what it means in Hinglish, then a simple English line you can read.

## Beat 0 — title (about 8 seconds)

**Matlab:** Yeh PayPilot hai, Aevum testnet par tUSD8 payments ke liye. Assistant stage karta hai, paisa tabhi jata hai jab aap approve karte ho.

**Say:** “This is PayPilot. It stages tUSD8 payments on QDay Aevum testnet. The assistant cannot send funds. Money moves only when I approve, and only inside an on-chain spend cap.”

## Beat 1 — the problem (about 20 seconds)

**Matlab:** AI ko wallet ki key de doge to galti ya prompt injection se poora balance nikal sakta hai. Har payment khud type karna bhi slow hai.

**Say:** “If I give an AI my wallet key, one mistake can drain the balance. If I approve every raw hex payment by hand, the assistant is not saving me time. I want a desk that reads an invoice, but cannot pay until I say yes.”

## Beat 2 — preview walkthrough (about 40 seconds)

Open the site. Point at Dark desk / Light desk. Click through the four preview steps.

**Matlab:** Pehle assistant request padhta hai. Phir stage hota hai, paisa nahi jata. Phir approve se escrow lock hota hai. Phir release par payee ko tUSD8 milta hai, aur explorer par Receipt dikhta hai.

**Say:** “Here is the escrow path. First the assistant reads a plain-English request. Second, we record a stage — no tUSD8 moves. Third, I approve a lock. The studio still has nothing. Fourth, I release. That transfer is the receipt on the explorer. This walkthrough is labelled preview, so a judge can see the flow even without faucet gas.”

## Beat 3 — type a payment (about 35 seconds)

In the staging desk, keep or type: “Pay 12.50 tUSD8 to Northwind Studio at 0x… for Milestone 1 as escrow.” Click “Clean up with the agent.” Show the OK / Stop lines.

**Matlab:** Main English mein likh raha hoon. Agent ise invoice bana deta hai, payee name aur cap check karta hai. Settle ka button iske paas nahi hai.

**Say:** “I type the payment in ordinary English. The agent turns it into a staged invoice and checks the payee name and the spend cap. There is no settle button on this panel. The assistant cannot pay the studio.”

## Beat 4 — live on-chain path (about 50 seconds, after deploy)

If contracts are live: connect the wallet on chain 44005, open a session, record the stage, approve lock, release, open the explorer Receipt. Then revoke and show that approve no longer works. If contracts are not live yet, say so honestly and stop after the preview.

**Matlab:** Ab asli testnet. Session mein cap aur expiry hai. Stage ke baad balance nahi badla. Lock ke baad bhi payee ke paas zero hai. Release par Receipt explorer par dikhni chahiye. Revoke ke baad naya payment nahi hoga.

**Say:** “This is the same flow on Aevum testnet, with official tUSD8. I open a session with a cap, a per-payment limit, and an expiry. Staging does not change the studio’s balance. Approving a lock still pays nothing. Release is the receipt — here is the explorer link. After I revoke, a new approval is blocked.”

## Beat 5 — close (about 15 seconds)

**Matlab:** Testnet only hai, koi mainnet promise nahi. Assistant stage karta hai, contract cap lagata hai, insaan approve karta hai.

**Say:** “PayPilot is testnet only. The assistant stages, the contract enforces the cap, and I approve. Thank you.”

## Recording notes

- Desktop, 16:9, 1080p if you can. A little head-and-shoulders camera is fine, as with Readback.
- Zoom the staging desk so the English request and the OK lines are readable.
- After deploy, click every explorer link and leave it on screen for a second.
- No invented numbers. If a transaction reverts, say it reverted.
- Optional last 10 seconds: switch to a phone-width window to show the layout is responsive.
