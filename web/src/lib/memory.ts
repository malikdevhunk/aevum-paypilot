const KEY = "paypilot.receipts.v1";

export function rememberedReceipts(): Record<string, string> {
  if (typeof window === "undefined") return {};
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as unknown;
    if (!parsed || typeof parsed !== "object") return {};
    return parsed as Record<string, string>;
  } catch {
    return {};
  }
}

export function rememberReceipt(id: string, hash: string) {
  const next = { ...rememberedReceipts(), [id]: hash };
  window.localStorage.setItem(KEY, JSON.stringify(next));
}
