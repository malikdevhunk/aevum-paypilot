"use client";

import { useEffect, useMemo, useState } from "react";
import { zeroAddress } from "viem";
import { usePublicClient, useReadContract, useReadContracts } from "wagmi";
import { txUrl } from "../lib/chain";
import { DEPLOY_BLOCK, PAY_PILOT, PAYEE_DIRECTORY } from "../lib/deployment";
import { formatTusd, shortAddr } from "../lib/format";
import { receiptTxByRequest } from "../lib/logs";
import { rememberReceipt, rememberedReceipts } from "../lib/memory";
import { payPilotAbi } from "../lib/payPilotAbi";
import { payeeDirectoryAbi } from "../lib/payeeDirectoryAbi";
import { STATUS_LABEL, asDirectory, asRequest, type RequestView } from "../lib/read";
import type { SessionSnapshot } from "../lib/assistant";
import { useTx } from "../lib/useTx";
import type { Gate } from "./gate";
import { TxNote } from "./TxNote";

function pillClass(status: number): string {
  if (status === 1) return "pill staged";
  if (status === 2) return "pill locked";
  if (status === 3) return "pill settled";
  if (status === 4 || status === 5) return "pill bad";
  return "pill";
}

export function ApprovalPanel({ gate, session }: { gate: Gate; session: SessionSnapshot | null }) {
  const enabled = Boolean(gate.configured && gate.address && gate.onAevum && PAY_PILOT);
  const idsQuery = useReadContract({
    address: PAY_PILOT ?? zeroAddress,
    abi: payPilotAbi,
    functionName: "requestIdsOf",
    args: [gate.address ?? zeroAddress],
    query: { enabled, refetchInterval: 12_000 },
  });
  const ids = useMemo(() => (idsQuery.data ? [...idsQuery.data] : []), [idsQuery.data]);
  const detailQuery = useReadContracts({
    contracts: ids.map((id) => ({
      address: PAY_PILOT ?? zeroAddress,
      abi: payPilotAbi,
      functionName: "requestOf" as const,
      args: [id] as const,
    })),
    query: { enabled: enabled && ids.length > 0, refetchInterval: 12_000 },
  });
  const requests = useMemo(() => {
    return ids.flatMap((id, index) => {
      const row = detailQuery.data?.[index];
      if (!row || row.status !== "success") return [];
      const view = asRequest(id, row.result);
      return view ? [view] : [];
    });
  }, [ids, detailQuery.data]);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const selected = requests.find((request) => request.id.toString() === selectedId) ?? requests.at(-1) ?? null;
  const [receipts, setReceipts] = useState<Record<string, string>>({});
  const client = usePublicClient();
  const approveTx = useTx();
  const releaseTx = useTx();
  const refundTx = useTx();
  const rejectTx = useTx();

  useEffect(() => {
    setReceipts(rememberedReceipts());
  }, []);

  useEffect(() => {
    if (!client || !PAY_PILOT || DEPLOY_BLOCK === 0n) return;
    let cancel = false;
    void receiptTxByRequest(client, PAY_PILOT, DEPLOY_BLOCK)
      .then((found) => {
        if (!cancel) setReceipts((current) => ({ ...found, ...current }));
      })
      .catch(() => undefined);
    return () => {
      cancel = true;
    };
  }, [client, requests.length]);

  useEffect(() => {
    const hash = approveTx.hash;
    if (hash && selected && !approveTx.pending && !approveTx.error && selected.mode === 0) {
      rememberReceipt(selected.id.toString(), hash);
      setReceipts((current) => ({ ...current, [selected.id.toString()]: hash }));
    }
  }, [approveTx.hash, approveTx.pending, approveTx.error, selected]);

  useEffect(() => {
    const hash = releaseTx.hash;
    if (hash && selected && !releaseTx.pending && !releaseTx.error) {
      rememberReceipt(selected.id.toString(), hash);
      setReceipts((current) => ({ ...current, [selected.id.toString()]: hash }));
    }
  }, [releaseTx.hash, releaseTx.pending, releaseTx.error, selected]);

  const directoryQuery = useReadContract({
    address: PAYEE_DIRECTORY ?? zeroAddress,
    abi: payeeDirectoryAbi,
    functionName: "recordOf",
    args: [selected?.payee ?? zeroAddress],
    query: { enabled: Boolean(gate.configured && selected && gate.onAevum) },
  });
  const directory = directoryQuery.data ? asDirectory(directoryQuery.data) : null;
  const nameMatches = Boolean(directory?.active && selected && directory.name === selected.payeeName);
  const now = Math.floor(Date.now() / 1000);
  const live = Boolean(session?.open && !session.revoked && now < session.expiresAt);
  const canAct = Boolean(gate.connected && gate.onAevum && gate.configured && PAY_PILOT);

  return (
    <section className="card human">
      <h2>Human approval</h2>
      <p className="sub">This panel is the only place a payee can be paid. The assistant cannot press these buttons.</p>
      {selected ? (
        <RequestCard
          request={selected}
          nameMatches={nameMatches}
          directoryName={directory?.active ? directory.name : null}
          live={live}
          canAct={canAct}
          receipt={receipts[selected.id.toString()]}
          approveTx={approveTx}
          releaseTx={releaseTx}
          refundTx={refundTx}
          rejectTx={rejectTx}
        />
      ) : (
        <ol className="steps">
          <li>
            <b>1</b>
            <span>Stage an invoice. It will show up here as Staged.</span>
          </li>
          <li>
            <b>2</b>
            <span>Subscription: approve and pay. Escrow: approve the lock, then release.</span>
          </li>
          <li>
            <b>3</b>
            <span>The payment receipt is the explorer transaction for the transfer.</span>
          </li>
        </ol>
      )}
      {requests.length > 0 ? (
        <div className="request-list">
          {[...requests].reverse().map((request) => (
            <button
              key={request.id.toString()}
              type="button"
              className={selected?.id === request.id ? "on" : ""}
              onClick={() => setSelectedId(request.id.toString())}
            >
              <span className={pillClass(request.status)}>{STATUS_LABEL[request.status] ?? "Unknown"}</span> #{request.id.toString()}{" "}
              {request.mode === 0 ? "Subscription" : "Escrow"} {formatTusd(request.amount)}
              <small>
                {request.payeeName} · {shortAddr(request.payee)}
              </small>
            </button>
          ))}
        </div>
      ) : (
        <p className="sub">No staged invoices for this wallet yet.</p>
      )}
    </section>
  );
}

