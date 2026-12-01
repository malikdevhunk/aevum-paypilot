import { Desk } from "../components/Desk";
import { ThemeToggle } from "../components/ThemeToggle";
import { PAY_PILOT, PAYEE_DIRECTORY, TUSD8, contractsConfigured } from "../lib/deployment";
import { addressUrl, faucetUrl } from "../lib/chain";

export default function Page() {
  return (
    <main className="shell">
      <div className="topbar">
        <p className="eyebrow" style={{ margin: 0 }}>Aevum testnet · chain 44005 · tUSD8 only</p>
        <ThemeToggle />
      </div>
      <header className="hero">
        <div>
          <div className="brand">
            <svg className="mark" viewBox="0 0 46 46" aria-hidden="true">
              <rect width="46" height="46" rx="14" fill="#1a2118" stroke="rgba(227,154,74,0.7)" />
              <path d="M23 9 35 29H11Z" fill="#e39a4a" />
              <rect x="20.5" y="32" width="5" height="5" rx="1" fill="#f4ecdf" />
            </svg>
            <h1>
              Pay<em>Pilot</em>
            </h1>
          </div>
          <p className="lede">
            Type a payment in plain English, or paste an invoice. The assistant checks the payee, the spend cap,
            and the clock, then asks your wallet to record a staged payment. tUSD8 moves only when you approve.
            Escrow pays on a second approval. Revoke stops both.
          </p>
        </div>
        <ol className="steps">
          <li>
            <b>01</b>
            <span>Register the payee name. The directory is local, not ERC-8004.</span>
          </li>
          <li>
            <b>02</b>
            <span>Open a session with a cap, a per-payment limit, and an expiry.</span>
          </li>
          <li>
            <b>03</b>
            <span>Stage the invoice. That transaction does not transfer tUSD8.</span>
          </li>
          <li>
            <b>04</b>
            <span>Approve the subscription, or lock and then release the escrow.</span>
          </li>
        </ol>
      </header>
      <Desk />
      <footer className="footer">
        <p>
          Test tokens only. PayPilot is a prototype for the Aevum Builder Challenge, not a mainnet product and not a
          custodian. Accounts are ECDSA. The payee check is <code>PayeeDirectory</code> (
          <code>local-confirmation-of-payee</code>
          ). QDay&apos;s ERC-8004 registry is still in internal testing and is not used here. Gas comes from the{" "}
          <a href={faucetUrl} target="_blank" rel="noreferrer">
            Aevum faucet
          </a>
          . tUSD8 is{" "}
          <a href={addressUrl(TUSD8)} target="_blank" rel="noreferrer">
            {TUSD8}
          </a>
          .
        </p>
        <p>
          {contractsConfigured && PAY_PILOT && PAYEE_DIRECTORY ? (
            <>
              PayPilot{" "}
              <a href={addressUrl(PAY_PILOT)} target="_blank" rel="noreferrer">
                {PAY_PILOT}
              </a>
              . Directory{" "}
              <a href={addressUrl(PAYEE_DIRECTORY)} target="_blank" rel="noreferrer">
                {PAYEE_DIRECTORY}
              </a>
              .
            </>
          ) : (
            <>No Aevum deployment is configured in this build. Local tests still cover the payment flow.</>
          )}
        </p>
      </footer>
    </main>
  );
}
