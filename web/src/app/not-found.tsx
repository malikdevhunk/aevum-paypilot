import Link from "next/link";

export default function NotFound() {
  return (
    <main className="shell" style={{ paddingTop: "4rem" }}>
      <p className="kicker">404</p>
      <h1>That page is not on the desk.</h1>
      <p className="lede">The demo lives on the home page. No other app routes are published.</p>
      <p>
        <Link href="/" className="btn primary" style={{ display: "inline-flex", textDecoration: "none" }}>
          Back to PayPilot
        </Link>
      </p>
    </main>
  );
}
