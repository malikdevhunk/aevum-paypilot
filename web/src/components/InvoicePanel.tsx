"use client";

import { useMemo, useState } from "react";
import { zeroAddress } from "viem";
import { useReadContract } from "wagmi";
import {
  SAMPLE_ESCROW,
  SAMPLE_SUBSCRIPTION,
  advise,
  parseInvoice,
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

export function InvoicePanel({ gate, session }: { gate: Gate; session: SessionSnapshot | null }) {
  const [text, setText] = useState(SAMPLE_ESCROW);
  const parsed = useMemo(() => parseInvoice(text), [text]);
  const payee = parsed.ok ? parsed.invoice.payee : undefined;
  const stageTx = useTx();

  const directoryQuery = useReadContract({
    address: PAYEE_DIRECTORY ?? zeroAddress,
    abi: payeeDirectoryAbi,
    functionName: "recordOf",
    args: [payee ?? zeroAddress],
    query: { enabled: Boolean(gate.configured && gate.onAevum && payee), refetchInterval: 12_000 },
  });

  const directoryState = !gate.configured
    ? "hidden"
    : directoryQuery.isError
      ? "error"
      : directoryQuery.isSuccess
        ? "ready"
        : payee
          ? "loading"
          : "hidden";
  const directory = directoryQuery.data ? asDirectory(directoryQuery.data) : null;
  const wallet = !gate.connected ? "disconnected" : gate.onAevum ? "ready" : "wrong-chain";
  const advice = advise({
    parsed,
    configured: gate.configured,
    now: Math.floor(Date.now() / 1000),
    wallet,
    directoryState,
    directory,
    session,
  });

  return (
    <section className="card">
      <h2>Staging desk</h2>
      <p className="sub">The assistant reads the invoice and prepares one stage. It has no settle button.</p>
      <div className="row">
        <button className="btn ghost" type="button" onClick={() => setText(SAMPLE_ESCROW)}>
          Escrow sample
        </button>
        <button className="btn ghost" type="button" onClick={() => setText(SAMPLE_SUBSCRIPTION)}>
          Subscription sample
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
        Invoice
        <textarea value={text} onChange={(event) => setText(event.target.value)} spellCheck={false} />
      </label>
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
        disabled={!advice.canStage || stageTx.pending || !PAY_PILOT || !parsed.ok}
        onClick={() => {
          if (!parsed.ok || !PAY_PILOT) return;
          void stageTx.send({
            address: PAY_PILOT,
            abi: payPilotAbi,
            functionName: "stage",
            args: stageArgs(parsed.invoice),
          });
        }}
      >
        {stageTx.pending ? "Waiting for the wallet…" : "Record staged invoice"}
      </button>
      <TxNote hash={stageTx.hash} error={stageTx.error} />
    </section>
  );
}
