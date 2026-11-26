import path from "node:path";
import { writeFile } from "node:fs/promises";
import { formatUnits } from "viem";
import { USDC_CAMPAIGN, campaignPeriods } from "../features/campaign/model";
import { calculateCampaign } from "../server/campaign/engine";
import { writeCampaignExport } from "../server/campaign/export";
import {
  assertCampaignExportAllowed,
  closedCampaignAudit,
} from "../server/campaign/stopped";
import { USDC_CAMPAIGN_STOPPED_AT } from "../config/support";
import {
  observeCampaign,
  publicCampaignSource,
} from "../server/campaign/source";
async function main() {
  const args = process.argv.slice(2);
  if (
    args[0] === "--audit-stopped" &&
    args[1] === "--output" &&
    args.length === 3
  ) {
    const stop = Date.parse(USDC_CAMPAIGN_STOPPED_AT) / 1000;
    const observation = await observeCampaign(
      publicCampaignSource(false),
      new Date(),
      { start: Date.parse(USDC_CAMPAIGN.start) / 1000, end: stop },
    );
    if (!observation || observation.asOf < stop)
      throw Error("Campaign stop is not verified yet");
    const report = {
      ...closedCampaignAudit(observation.events, observation.asOf),
      anchors: observation.anchors,
    };
    await writeFile(
      path.resolve(args[2]),
      JSON.stringify(report, null, 2) + "\n",
      { flag: "wx" },
    );
    console.log(
      JSON.stringify({
        stoppedAt: report.stoppedAt,
        mode: report.mode,
        wallets: new Set(
          report.periods.flatMap((p) => p.weights.map((r) => r.address)),
        ).size,
        noAwardsPublished: true,
      }),
    );
    return;
  }
  if (args[0] === "--verify-sources" && args.length === 1) {
    const now = new Date(),
      end = Math.floor(now.getTime() / 1000) - 3600,
      start = end - 86400;
    const observation = await observeCampaign(
      publicCampaignSource(false),
      now,
      { start, end },
    );
    if (!observation) throw Error("Verification interval is not finalized");
    console.log(
      JSON.stringify({
        mode: "read-only-source-verification",
        asOf: new Date(observation.asOf * 1000).toISOString(),
        events: observation.events.length,
        baseEnd: observation.anchors.base.number,
        baseHash: observation.anchors.base.hash,
        baseHistoryEnd: observation.anchors.baseHistory.number,
        baseHistoryHash: observation.anchors.baseHistory.hash,
        rhAnchor: observation.anchors.robinhood.number,
        rhHash: observation.anchors.robinhood.hash,
        reconciledAccounts: observation.actualBalances.size,
      }),
    );
    return;
  }
  if (
    args.length !== 4 ||
    args[0] !== "--week" ||
    !/^[1-4]$/.test(args[1]) ||
    args[2] !== "--output"
  )
    throw Error(
      "Use --audit-stopped --output FILE for historical weights only, or --verify-sources. Payout exports are closed. This tool never sends funds.",
    );
  assertCampaignExportAllowed();
  const period = campaignPeriods()[Number(args[1]) - 1],
    end = Date.parse(period.end) / 1000;
  if (Date.now() / 1000 < end)
    throw Error("Cannot export an unfinished reward period");
  const observation = await observeCampaign(
    publicCampaignSource(false),
    new Date(),
    { start: Date.parse(USDC_CAMPAIGN.start) / 1000, end },
  );
  if (!observation || observation.asOf < end)
    throw Error("Both chains must finalize the cutoff before exporting");
  const result = calculateCampaign(observation.events, end),
    week = result.periods[period.index];
  for (const [key, balance] of result.balances)
    if (balance > (observation.actualBalances.get(key) ?? 0n))
      throw Error("Eligibility exceeds verified holdings");
  const awards = [...week.awards]
    .filter(([, n]) => n > 0n)
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([address, amount]) => ({
      address,
      usdcMicro: String(amount),
      weight: String(week.weights.get(address) ?? 0n),
    }));
  const manifest = {
    campaign: USDC_CAMPAIGN.id,
    version: USDC_CAMPAIGN.version,
    period,
    paymentMethod: "manual",
    unallocated: String(week.unallocated),
    anchors: observation.anchors,
    awards,
  };
  const json = JSON.stringify(manifest, null, 2) + "\n",
    directory = path.resolve(args[3]);
  const csv =
    "Wallet,USDC amount,Week ending UTC,Campaign\n" +
    awards
      .map((row) =>
        [
          row.address,
          formatUnits(BigInt(row.usdcMicro), 6),
          period.end,
          USDC_CAMPAIGN.id,
        ].join(","),
      )
      .join("\n") +
    "\n";
  const { digest } = await writeCampaignExport(
    directory,
    period.end.slice(0, 10),
    json,
    csv,
  );
  console.log(
    JSON.stringify({
      period: period.end,
      recipients: awards.length,
      allocated: String(BigInt(period.pool) - week.unallocated),
      unallocated: String(week.unallocated),
      sha256: digest,
      paymentMethod: "manual",
      noFundsSent: true,
    }),
  );
}
main().catch((error: unknown) => {
  const message = error instanceof Error ? error.message : "Unknown error";
  if (
    /^(Campaign|Robinhood campaign|Base campaign|Unverified campaign|Invalid campaign|Wrong campaign|Both chains|Cannot export|Verification interval|Existing reward)/.test(
      message,
    ) &&
    !/https?:|\/\/|\bkey\b/i.test(message)
  )
    console.error(message.slice(0, 180));
  console.error(
    "Campaign verification/export failed. No payout was sent; check source availability and the fixed cutoff before retrying.",
  );
  process.exitCode = 1;
});
