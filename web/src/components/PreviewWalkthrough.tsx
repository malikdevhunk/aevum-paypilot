"use client";

import { useState } from "react";

const STEPS = [
  {
    title: "The assistant reads the request",
    body: "“Pay 12.50 tUSD8 to Northwind Studio for Milestone 1 as escrow.” The name, the 0x address, the amount, and the mode are checked against the directory and the spend cap. Nothing is signed yet.",
  },
  {
    title: "Stage — no tUSD8 moves",
    body: "Your wallet records PayPilot.stage. The explorer would show a Staged event. The studio’s tUSD8 balance is still unchanged. The assistant cannot take this step for you unless you have set it as a staging-only agent, and even then it cannot pay.",
  },
  {
    title: "Approve lock",
    body: "A second wallet signature moves 12.50 tUSD8 from your free session balance into escrow inside PayPilot. The payee still has nothing. You can refund after a revoke or after the session expires.",
  },
  {
    title: "Release — this is the receipt",
    body: "A third signature transfers tUSD8 to the payee and emits Receipt, which is the explorer-visible proof. Revoke would have blocked this step. This walkthrough is a preview. It is not an on-chain transaction.",
  },
];

export function PreviewWalkthrough() {
  const [step, setStep] = useState(0);
  const current = STEPS[step];

  return (
    <section className="card preview-card" aria-label="Preview walkthrough">
      <p className="eyebrow">Preview · not on-chain</p>
      <h2>See the escrow path</h2>
      <p className="sub">
        Judges and first-time users can walk the flow without faucet gas. Live settlement still needs Aevum testnet,
        tQDAY, and tUSD8.
      </p>
      <ol className="preview-steps">
        {STEPS.map((item, index) => (
          <li key={item.title}>
            <button
              type="button"
              className={index === step ? "on" : undefined}
              onClick={() => setStep(index)}
            >
              <b>0{index + 1}</b> {item.title}
            </button>
          </li>
        ))}
      </ol>
      <div className="preview-pane">
        <h3>{current.title}</h3>
        <p>{current.body}</p>
        {step === 3 ? (
          <p className="pill settled">Preview receipt · 12.50 tUSD8 · Receipt event</p>
        ) : step === 2 ? (
          <p className="pill locked">Preview lock · 12.50 tUSD8 held in PayPilot</p>
        ) : step === 1 ? (
          <p className="pill staged">Preview stage · balances unchanged</p>
        ) : (
          <p className="pill">Assistant check · cap and payee name</p>
        )}
      </div>
      <div className="row">
        <button className="btn ghost" type="button" disabled={step === 0} onClick={() => setStep((s) => s - 1)}>
          Back
        </button>
        <button
          className="btn primary"
          type="button"
          disabled={step === STEPS.length - 1}
          onClick={() => setStep((s) => s + 1)}
        >
          Next step
        </button>
      </div>
    </section>
  );
}
