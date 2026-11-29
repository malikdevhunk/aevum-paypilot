"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { useWaitForTransactionReceipt, useWriteContract } from "wagmi";

export function useTx() {
  const qc = useQueryClient();
  const write = useWriteContract();
  const receipt = useWaitForTransactionReceipt({ hash: write.data });
  const waiting = Boolean(write.data) && !receipt.isSuccess && !receipt.isError;

  useEffect(() => {
    if (receipt.isSuccess) void qc.invalidateQueries();
  }, [receipt.isSuccess, qc, write.data]);

  return {
    hash: write.data,
    pending: write.isPending || waiting,
    error: (write.error ?? receipt.error) as unknown,
    reset: write.reset,
    send: write.writeContractAsync,
  };
}
