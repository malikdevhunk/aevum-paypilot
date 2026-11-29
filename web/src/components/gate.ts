import type { Address } from "viem";

export type Gate = {
  address?: Address;
  connected: boolean;
  onAevum: boolean;
  configured: boolean;
  switching: boolean;
  onSwitch: () => void;
};
