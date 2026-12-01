import { getAddress, isAddress, zeroAddress, type Address } from "viem";

/** Canonical tUSD8 on Aevum testnet. 6 decimals. */
export const TUSD8: Address = getAddress("0x456569838f1d43009A91ebA4263147Afd7233483");

/**
 * Filled after a deploy to chain 44005. Empty means this build has no live
 * contracts yet. Env vars override the fallbacks when set to a real address.
 */
const FALLBACK_PAY_PILOT = "0xCFe9F9D24b5bD17109AB82a286d0482b35E4B85c";
const FALLBACK_DIRECTORY = "0xc0b9D7C83c3777579c972C68336b210Fa1505ce6";
const FALLBACK_DEPLOY_BLOCK = "4611896";

function pick(envName: string, fallback: string): Address | null {
  const raw = process.env[envName] || fallback;
  if (!raw || !isAddress(raw) || getAddress(raw) === zeroAddress) return null;
  return getAddress(raw);
}

export const PAY_PILOT = pick("NEXT_PUBLIC_PAY_PILOT", FALLBACK_PAY_PILOT);
export const PAYEE_DIRECTORY = pick("NEXT_PUBLIC_PAYEE_DIRECTORY", FALLBACK_DIRECTORY);
export const DEPLOY_BLOCK = BigInt(process.env.NEXT_PUBLIC_DEPLOY_BLOCK || FALLBACK_DEPLOY_BLOCK || "0");
export const contractsConfigured = PAY_PILOT !== null && PAYEE_DIRECTORY !== null;
