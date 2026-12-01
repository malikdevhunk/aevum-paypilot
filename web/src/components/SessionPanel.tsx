"use client";

import { useState } from "react";
import { erc20Abi, zeroAddress } from "viem";
import { useReadContract } from "wagmi";
import type { SessionSnapshot } from "../lib/assistant";
import { PAY_PILOT, PAYEE_DIRECTORY, TUSD8 } from "../lib/deployment";
import { formatRemaining, formatTusd, formatWhen, parseTusd } from "../lib/format";
import { payPilotAbi } from "../lib/payPilotAbi";
import { payeeDirectoryAbi } from "../lib/payeeDirectoryAbi";
import { asDirectory } from "../lib/read";
import { useTx } from "../lib/useTx";
import type { Gate } from "./gate";
import { TxNote } from "./TxNote";

export function SessionPanel({
  gate,
  session,
  walletBalance,
  allowance,
}: {
  gate: Gate;
  session: SessionSnapshot | null;
  walletBalance?: bigint;
  allowance?: bigint;
}) {
  const [cap, setCap] = useState("50");
  const [per, setPer] = useState("15");
  const [hours, setHours] = useState("72");
  const [deposit, setDeposit] = useState("20");
  const [more, setMore] = useState("5");
  const [draw, setDraw] = useState("");
  const [name, setName] = useState("Northwind Studio");
  const [formError, setFormError] = useState("");
  const openTx = useTx();
  const allowTx = useTx();
  const depositTx = useTx();
  const withdrawTx = useTx();
  const revokeTx = useTx();
  const registerTx = useTx();
  const clearTx = useTx();

  const recordQuery = useReadContract({
    address: PAYEE_DIRECTORY ?? zeroAddress,
    abi: payeeDirectoryAbi,
    functionName: "recordOf",
    args: [gate.address ?? zeroAddress],
    query: { enabled: Boolean(gate.configured && gate.address && gate.onAevum), refetchInterval: 12_000 },
  });
  const mine = recordQuery.data ? asDirectory(recordQuery.data) : null;
  const ready = gate.connected && gate.onAevum && gate.configured && PAY_PILOT && PAYEE_DIRECTORY;
  const live = Boolean(session?.open && !session.revoked && Date.now() / 1000 < session.expiresAt);
  const used = session ? session.settled + session.locked : 0n;
  const pct = session && session.cap > 0n ? Number((used * 100n) / session.cap) : 0;

  async function allow(amount: bigint) {
    if (!ready || !PAY_PILOT) return;
    setFormError("");
    await allowTx.send({ address: TUSD8, abi: erc20Abi, functionName: "approve", args: [PAY_PILOT, amount] });
  }

  async function openSession() {
    if (!ready || !PAY_PILOT) return;
    const capAmount = parseTusd(cap);
    const perAmount = parseTusd(per);
    const depositAmount = parseTusd(deposit);
    const life = Number(hours);
    if (!capAmount || capAmount === 0n || !perAmount || perAmount === 0n || depositAmount === null) {
      setFormError("Enter a cap, a per-payment cap, and a deposit of zero or more.");
      return;
    }
    if (perAmount > capAmount) {
      setFormError("The per-payment cap cannot exceed the session cap.");
      return;
    }
    if (!Number.isInteger(life) || life < 1 || life > 366 * 24) {
      setFormError("Expiry must be between 1 hour and 366 days.");
      return;
    }
    if (depositAmount > 0n && (allowance ?? 0n) < depositAmount) {
      setFormError("Allow PayPilot to take the deposit first.");
      return;
    }
    setFormError("");
    const expiresAt = BigInt(Math.floor(Date.now() / 1000) + life * 3600);
    await openTx.send({
      address: PAY_PILOT,
      abi: payPilotAbi,
      functionName: "openSession",
      args: [capAmount, perAmount, expiresAt, depositAmount],
    });
  }

  const depositAmount = parseTusd(deposit) ?? 0n;
  const needsApproval = depositAmount > 0n && (allowance ?? 0n) < depositAmount;

  return (
    <section className="panel">
      <h2>Spend session</h2>
      <p className="sub">Your cap, your clock, your revoke. The assistant cannot change these.</p>
      {session?.open ? (
        <>
          <div className="meters">
            <div className="meter-label">
              <span>Settled + locked</span>
              <span>
                {formatTusd(used)} / {formatTusd(session.cap)}
              </span>
            </div>
            <div className="meter" aria-hidden="true">
              <span style={{ width: `${Math.min(pct, 100)}%` }} />
            </div>
          </div>
          <div className="stats">
            <div className="stat">
              <b>{formatTusd(session.balance)}</b>
              <span>Free tUSD8</span>
            </div>
            <div className="stat">
              <b>{formatTusd(session.locked)}</b>
              <span>Locked escrow</span>
            </div>
            <div className="stat">
              <b>{formatRemaining(session.expiresAt, Math.floor(Date.now() / 1000))}</b>
              <span>Until {formatWhen(session.expiresAt)}</span>
            </div>
            <div className="stat">
              <b>{session.revoked ? "Revoked" : live ? "Live" : "Expired"}</b>
              <span>Per payment {formatTusd(session.perPaymentCap)}</span>
            </div>
          </div>
          {live ? (
            <div className="split">
              <label className="field">
                Add tUSD8
                <input value={more} onChange={(event) => setMore(event.target.value)} inputMode="decimal" />
              </label>
              <label className="field">
                Withdraw free
                <input value={draw} onChange={(event) => setDraw(event.target.value)} inputMode="decimal" />
              </label>
            </div>
          ) : null}
          <div className="row">
            {live ? (
              <button
                className="btn ghost"
                type="button"
                disabled={!ready || depositTx.pending}
                onClick={() => {
                  const amount = parseTusd(more);
                  if (!amount || amount === 0n || !PAY_PILOT) return;
                  void depositTx.send({ address: PAY_PILOT, abi: payPilotAbi, functionName: "deposit", args: [amount] });
                }}
              >
                Deposit
              </button>
            ) : null}
            <button
              className="btn ghost"
              type="button"
              disabled={!ready || withdrawTx.pending || !session.balance}
              onClick={() => {
                const amount = parseTusd(draw || formatTusd(session.balance));
                if (!amount || amount === 0n || !PAY_PILOT) return;
                void withdrawTx.send({ address: PAY_PILOT, abi: payPilotAbi, functionName: "withdraw", args: [amount] });
              }}
            >
              Withdraw
            </button>
            {session.open && !session.revoked ? (
              <button
                className="btn danger"
                type="button"
                disabled={!ready || revokeTx.pending}
                onClick={() => {
                  if (!PAY_PILOT) return;
                  void revokeTx.send({ address: PAY_PILOT, abi: payPilotAbi, functionName: "revoke", args: [] });
                }}
              >
                Revoke session
              </button>
            ) : null}
          </div>
          <TxNote hash={depositTx.hash} error={depositTx.error} />
          <TxNote hash={withdrawTx.hash} error={withdrawTx.error} />
          <TxNote hash={revokeTx.hash} error={revokeTx.error} />
          <p className="sub">Revoke stops new stages, approvals, and releases. Locked escrow can still be refunded to you.</p>
        </>
      ) : (
        <div className="empty"><p className="sub" style={{ margin: 0 }}>No live session yet. Set a cap, a per-payment limit, and an expiry, then open a session before the assistant can record an invoice.</p></div>
      )}

      {!session?.open || session.revoked || (session && Date.now() / 1000 >= session.expiresAt) ? (
        session && session.locked > 0n ? (
          <p className="sub">Refund the locked escrow before opening another session.</p>
        ) : (
          <>
            <div className="split">
              <label className="field">
                Spend cap
                <input value={cap} onChange={(event) => setCap(event.target.value)} inputMode="decimal" />
              </label>
              <label className="field">
                Per payment
                <input value={per} onChange={(event) => setPer(event.target.value)} inputMode="decimal" />
              </label>
            </div>
            <div className="split">
              <label className="field">
                Expires in hours
                <input value={hours} onChange={(event) => setHours(event.target.value)} inputMode="numeric" />
              </label>
              <label className="field">
                Deposit
                <input value={deposit} onChange={(event) => setDeposit(event.target.value)} inputMode="decimal" />
              </label>
            </div>
            {formError ? <p className="sub">{formError}</p> : null}
            <div className="row">
              {needsApproval ? (
                <button className="btn ghost" type="button" disabled={!ready || allowTx.pending} onClick={() => void allow(depositAmount)}>
                  Allow {formatTusd(depositAmount)} tUSD8
                </button>
              ) : null}
              <button className="btn primary" type="button" disabled={!ready || openTx.pending} onClick={() => void openSession()}>
                Open session
              </button>
            </div>
            <TxNote hash={allowTx.hash} error={allowTx.error} />
            <TxNote hash={openTx.hash} error={openTx.error} />
          </>
        )
      ) : null}

      <h2 style={{ marginTop: 18, fontSize: 22 }}>This wallet as payee</h2>
      <p className="sub">
        {mine?.active ? `Registered as “${mine.name}”.` : "Not registered. A payer can only stage this exact name."} Wallet tUSD8{" "}
        {walletBalance !== undefined ? formatTusd(walletBalance) : "—"}.
      </p>
      <label className="field">
        Display name
        <input value={name} onChange={(event) => setName(event.target.value)} maxLength={64} />
      </label>
      <div className="row">
        <button
          className="btn ghost"
          type="button"
          disabled={!ready || registerTx.pending || name.trim().length === 0}
          onClick={() => {
            if (!PAYEE_DIRECTORY) return;
            void registerTx.send({
              address: PAYEE_DIRECTORY,
              abi: payeeDirectoryAbi,
              functionName: "register",
              args: [name.trim()],
            });
          }}
        >
          Register name
        </button>
        <button
          className="btn ghost"
          type="button"
          disabled={!ready || !mine?.active || clearTx.pending}
          onClick={() => {
            if (!PAYEE_DIRECTORY) return;
            void clearTx.send({ address: PAYEE_DIRECTORY, abi: payeeDirectoryAbi, functionName: "clear", args: [] });
          }}
        >
          Clear name
        </button>
      </div>
      <TxNote hash={registerTx.hash} error={registerTx.error} />
      <TxNote hash={clearTx.hash} error={clearTx.error} />
    </section>
  );
}
