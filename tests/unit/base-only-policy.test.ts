import { test } from "node:test";
import assert from "node:assert/strict";
import ledger from "../../data/points/ledger.json";
import {
  isSupportedChain,
  robinhoodPointsWindow,
  robinhoodSupportEnd,
  USDC_CAMPAIGN_STOPPED_AT,
} from "../../config/support";
import {
  stoppedCampaign,
  assertCampaignExportAllowed,
  closedCampaignAudit,
} from "../../server/campaign/stopped";
import {
  BASE_ONLY_VERSION,
  MULTICHAIN_VERSION,
  RH_POINTS_TOKEN,
  PROGRAM_VERSION,
  type PointsEpoch,
} from "../../features/points/model";
import { CONTRACT_ADDRESSES } from "../../config/contracts";
import { validateLedger, appendEpoch } from "../../server/points/ledger";

test("Base is the only supported wallet network", () => {
  assert.equal(isSupportedChain(8453), true);
  for (const id of [4663, 1, 84532, undefined])
    assert.equal(isSupportedChain(id), false);
});
test("USDC stop response is wallet scoped and does not fabricate balances or payouts", () => {
  const address = "0x1111111111111111111111111111111111111111";
  const data = stoppedCampaign(address);
  assert.equal(data.status, "stopped");
  assert.equal(data.stoppedAt, USDC_CAMPAIGN_STOPPED_AT);
  assert.equal(data.address, address);
  assert.equal(stoppedCampaign(null).address, null);
  assert.equal(data.eligibleBalance, null);
  assert.deepEqual(data.periods, []);
  assert.equal(data.settlementStatus, "historical-reconciliation-required");
  assert.throws(() => assertCampaignExportAllowed(), /Campaign stopped/);
});
test("stopped campaign audit clamps historical seconds and never exports monetary awards", () => {
  const stop = robinhoodSupportEnd,
    address = "0x1111111111111111111111111111111111111111";
  const events = [
    {
      time: stop - 10,
      chain: 8453 as const,
      block: 1n,
      index: 0,
      hash: "0x1",
      kind: "mint" as const,
      owner: address,
      recipient: address,
      amount: 100n,
    },
    {
      time: stop + 10,
      chain: 8453 as const,
      block: 2n,
      index: 0,
      hash: "0x2",
      kind: "mint" as const,
      owner: address,
      recipient: address,
      amount: 100n,
    },
  ];
  const audit = closedCampaignAudit(events, stop + 1000);
  assert.equal(audit.periods.length, 1);
  assert.equal(audit.periods[0].end, USDC_CAMPAIGN_STOPPED_AT);
  assert.equal(audit.periods[0].weights[0].tokenSeconds, "1000");
  assert.equal(audit.noAwardsPublished, true);
  assert.equal("awards" in audit.periods[0], false);
  assert.throws(() => closedCampaignAudit(events, stop - 1), /not verified/);
});
test("SYNC retains verified pre-retirement intervals and stops RH seconds exactly at cutoff", () => {
  const stop = robinhoodSupportEnd;
  assert.deepEqual(robinhoodPointsWindow(stop - 100, stop - 50), {
    start: stop - 100,
    end: stop - 50,
  });
  assert.deepEqual(robinhoodPointsWindow(stop - 100, stop + 100), {
    start: stop - 100,
    end: stop,
  });
  assert.equal(robinhoodPointsWindow(stop, stop + 100), null);
  assert.equal(robinhoodPointsWindow(stop + 100, stop + 200), null);
  assert.throws(() => robinhoodPointsWindow(stop, stop), /Invalid/);
});
function empty(
  version: typeof PROGRAM_VERSION | typeof BASE_ONLY_VERSION,
  start: string,
): PointsEpoch {
  const end = new Date(Date.parse(start) + 604800000).toISOString();
  return {
    version,
    start,
    end,
    calculatedAt: end,
    startBlock: "1",
    endBlock: "2",
    endBlockHash: `0x${"ab".repeat(32)}`,
    distributed: "0",
    unallocated: "10000000",
    awards: [],
  };
}
test("Base-only v4 append preserves every existing award and prohibits reverting policies", () => {
  let history = validateLedger(ledger);
  while (
    Date.parse(history.epochs.at(-1)!.end) <
    Date.parse("2026-11-29T00:00:00.000Z")
  )
    history = appendEpoch(
      history,
      empty(PROGRAM_VERSION, history.epochs.at(-1)!.end),
    );
  const next = appendEpoch(
    history,
    empty(BASE_ONLY_VERSION, history.epochs.at(-1)!.end),
  );
  assert.equal(next.version, BASE_ONLY_VERSION);
  assert.deepEqual(next.baseline, ledger.baseline);
  assert.deepEqual(next.epochs.slice(0, -1), history.epochs);
  assert.throws(
    () => appendEpoch(next, empty(PROGRAM_VERSION, next.epochs.at(-1)!.end)),
    /revert/,
  );
  const corrupt = { ...next, epochs: [...next.epochs] };
  corrupt.epochs[0] = { ...corrupt.epochs[0], version: BASE_ONLY_VERSION };
  assert.throws(() => validateLedger(corrupt), /Base-only retirement/);
});
test("v4 may follow authentic prior v3 records without replacing them", () => {
  let old = validateLedger(ledger);
  assert.throws(
    () =>
      appendEpoch(old, empty(BASE_ONLY_VERSION, "2026-11-29T00:00:00.000Z")),
    /Nonconsecutive/,
  );
  // Synthetic empty intervening epochs exercise version transitions; no ledger file is changed.
  while (
    Date.parse(old.epochs.at(-1)!.end) < Date.parse("2026-11-22T00:00:00.000Z")
  )
    old = appendEpoch(old, empty(PROGRAM_VERSION, old.epochs.at(-1)!.end));
  const historical = {
    ...empty(PROGRAM_VERSION, old.epochs.at(-1)!.end),
    version: MULTICHAIN_VERSION,
    chains: [
      {
        chainId: 8453,
        token: CONTRACT_ADDRESSES.SGLD_TOKEN.toLowerCase(),
        startBlock: "1",
        endBlock: "2",
        endBlockHash: `0x${"ab".repeat(32)}`,
        deployed: true,
        weights: [],
      },
      {
        chainId: 4663,
        token: RH_POINTS_TOKEN,
        startBlock: "119199050",
        endBlock: "119200000",
        endBlockHash: `0x${"ab".repeat(32)}`,
        deployed: true,
        deployment: {
          block: "119199050",
          blockHash: `0x${"ab".repeat(32)}`,
          transactionHash:
            "0x6f0cd162378ebeae3c9ea2ab6ddf5c54595feb23ab09298ea370ff7c32282d00",
          timestamp: "1795190000",
        },
        reconciliation: {
          block: "119200000",
          blockHash: `0x${"ab".repeat(32)}`,
          supply: "0",
        },
        weights: [],
      },
    ],
  } as PointsEpoch;
  const withV3 = appendEpoch(old, historical);
  const withV4 = appendEpoch(
    withV3,
    empty(BASE_ONLY_VERSION, withV3.epochs.at(-1)!.end),
  );
  assert.equal(withV4.version, BASE_ONLY_VERSION);
  assert.deepEqual(withV4.epochs.slice(0, -1), withV3.epochs);
  assert.deepEqual(withV4.baseline, ledger.baseline);
});
