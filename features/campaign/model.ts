export const USDC_CAMPAIGN = {
  id: "sgld-new-mints-2026-11",
  version: 1,
  start: "2026-11-23T00:00:00.000Z",
  cutoffs: [
    "2026-11-29T00:00:00.000Z",
    "2026-12-06T00:00:00.000Z",
    "2026-12-13T00:00:00.000Z",
    "2026-12-20T00:00:00.000Z",
  ],
  weeklyPool: "50000000000", // USDC has six decimals.
  budget: "200000000000",
  paymentMethod: "manual" as const,
} as const;
export type CampaignChain = 8453 | 4663;
export type CampaignPeriod = {
  index: number;
  start: string;
  end: string;
  pool: string;
  state: "scheduled" | "accruing" | "processing" | "finalized";
  reward: string | null;
  shareBps: string | null;
};
export type CampaignResponse = {
  campaign: typeof USDC_CAMPAIGN;
  status: "scheduled" | "live" | "completed" | "unavailable";
  address: string | null;
  verifiedThrough: string | null;
  eligibleBalance: string | null;
  periods: CampaignPeriod[];
};
export function campaignPeriods() {
  return USDC_CAMPAIGN.cutoffs.map((end, index) => ({
    index,
    start: index === 0 ? USDC_CAMPAIGN.start : USDC_CAMPAIGN.cutoffs[index - 1],
    end,
    pool: USDC_CAMPAIGN.weeklyPool,
  }));
}
export function formatUsdc(micro: string) {
  if (BigInt(micro) > 0n && BigInt(micro) < 10000n) return "<$0.01";
  const n = BigInt(micro),
    whole = n / 1000000n,
    cents = (n % 1000000n) / 10000n;
  return (
    "$" +
    whole.toLocaleString("en-US") +
    "." +
    cents.toString().padStart(2, "0")
  );
}
