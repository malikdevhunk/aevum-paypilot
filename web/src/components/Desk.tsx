"use client";

import { formatEther, erc20Abi, zeroAddress } from "viem";
import { useState } from "react";
import { useAccount, useBalance, useChainId, useReadContract, useSwitchChain } from "wagmi";
import { aevumTestnet, faucetUrl } from "../lib/chain";
import { PAY_PILOT, TUSD8, contractsConfigured } from "../lib/deployment";
import { formatTusd, formatRemaining } from "../lib/format";
import { payPilotAbi } from "../lib/payPilotAbi";
import { asSession } from "../lib/read";
import { ApprovalPanel } from "./ApprovalPanel";
import type { Gate } from "./gate";
import { FlowStory } from "./FlowStory";
import { InvoicePanel } from "./InvoicePanel";
import { SessionPanel } from "./SessionPanel";
import { ThemeToggle } from "./ThemeToggle";
import { ConnectWallet } from "./ConnectWallet";

const PREVIEW_SESSION = {
  open: true,
  revoked: false,
  expiresAt: Math.floor(Date.now() / 1000) + 3 * 86_400,
  cap: 50_000_000n,
  perPaymentCap: 15_000_000n,
  balance: 20_000_000n,
  locked: 12_500_000n,
  settled: 4_000_000n,
};

