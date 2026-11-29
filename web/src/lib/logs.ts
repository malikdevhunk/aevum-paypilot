import type { PublicClient } from "viem";

const STEP = 1000n;

export const receiptEvent = {
  type: "event",
  name: "Receipt",
  inputs: [
    { name: "requestId", type: "uint256", indexed: true },
    { name: "payer", type: "address", indexed: true },
    { name: "payee", type: "address", indexed: true },
    { name: "amount", type: "uint256", indexed: false },
    { name: "nameHash", type: "bytes32", indexed: false },
    { name: "mode", type: "uint8", indexed: false },
    { name: "payeeName", type: "string", indexed: false },
    { name: "memo", type: "string", indexed: false },
  ],
} as const;

/** Aevum rejects eth_getLogs ranges above 1,000 blocks, so receipts are read in chunks. */
export async function receiptTxByRequest(client: PublicClient, address: `0x${string}`, fromBlock: bigint) {
  const end = await client.getBlockNumber();
  const map: Record<string, `0x${string}`> = {};
  if (fromBlock > end) return map;
  for (let start = fromBlock; start <= end; start += STEP) {
    const stop = start + STEP - 1n > end ? end : start + STEP - 1n;
    const logs = await client.getLogs({
      address,
      event: receiptEvent,
      fromBlock: start,
      toBlock: stop,
    });
    for (const log of logs) {
      const id = log.args.requestId;
      if (id !== undefined && log.transactionHash) map[id.toString()] = log.transactionHash;
    }
  }
  return map;
}
