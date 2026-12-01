import type { Metadata } from "next";
import Link from "next/link";

export const metadata: Metadata = {
  title: "Privacy — PayPilot",
  description: "How the PayPilot testnet demo handles data. No mainnet custody. No sale of personal data.",
};

export default function PrivacyPage() {
  return (
    <main className="shell" style={{ paddingTop: "2rem", maxWidth: "42rem" }}>
      <p className="kicker">
        <Link href="/">PayPilot</Link>
      </p>
      <h1>Privacy</h1>
      <p className="lede">
        PayPilot is a public testnet demo. It does not ask for a name, email, or phone number, and it does not custody
        anyone’s funds beyond the session a payer opens on QDay Aevum testnet.
      </p>
      <h2>What stays in your browser</h2>
      <p>
        Wallet connection uses a browser wallet you already control. Theme preference and a local cache of payment
        receipt hashes may be stored in localStorage. Clearing site data removes them.
      </p>
      <h2>What goes on-chain</h2>
      <p>
        Staged invoices, approvals, releases, and the payee directory are public on Aevum testnet. They use test tokens
        only. Do not send mainnet funds or personal data in memos.
      </p>
      <h2>The agent API</h2>
      <p>
        The <code>/api/intent</code> endpoint reads the payment text you submit so it can parse an invoice. It does not
        store that text as an account, and it cannot move tUSD8. Do not paste secrets, seed phrases, or private keys.
      </p>
      <p>
        Questions: use the{" "}
        <a href="https://github.com/malikdevhunk/aevum-paypilot/issues">GitHub repository</a>. Location: India.
      </p>
    </main>
  );
}
