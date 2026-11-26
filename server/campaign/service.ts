import "server-only";
import { stoppedCampaign } from "./stopped";
export async function getCampaign(address: string | null) {
  return stoppedCampaign(address);
}
