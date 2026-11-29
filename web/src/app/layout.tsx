import type { Metadata } from "next";
import type { ReactNode } from "react";
import "@fontsource/fraunces/500.css";
import "@fontsource/fraunces/600.css";
import "@fontsource/fraunces/500-italic.css";
import "@fontsource/outfit/400.css";
import "@fontsource/outfit/500.css";
import "@fontsource/outfit/600.css";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "PayPilot — tUSD8 approvals on Aevum testnet",
  description:
    "An assistant stages tUSD8 subscription and escrow payments. Funds move only after an explicit wallet approval. Aevum testnet only.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
