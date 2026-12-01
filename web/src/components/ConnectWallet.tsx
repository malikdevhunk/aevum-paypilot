"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { useConnect, useDisconnect } from "wagmi";
import { shortAddr } from "../lib/format";

const SITE_HOST = "paypilot-buq.pages.dev";
const METAMASK_DAPP = `https://metamask.app.link/dapp/${SITE_HOST}/`;

type Props = {
  address?: `0x${string}`;
  onAevum: boolean;
  switching: boolean;
  onSwitch: () => void;
};

export function ConnectWallet({ address, onAevum, switching, onSwitch }: Props) {
  const { connect, connectors, isPending, error, reset } = useConnect();
  const { disconnect } = useDisconnect();
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const titleId = useId();
  const injected = connectors.find((c) => c.id === "injected" || c.type === "injected");
  const walletConnect = connectors.find((c) => c.id === "walletConnect" || c.type === "walletConnect");
  const hasInjectedProvider = useMemo(() => {
    if (typeof window === "undefined") return false;
    return Boolean((window as Window & { ethereum?: unknown }).ethereum);
  }, []);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  if (address) {
    return (
      <>
        <button className="btn ghost tight" type="button" onClick={() => disconnect()}>
          {shortAddr(address)} · Disconnect
        </button>
        {!onAevum ? (
          <button className="btn danger tight" type="button" disabled={switching} onClick={onSwitch}>
            Switch to Aevum
          </button>
        ) : null}
      </>
    );
  }

  const sheet =
    open && mounted
      ? createPortal(
          <>
            <button
              className="connect-backdrop"
              type="button"
              aria-label="Close connect options"
              onClick={() => setOpen(false)}
            />
            <div className="connect-sheet" role="dialog" aria-modal="true" aria-labelledby={titleId}>
              <p id={titleId}>
                Connect a wallet to open a spend session and approve payments. The assistant cannot press these
                buttons.
              </p>
              {injected ? (
                <button
                  className="btn primary"
                  type="button"
                  disabled={isPending || !hasInjectedProvider}
                  onClick={() => connect({ connector: injected })}
                >
                  {hasInjectedProvider ? "Browser wallet" : "No browser wallet detected"}
                </button>
              ) : null}
              {walletConnect ? (
                <button
                  className="btn ghost"
                  type="button"
                  disabled={isPending}
                  onClick={() => connect({ connector: walletConnect })}
                >
                  WalletConnect
                </button>
              ) : null}
              <a className="btn ghost" href={METAMASK_DAPP}>
                Open in MetaMask
              </a>
              <p>
                On a phone, open this site in your wallet&apos;s in-app browser. Current page: {SITE_HOST}
              </p>
              {error ? (
                <p role="alert">
                  {error.message.slice(0, 180)}{" "}
                  <button className="btn ghost tight" type="button" onClick={() => reset()}>
                    Dismiss
                  </button>
                </p>
              ) : null}
              <button className="btn ghost tight" type="button" onClick={() => setOpen(false)}>
                Close
              </button>
            </div>
          </>,
          document.body,
        )
      : null;

  return (
    <div className="connect-wrap">
      <button
        className="btn primary tight"
        type="button"
        aria-haspopup="dialog"
        aria-expanded={open}
        disabled={isPending}
        onClick={() => {
          if (hasInjectedProvider && injected) {
            connect({ connector: injected });
            return;
          }
          setOpen(true);
        }}
      >
        {isPending ? "Connecting…" : "Connect wallet"}
      </button>
      {sheet}
    </div>
  );
}
