import type { Address, Hex } from "viem";
import type { SessionSnapshot } from "./assistant";

export type RequestView = {
  id: bigint;
  payer: Address;
  payee: Address;
  nameHash: Hex;
  amount: bigint;
  mode: number;
  status: number;
  stagedAt: number;
  payeeName: string;
  memo: string;
};

export const STATUS_LABEL = ["Empty", "Staged", "Locked", "Settled", "Refunded", "Rejected"] as const;

function asObject(data: unknown): Record<string, unknown> | null {
  if (!data || typeof data !== "object") return null;
  if (Array.isArray(data)) return null;
  return data as Record<string, unknown>;
}

export function asSession(data: unknown): SessionSnapshot | null {
  const row = asObject(data);
  if (!row || !("cap" in row)) {
    if (!Array.isArray(data) || data.length < 8) return null;
    return {
      cap: BigInt(data[0] as bigint),
      perPaymentCap: BigInt(data[1] as bigint),
      balance: BigInt(data[2] as bigint),
      locked: BigInt(data[3] as bigint),
      settled: BigInt(data[4] as bigint),
      expiresAt: Number(data[5]),
      revoked: Boolean(data[6]),
      open: Boolean(data[7]),
      agent: data[8] ? String(data[8]) : undefined,
    };
  }
  return {
    cap: BigInt(row.cap as bigint),
    perPaymentCap: BigInt(row.perPaymentCap as bigint),
    balance: BigInt(row.balance as bigint),
    locked: BigInt(row.locked as bigint),
    settled: BigInt(row.settled as bigint),
    expiresAt: Number(row.expiresAt),
    revoked: Boolean(row.revoked),
    open: Boolean(row.open),
    agent: row.agent ? String(row.agent) : undefined,
  };
}

export function asRequest(id: bigint, data: unknown): RequestView | null {
  const row = Array.isArray(data)
    ? {
        payer: data[0],
        payee: data[1],
        nameHash: data[2],
        amount: data[3],
        mode: data[4],
        status: data[5],
        stagedAt: data[6],
        payeeName: data[7],
        memo: data[8],
      }
    : asObject(data);
  if (!row || typeof row.payer !== "string") return null;
  return {
    id,
    payer: row.payer as Address,
    payee: row.payee as Address,
    nameHash: row.nameHash as Hex,
    amount: BigInt(row.amount as bigint),
    mode: Number(row.mode),
    status: Number(row.status),
    stagedAt: Number(row.stagedAt),
    payeeName: String(row.payeeName ?? ""),
    memo: String(row.memo ?? ""),
  };
}

export function asDirectory(data: unknown): { active: boolean; name: string; nameHash: Hex } | null {
  const row = Array.isArray(data)
    ? { nameHash: data[0], name: data[1], updatedAt: data[2], active: data[3] }
    : asObject(data);
  if (!row || !("active" in row)) return null;
  return {
    active: Boolean(row.active),
    name: String(row.name ?? ""),
    nameHash: (row.nameHash ?? "0x") as Hex,
  };
}