export function Desk() {
  const [preview, setPreview] = useState(!contractsConfigured);
  const account = useAccount();
  const chainId = useChainId();
  const { switchChain, isPending: switching } = useSwitchChain();
  const address = account.address;
  const onAevum = chainId === aevumTestnet.id;
  const gate: Gate = {
    address,
    connected: Boolean(address),
    onAevum,
    configured: contractsConfigured,
    switching,
    onSwitch: () => switchChain({ chainId: aevumTestnet.id }),
  };

  const sessionQuery = useReadContract({
    address: PAY_PILOT ?? zeroAddress,
    abi: payPilotAbi,
    functionName: "sessions",
    args: [address ?? zeroAddress],
    query: { enabled: Boolean(contractsConfigured && address && onAevum), refetchInterval: 12_000 },
  });
  const balanceQuery = useReadContract({
    address: TUSD8,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [address ?? zeroAddress],
    query: { enabled: Boolean(address && onAevum), refetchInterval: 12_000 },
  });
  const allowanceQuery = useReadContract({
    address: TUSD8,
    abi: erc20Abi,
    functionName: "allowance",
    args: [address ?? zeroAddress, PAY_PILOT ?? zeroAddress],
    query: { enabled: Boolean(contractsConfigured && address && onAevum), refetchInterval: 12_000 },
  });
  const gasQuery = useBalance({
    address,
    chainId: aevumTestnet.id,
    query: { enabled: Boolean(address && onAevum), refetchInterval: 12_000 },
  });

  const liveSession = sessionQuery.data ? asSession(sessionQuery.data) : null;
  const session = preview ? PREVIEW_SESSION : liveSession;
  const used = session ? session.settled + session.locked : 0n;
  const pct = session && session.cap > 0n ? Number((used * 100n) / session.cap) : 0;

  return (
    <>
      <header className="nav">
        <a className="brand" href="/">
          <svg className="mark" viewBox="0 0 32 32" aria-hidden="true">
            <rect width="32" height="32" rx="8" fill="#0E1A2B" />
            <path d="M8 20.5 16 8.5 24 20.5" fill="none" stroke="#0F8F86" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
            <circle cx="16" cy="22.5" r="1.7" fill="#F4F7FB" />
          </svg>
          <span className="brand-name">
            Pay<span>Pilot</span>
          </span>
        </a>
        <div className="nav-actions">
          <span className="pill">{!address ? "Aevum 44005" : onAevum ? "Chain 44005" : `Wrong chain ${chainId ?? ""}`}</span>
          <ThemeToggle />
          <ConnectWallet
            address={address}
            onAevum={onAevum}
            switching={switching}
            onSwitch={gate.onSwitch}
          />
        </div>
      </header>

      <main id="main">
      <section className="hero">
        <div>
          <p className="kicker">tUSD8 invoices on QDay Aevum testnet</p>
          <h1>The assistant can prepare the bill. It cannot pay it.</h1>
          <p className="lede">
            Freelancers and small studios send invoices and monthly retainers. If you hand an AI your wallet key, one
            bad parse can drain the balance. PayPilot lets the assistant stage the payment, then you approve it, inside
            an on-chain spend cap you can revoke in one click.
          </p>
        </div>
        <aside className="invoice-card" aria-label="Sample invoice from Northwind Studio">
          <header>
            <h2>Northwind Studio</h2>
            <span className="invoice-meta">INV-041 · escrow</span>
          </header>
          <div className="invoice-rows">
            <div>
              <span className="k">Milestone 1</span>
              <span>Brand film</span>
            </div>
            <div>
              <span className="k">Payee</span>
              <span>Name must match the directory</span>
            </div>
          </div>
          <div className="invoice-total">
            <span>Amount</span>
            <span>12.50 tUSD8</span>
          </div>
          <div className="stamp">
            <i aria-hidden="true" />
            Waiting for your approval
          </div>
        </aside>
      </section>

      <FlowStory />

      <section className="board" aria-label="Session overview">
        <div className="stat wide">
          <span>Spend cap used</span>
          <b>
            {session ? `${formatTusd(used)} / ${formatTusd(session.cap)}` : "—"}
            <span style={{ fontSize: "0.85rem", fontWeight: 500, color: "var(--faint)", marginLeft: 8 }}>tUSD8</span>
          </b>
          <div className="meter" aria-hidden="true">
            <span style={{ width: `${Math.min(pct, 100)}%` }} />
          </div>
        </div>
        <div className="stat">
          <span>Locked in escrow</span>
          <b>{session ? formatTusd(session.locked) : "—"}</b>
        </div>
        <div className="stat">
          <span>Subscriptions settled</span>
          <b>{session ? formatTusd(session.settled) : "—"}</b>
        </div>
        <div className="stat">
          <span>Free session balance</span>
          <b>{session ? formatTusd(session.balance) : "—"}</b>
        </div>
        <div className="stat">
          <span>Session clock</span>
          <b>
            {session
              ? session.revoked
                ? "Revoked"
                : formatRemaining(session.expiresAt, Math.floor(Date.now() / 1000))
              : "No session"}
          </b>
        </div>
        <div className="stat">
          <span>Per-payment cap</span>
          <b>{session ? formatTusd(session.perPaymentCap) : "—"}</b>
        </div>
      </section>

      <div className="toolbar" id="desk">
        <p>
          Wallet {balanceQuery.data !== undefined ? `${formatTusd(balanceQuery.data)} tUSD8` : "—"}. Gas{" "}
          {gasQuery.data ? `${Number(formatEther(gasQuery.data.value)).toPrecision(3)} tQDAY` : "—"}.{" "}
          <a href={faucetUrl} target="_blank" rel="noreferrer">
            Faucet
          </a>
          . The assistant has no settle key.
        </p>
        <div className="row">
          <button
            className={preview ? "btn primary tight" : "btn ghost tight"}
            type="button"
            aria-pressed={preview}
            onClick={() => setPreview((value) => !value)}
          >
            {preview ? "Preview is on" : "Turn preview on"}
          </button>
          <span className="pill">{preview ? "Not on-chain" : "Live desk"}</span>
        </div>
      </div>
      {sessionQuery.isError && !preview ? (
        <div className="banner bad" role="alert">
          <strong>Could not read the session from Aevum.</strong>
          The RPC may be busy. Try again in a moment.
        </div>
      ) : null}
      {sessionQuery.isLoading && contractsConfigured && address && onAevum && !preview ? (
        <div className="skeletons" aria-busy="true">
          <div className="skel" />
          <div className="skel" />
        </div>
      ) : null}

      <div className="desk" id="desk">
        <div className="area-session">
          <SessionPanel
            gate={gate}
            session={preview ? null : liveSession}
            walletBalance={balanceQuery.data}
            allowance={allowanceQuery.data}
          />
        </div>
        <div className="area-request">
          <InvoicePanel gate={gate} session={preview ? PREVIEW_SESSION : liveSession} preview={preview} />
        </div>
        <div className="area-clearance">
          <ApprovalPanel gate={gate} session={preview ? null : liveSession} />
        </div>
      </div>
      </main>
    </>
  );
}
