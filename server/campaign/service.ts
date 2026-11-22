import "server-only";
import { USDC_CAMPAIGN } from "@/features/campaign/model";
import {
  calculateCampaign,
  campaignResponse,
  type CampaignCalculation,
} from "./engine";
import { observeCampaign } from "./source";
// Shared public-chain calculation only; wallet projection happens afterward.
let current: { created: number; data: CampaignCalculation } | undefined;
let pending: Promise<CampaignCalculation | null> | undefined;
async function latest() {
  if (current && Date.now() - current.created < 60000) return current.data;
  pending ??= observeCampaign()
    .then((observation) => {
      if (!observation) return null;
      const result = calculateCampaign(observation.events, observation.asOf);
      for (const [key, balance] of result.balances)
        if (balance > (observation.actualBalances.get(key) ?? 0n))
          throw Error("Campaign eligibility exceeds verified holdings");
      current = { created: Date.now(), data: result };
      return result;
    })
    .finally(() => {
      pending = undefined;
    });
  return pending;
}
export async function getCampaign(address: string | null, now = new Date()) {
  if (now.getTime() < Date.parse(USDC_CAMPAIGN.start))
    return campaignResponse(address, now);
  try {
    return campaignResponse(address, now, (await latest()) ?? undefined);
  } catch {
    return campaignResponse(address, now, undefined, true);
  }
}
