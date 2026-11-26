import { USDC_CAMPAIGN, campaignPeriods } from "@/features/campaign/model";
import { USDC_CAMPAIGN_STOPPED_AT } from "@/config/support";
import { calculateCampaign, type CampaignEvent } from "./engine";

/** Closed campaign metadata only; never invent or finalize unpaid allocations. */
export function stoppedCampaign(address: string | null) {
  return {
    campaign: {
      id: USDC_CAMPAIGN.id,
      version: USDC_CAMPAIGN.version,
      start: USDC_CAMPAIGN.start,
    },
    status: "stopped" as const,
    stoppedAt: USDC_CAMPAIGN_STOPPED_AT,
    address: address?.toLowerCase() ?? null,
    verifiedThrough: null,
    eligibleBalance: null,
    periods: [],
    settlementStatus: "historical-reconciliation-required" as const,
    message:
      "The USDC incentive campaign has ended. Historical records are retained for reconciliation; no new rewards accrue.",
  };
}
export function assertCampaignExportAllowed(): void {
  throw Error(
    `Campaign stopped at ${USDC_CAMPAIGN_STOPPED_AT}; payout exports require a reviewed historical settlement policy.`,
  );
}
export function closedCampaignAudit(
  events: CampaignEvent[],
  verifiedThrough: number,
) {
  const stop = Date.parse(USDC_CAMPAIGN_STOPPED_AT) / 1000;
  if (verifiedThrough < stop) throw Error("Campaign stop is not verified yet");
  const result = calculateCampaign(events, stop);
  return {
    campaign: USDC_CAMPAIGN.id,
    stoppedAt: USDC_CAMPAIGN_STOPPED_AT,
    mode: "historical-weights-only-no-payouts" as const,
    periods: campaignPeriods()
      .filter((p) => Date.parse(p.start) / 1000 < stop)
      .map((p, i) => ({
        start: p.start,
        end: new Date(
          Math.min(Date.parse(p.end) / 1000, stop) * 1000,
        ).toISOString(),
        weights: [...result.periods[i].weights]
          .sort(([a], [b]) => a.localeCompare(b))
          .map(([address, tokenSeconds]) => ({
            address,
            tokenSeconds: String(tokenSeconds),
          })),
      })),
    noAwardsPublished: true,
  };
}
