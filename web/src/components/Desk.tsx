"use client";

import { formatEther, erc20Abi, zeroAddress } from "viem";
import { useState } from "react";
import { useAccount, useBalance, useChainId, useConnect, useDisconnect, useReadContract, useSwitchChain } from "wagmi";
import { aevumTestnet, faucetUrl } from "../lib/chain";
import { PAY_PILOT, TUSD8, contractsConfigured } from "../lib/deployment";
import { formatTusd, shortAddr } from "../lib/format";
import { payPilotAbi } from "../lib/payPilotAbi";
import { asSession } from "../lib/read";
import { ApprovalPanel } from "./ApprovalPanel";
import type { Gate } from "./gate";
import { InvoicePanel } from "./InvoicePanel";
import { PreviewWalkthrough } from "./PreviewWalkthrough";
import { SessionPanel } from "./SessionPanel";

const PREVIEW_SESSION = {
  open: true,
  revoked: false,
  expiresAt: Math.floor(Date.now() / 1000) + 3 * 86_400,
  cap: 50_000_000n,
  perPaymentCap: 15_000_000n,
  balance: 20_000_000n,
  locked: 0n,
  settled: 0n,
};

export function Desk() {
  const [preview, setPreview] = useState(!contractsConfigured);
  const account = useAccount();
  const chainId = useChainId();
  const { connect, connectors, isPending: connecting } = useConnect();
  const { disconnect } = useDisconnect();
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

  const session = sessionQuery.data ? asSession(sessionQuery.data) : null;

  return (
    <section>
      <div className="banner">
        <div className="row">
          <strong>{address ? shortAddr(address) : "Wallet not connected"}</strong>
          {address ? (
            <button className="btn ghost" type="button" onClick={() => disconnect()}>
              Disconnect
            </button>
          ) : (
            <button
              className="btn primary"
              type="button"
              disabled={connecting || connectors.length === 0}
              onClick={() => connect({ connector: connectors[0] })}
            >
              {connectors.length === 0 ? "No browser wallet" : connecting ? "Connecting…" : "Connect wallet"}
            </button>
          )}
          {address && !onAevum ? (
            <button className="btn danger" type="button" disabled={switching} onClick={gate.onSwitch}>
              Switch to Aevum
            </button>
          ) : null}
          <span className="pill">{!address ? "Aevum only" : onAevum ? "Chain 44005" : `Wrong chain ${chainId ?? ""}`}</span>
        </div>
        <p className="sub" style={{ marginTop: 8, marginBottom: 0 }}>
          Wallet tUSD8 {balanceQuery.data !== undefined ? formatTusd(balanceQuery.data) : "—"}. Gas{" "}
          {gasQuery.data ? `${formatEther(gasQuery.data.value)} tQDAY` : "—"}.{" "}
          <a href={faucetUrl} target="_blank" rel="noreferrer">
            Faucet
          </a>
          . The assistant has no settle key and cannot send this balance.
        </p>
        <div className="row" style={{ marginTop: 10 }}>
          <button className={preview ? "btn primary" : "btn ghost"} type="button" onClick={() => setPreview((v) => !v)}>
            {preview ? "Preview is on" : "Preview walkthrough"}
          </button>
          <span className="pill">{preview ? "Not on-chain" : "Live desk"}</span>
        </div>
        {sessionQuery.isError ? <p className="sub">Could not read the session from Aevum. Try the RPC again.</p> : null}
      </div>
      {preview ? <PreviewWalkthrough /> : null}
      <div className="desk">
        <SessionPanel
          gate={gate}
          session={session}
          walletBalance={balanceQuery.data}
          allowance={allowanceQuery.data}
        />
        <InvoicePanel gate={gate} session={preview ? PREVIEW_SESSION : session} preview={preview} />
        <ApprovalPanel gate={gate} session={session} />
      </div>
    </section>
  );
}
