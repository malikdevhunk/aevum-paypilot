"use client";

import { useState } from "react";

const STEPS = [
  {
    key: "01",
    title: "Write the request",
    short: "An invoice or a subscription, in plain English.",
    body: "A freelancer or a small studio sends a bill — a milestone invoice, or a monthly seat. You type it the way you would say it: who, how much, and whether it should lock in escrow or pay as a subscription.",
  },
  {
    key: "02",
    title: "The agent stages",
    short: "It prepares a payment. It cannot send tUSD8.",
    body: "The assistant checks the payee name, the session cap, and the clock. It records a stage, or asks you to. Staging does not move tokens. There is no settle button on the agent.",
  },
  {
    key: "03",
    title: "You approve",
    short: "A separate clearance. Only your wallet can do this.",
    body: "Subscriptions pay on this approval. Escrow only locks the funds inside PayPilot. The payee still has nothing. You can reject the stage, or revoke the whole session.",
  },
  {
    key: "04",
    title: "Funds move",
    short: "Release pays the invoice. The explorer is the receipt.",
    body: "For escrow, a second approval releases tUSD8 to the payee and emits a Receipt event. After revoke or expiry, you can still refund a lock to yourself. The cap still applies on every approval.",
  },
];

export function FlowStory() {
  const [step, setStep] = useState(0);
  const current = STEPS[step];

  return (
    <section aria-labelledby="flow-heading">
      <h2 id="flow-heading" className="visually-hidden">
        How PayPilot clears a payment
      </h2>
      <ol className="flow">
        {STEPS.map((item, index) => (
          <li key={item.key}>
            <button
              type="button"
              className={index === step ? "flow-step on" : "flow-step"}
              aria-current={index === step ? "step" : undefined}
              onClick={() => setStep(index)}
            >
              <b>{item.key}</b>
              <strong>{item.title}</strong>
              <p>{item.short}</p>
            </button>
          </li>
        ))}
      </ol>
      <div className="flow-copy" aria-live="polite">
        <strong>{current.title}.</strong> {current.body}
      </div>
    </section>
  );
}