function RequestCard({
  request,
  nameMatches,
  directoryName,
  live,
  canAct,
  receipt,
  approveTx,
  releaseTx,
  refundTx,
  rejectTx,
}: {
  request: RequestView;
  nameMatches: boolean;
  directoryName: string | null;
  live: boolean;
  canAct: boolean;
  receipt?: string;
  approveTx: ReturnType<typeof useTx>;
  releaseTx: ReturnType<typeof useTx>;
  refundTx: ReturnType<typeof useTx>;
  rejectTx: ReturnType<typeof useTx>;
}) {
  const escrow = request.mode === 1;
  return (
    <div>
      <p>
        <span className={pillClass(request.status)}>{STATUS_LABEL[request.status]}</span>{" "}
        {escrow ? "Escrow" : "Subscription"} of <b>{formatTusd(request.amount)} tUSD8</b>
      </p>
      <p className="sub">
        {request.payeeName} · {request.payee}
        <br />
        {request.memo || "No memo"}
        <br />
        {nameMatches
          ? "Directory still matches this name."
          : `Directory ${directoryName ? `says “${directoryName}”` : "has no active name"}. Release will revert until it matches. Refund still works.`}
      </p>
      {request.status === 1 ? (
        <div className="row">
          <button
            className="btn primary big"
            type="button"
            disabled={!canAct || !live || !nameMatches || approveTx.pending}
            onClick={() => {
              if (!PAY_PILOT) return;
              void approveTx.send({ address: PAY_PILOT, abi: payPilotAbi, functionName: "approve", args: [request.id] });
            }}
          >
            {escrow ? "Approve lock" : "Approve and pay"}
          </button>
          <button
            className="btn ghost"
            type="button"
            disabled={!canAct || rejectTx.pending}
            onClick={() => {
              if (!PAY_PILOT) return;
              void rejectTx.send({ address: PAY_PILOT, abi: payPilotAbi, functionName: "reject", args: [request.id] });
            }}
          >
            Reject
          </button>
        </div>
      ) : null}
      {request.status === 1 ? (
        <p className="sub">
          {escrow
            ? "Approve lock moves tUSD8 into escrow inside PayPilot. The payee is not paid yet."
            : "Approve and pay transfers tUSD8 to the payee. That is the payment."}
        </p>
      ) : null}
      {request.status === 2 ? (
        <div className="row">
          <button
            className="btn primary"
            type="button"
            disabled={!canAct || !live || !nameMatches || releaseTx.pending}
            onClick={() => {
              if (!PAY_PILOT) return;
              void releaseTx.send({ address: PAY_PILOT, abi: payPilotAbi, functionName: "release", args: [request.id] });
            }}
          >
            Release to payee
          </button>
          <button
            className="btn ghost"
            type="button"
            disabled={!canAct || refundTx.pending}
            onClick={() => {
              if (!PAY_PILOT) return;
              void refundTx.send({ address: PAY_PILOT, abi: payPilotAbi, functionName: "refund", args: [request.id] });
            }}
          >
            Refund to session
          </button>
        </div>
      ) : null}
      {request.status === 2 ? (
        <p className="sub">Release is the transfer. Refund returns the lock to your free balance, including after revoke or expiry.</p>
      ) : null}
      <TxNote hash={approveTx.hash} error={approveTx.error} />
      <TxNote hash={releaseTx.hash} error={releaseTx.error} />
      <TxNote hash={refundTx.hash} error={refundTx.error} />
      <TxNote hash={rejectTx.hash} error={rejectTx.error} />
      {receipt ? (
        <p>
          <a href={txUrl(receipt)} target="_blank" rel="noreferrer">
            Explorer receipt
          </a>
        </p>
      ) : null}
    </div>
  );
}
