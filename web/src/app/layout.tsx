import type { Metadata } from "next";
import type { ReactNode } from "react";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL("https://paypilot-buq.pages.dev"),
  title: "PayPilot — approve tUSD8 invoices the assistant cannot pay",
  description:
    "A clearance desk for freelancer and small-business tUSD8 invoices and subscriptions on QDay Aevum testnet. The assistant stages the payment. Funds move only after you approve, inside an on-chain spend cap.",
  openGraph: {
    title: "PayPilot — approve tUSD8 invoices the assistant cannot pay",
    description:
      "Type an invoice in plain English. The assistant stages it. You approve. tUSD8 moves only then, and only inside your cap.",
    url: "https://paypilot-buq.pages.dev/",
    siteName: "PayPilot",
    type: "website",
  },
  robots: { index: true, follow: true },
};

const THEME_SCRIPT = `try{var t=new URLSearchParams(location.search).get("theme")||localStorage.getItem("paypilot-theme");if(t!=="light"&&t!=="dark"){t="light"}document.documentElement.dataset.theme=t}catch(e){document.documentElement.dataset.theme="light"}`;

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} suppressHydrationWarning>
      <head>
        <meta name="theme-color" content="#F4F7FB" />
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
