import { Txsure } from "@txsure/sdk";
import { env } from "@/lib/env";

export const txsure = new Txsure({
  secretKey: env.TXSURE_SECRET_KEY,
  baseUrl: env.TXSURE_URL || "http://localhost:3000",
  timeoutMs: 30000,
  maxRetries: 2,
});
