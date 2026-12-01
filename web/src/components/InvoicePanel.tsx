"use client";

import { useMemo, useState } from "react";
import { zeroAddress } from "viem";
import { useReadContract } from "wagmi";
import {
  SAMPLE_ESCROW,
  SAMPLE_NL_ESCROW,
  SAMPLE_NL_SUBSCRIPTION,
  SAMPLE_SUBSCRIPTION,
  advise,
  formatInvoice,
  parseIntent,
  stageArgs,
  withAddress,
  type SessionSnapshot,
} from "../lib/assistant";
import { formatTusd } from "../lib/format";
import { PAY_PILOT, PAYEE_DIRECTORY } from "../lib/deployment";
import { payPilotAbi } from "../lib/payPilotAbi";
import { payeeDirectoryAbi } from "../lib/payeeDirectoryAbi";
import { asDirectory } from "../lib/read";
import { useTx } from "../lib/useTx";
import type { Gate } from "./gate";
import { TxNote } from "./TxNote";

const TAG: Record<"ok" | "warn" | "block" | "note", string> = {
  ok: "OK",
  warn: "Wait",
  block: "Stop",
  note: "Note",
};

export function InvoicePanel({
  gate,
  session,
  preview,
}: {
  gate: Gate;
  session: SessionSnapshot | null;
  preview?: boolean;
}) {
  const [text, setText] = useState(SAMPLE_NL_ESCROW);
  const [showRaw, setShowRaw] = useState(false);
  const [agentNote, setAgentNote] = useState<string | null>(null);
  const parsed = useMemo(() => parseIntent(text), [text]);
  const payee = parsed.ok ? parsed.invoice.payee : undefined;
  const stageTx = useTx();

  const directoryQuery = useReadContract({
    address: PAYEE_DIRECTORY ?? zeroAddress,
    abi: payeeDirectoryAbi,
    functionName: "recordOf",
    args: [payee ?? zeroAddress],
    query: { enabled: Boolean(!preview && gate.configured && gate.onAevum && payee), refetchInterval: 12_000 },
  });

  const directoryState = preview
    ? "ready"
    : !gate.configured
      ? "hidden"
      : directoryQuery.isError
        ? "error"
        : directoryQuery.isSuccess
          ? "ready"
          : payee
            ? "loading"
            : "hidden";
  const directory = preview
    ? parsed.ok
      ? { active: true, name: parsed.invoice.payeeName }
      : { active: false, name: "" }
    : directoryQuery.data
      ? asDirectory(directoryQuery.data)
      : null;
  const wallet = preview ? "ready" : !gate.connected ? "disconnected" : gate.onAevum ? "ready" : "wrong-chain";
  const advice = advise({
    parsed,
    configured: preview ? true : gate.configured,
    now: Math.floor(Date.now() / 1000),
    wallet,
    directoryState,
    directory,
    session,
  });

  async function tidyWithAgent() {
    setAgentNote(null);
    try {
      const response = await fetch("/api/intent", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ text }),
      });
      if (response.ok) {
        const data = (await response.json()) as { invoiceText?: string; ok?: boolean };
        if (data.invoiceText) {
          setText(data.invoiceText);
          setShowRaw(true);
          setAgentNote("The agent backend cleaned this into a staged invoice. It still cannot send tUSD8.");
          return;
        }
      }
    } catch {
      /* fall through to the local parser */
    }
    if (parsed.ok) {
      setText(formatInvoice(parsed.invoice));
      setShowRaw(true);
      setAgentNote("The local assistant cleaned this into a staged invoice. The network agent was not reachable.");
    } else {
      setAgentNote("The assistant could not read this yet. Add a payee, a 0x address, an amount, and escrow or subscription.");
    }
  }

  return (
    <section className="panel">
      <h2>Write the request</h2>
      <p className="sub">
        Type a payment in plain English. The assistant prepares one staged invoice. It has no settle button, and tUSD8
        does not move until you approve.
      </p>
      <div className="row">
        <button className="btn ghost" type="button" onClick={() => setText(SAMPLE_NL_ESCROW)}>
          Escrow in English
        </button>
        <button className="btn ghost" type="button" onClick={() => setText(SAMPLE_NL_SUBSCRIPTION)}>
          Subscription in English
        </button>
        <button className="btn ghost" type="button" onClick={() => setText(SAMPLE_ESCROW)}>
          Structured escrow
        </button>
        <button className="btn ghost" type="button" onClick={() => setText(SAMPLE_SUBSCRIPTION)}>
          Structured subscription
        </button>
        <button
          className="btn ghost"
          type="button"
          disabled={!gate.address}
          onClick={() => gate.address && setText(withAddress(text, gate.address))}
        >
          Use my address
        </button>
      </div>
      <label className="field">
        What should PayPilot stage?
        <textarea
          value={text}
          onChange={(event) => setText(event.target.value)}
          spellCheck={false}
          placeholder="Pay 12.50 tUSD8 to Northwind Studio at 0x… for Milestone 1 as escrow"
        />
      </label>
      <div className="row">
        <button className="btn ghost" type="button" onClick={() => void tidyWithAgent()}>
          Clean up with the agent
        </button>
        <button className="btn ghost" type="button" onClick={() => setShowRaw((value) => !value)}>
          {showRaw ? "Hide structured invoice" : "Show structured invoice"}
        </button>
      </div>
      {agentNote ? <p className="sub">{agentNote}</p> : null}
      {showRaw && parsed.ok ? (
        <pre className="invoice-preview">{formatInvoice(parsed.invoice)}</pre>
      ) : null}
      <ul className="lines">
        {advice.lines.map((line) => (
          <li key={line.text} className={`tone-${line.tone}`}>
            <span className="tag">{TAG[line.tone]}</span>
            <span>{line.text}</span>
          </li>
        ))}
      </ul>
      {parsed.ok ? (
        <p className="sub">
          {parsed.invoice.mode} · {formatTusd(parsed.invoice.amount)} tUSD8 · {parsed.invoice.payee}
        </p>
      ) : null}
      <button
        className="btn primary big"
        type="button"
        disabled={preview || !advice.canStage || stageTx.pending || !PAY_PILOT || !parsed.ok}
        onClick={() => {
          if (preview || !parsed.ok || !PAY_PILOT) return;
          void stageTx.send({
            address: PAY_PILOT,
            abi: payPilotAbi,
            functionName: "stage",
            args: stageArgs(parsed.invoice),
          });
        }}
      >
        {preview
          ? "Preview only — staging stays off-chain"
          : stageTx.pending
            ? "Waiting for the wallet…"
            : "Record staged invoice"}
      </button>
      <TxNote hash={stageTx.hash} error={stageTx.error} />
    </section>
  );
}
