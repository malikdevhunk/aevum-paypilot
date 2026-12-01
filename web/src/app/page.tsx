import { Desk } from "../components/Desk";
import { TUSD8, PAY_PILOT, PAYEE_DIRECTORY, contractsConfigured } from "../lib/deployment";
import { addressUrl, faucetUrl } from "../lib/chain";

export default function Page() {
  return (
    <div className="shell">
      <a className="skip" href="#main">
        Skip to the main content
      </a>
      <Desk />
      <footer className="footer">
        <nav aria-label="Footer">
          <a href="https://github.com/malikdevhunk/aevum-paypilot">GitHub</a>
          <a href="https://github.com/malikdevhunk">malikdevhunk</a>
          <a href="/privacy/">Privacy</a>
          <a href={faucetUrl} target="_blank" rel="noreferrer">
            Aevum faucet
          </a>
          <a href={addressUrl(TUSD8)} target="_blank" rel="noreferrer">
            tUSD8 contract
          </a>
        </nav>
        <p>
          PayPilot is a testnet prototype for the Aevum Builder Challenge. It is not a mainnet product and not a
          custodian. Only official tUSD8 on QDay Aevum (chain 44005) is used. Accounts are ECDSA. The payee check is a
          local directory, not ERC-8004. tUSD8 is <code>{TUSD8}</code>.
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
    </div>
  );
}
