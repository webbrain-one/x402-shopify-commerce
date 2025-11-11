// Dynamically import SDK to avoid ESM issues with pnpm workspace
import { createX402Server } from "../x402-sdk";
let x402ServerInstance: any = null;

async function initializeX402Server() {
  if (x402ServerInstance) {
    return x402ServerInstance;
  }

  const network = (process.env.X402_NETWORK || "devnet") as string;
  const recipientAddress = process.env.X402_RECIPIENT_ADDRESS;

  if (!recipientAddress) {
    throw new Error(
      "X402_RECIPIENT_ADDRESS environment variable is required for x402 payments"
    );
  }

  // Dynamic import to handle pnpm workspace properly


  x402ServerInstance = createX402Server({
    network: network as any,
    recipientAddress,
  });

  return x402ServerInstance;
}

export { initializeX402Server };

export const x402Config = {
  network: (process.env.X402_NETWORK || "devnet") as string,
  recipientAddress: process.env.X402_RECIPIENT_ADDRESS || "",
};
