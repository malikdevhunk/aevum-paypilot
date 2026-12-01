const REASONS: Record<string, string> = {
  CapExceeded: "This amount is above the session cap or the per-payment cap.",
  PayeeNotConfirmed: "The payee directory does not confirm that name for this address.",
  Expired: "The session has expired. Refund any lock, then open a new session.",
  Revoked: "The session is revoked. Release is stopped. You can still refund a lock.",
  InsufficientBalance: "The session does not hold enough tUSD8 for this.",
  SessionBusy: "Refund locked escrow before opening a new session.",
  SessionClosed: "There is no open session for this wallet.",
  BadSession: "Check the cap, the per-payment cap, and the expiry.",
  BadRequest: "That payment is not in a state that allows this action.",
  ZeroAmount: "Amount must be greater than zero.",
  MemoTooLong: "The memo is longer than 96 bytes.",
  BadName: "Use 1 to 64 characters, with no leading or trailing space.",
  TransferFailed: "The tUSD8 transfer failed.",
  Reentrancy: "The token tried to call back into PayPilot. The payment stopped.",
  NotAuthorized: "Only the payer or the staging agent can do this.",
};

function rawMessage(error: unknown): string {
  if (!error) return "";
  if (typeof error === "object" && error && "shortMessage" in error) {
    const short = (error as { shortMessage?: unknown }).shortMessage;
    if (typeof short === "string" && short.length > 0) return short;
  }
  if (error instanceof Error) return error.message;
  return "The transaction failed.";
}

export function txError(error: unknown): string {
  const raw = rawMessage(error);
  for (const [name, sentence] of Object.entries(REASONS)) {
    if (raw.includes(name)) return sentence;
  }
  if (/user rejected|denied|rejected the request/i.test(raw)) {
    return "You rejected the wallet request. Nothing was sent.";
  }
  if (raw.length > 240) return `${raw.slice(0, 240)}…`;
  return raw || "The transaction failed.";
}
