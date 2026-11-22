import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import {
  encodeEventTopics,
  encodeAbiParameters,
  encodeFunctionResult,
  keccak256,
  parseAbi,
  type Hex,
} from "viem";
import {
  USDC_CAMPAIGN,
  campaignPeriods,
  formatUsdc,
} from "../../features/campaign/model";
import {
  calculateCampaign,
  allocateUsdc,
  campaignResponse,
  campaignClockAdjustments,
  type CampaignEvent,
} from "../../server/campaign/engine";
import {
  normalizeCampaignEvents,
  scanCampaignLogs,
  observeCampaign,
  type CampaignSource,
  type ChainLog,
  type Header,
} from "../../server/campaign/source";
import { CONTRACT_ADDRESSES } from "../../config/contracts";
import { RH, rhAbi } from "../../features/swap/robinhood-model";
import { writeCampaignExport } from "../../server/campaign/export";
const A = "0x1111111111111111111111111111111111111111",
  B = "0x2222222222222222222222222222222222222222";
const ZERO = "0x0000000000000000000000000000000000000000";
const start = Date.parse(USDC_CAMPAIGN.start) / 1000,
  end = Date.parse(USDC_CAMPAIGN.cutoffs[0]) / 1000;
let serial = 0;
function event(
  offset: number,
  action: Omit<CampaignEvent, "time" | "chain" | "block" | "index" | "hash"> &
    Record<string, unknown>,
  chain: 8453 | 4663 = 8453,
): CampaignEvent {
  return {
    time: start + offset,
    chain,
    // Construction order need not be chain order; native block timestamps are
    // monotonic on each chain, including when arrays are built out of order.
    block: BigInt(offset + 1000000) * 1000000n + BigInt(++serial),
    index: serial,
    hash: "0x" + "a".repeat(64),
    ...action,
  } as CampaignEvent;
}
const mint = (
  offset: number,
  amount = 100n,
  owner = A,
  chain: 8453 | 4663 = 8453,
) => event(offset, { kind: "mint", owner, recipient: owner, amount }, chain);
const balance = (
  r: ReturnType<typeof calculateCampaign>,
  owner = A,
  chain = 8453,
) => r.balances.get(`${chain}:${owner}`) ?? 0n;
test("campaign has four exact Sunday pools, a six-day first period and manual payouts", () => {
  const periods = campaignPeriods();
  assert.equal(periods.length, 4);
  assert.equal(end - start, 6 * 86400);
  assert.equal(
    periods.reduce((n, p) => n + BigInt(p.pool), 0n),
    200000000000n,
  );
  for (const p of periods) assert.equal(new Date(p.end).getUTCDay(), 0);
  assert.equal(USDC_CAMPAIGN.paymentMethod, "manual");
});
test("old mints and incoming transfers never create campaign credit", () => {
  const r = calculateCampaign(
    [mint(-1), event(1, { kind: "transfer", from: B, to: A, amount: 1000n })],
    start + 100,
  );
  assert.equal(balance(r), 0n);
  assert.equal(r.periods[0].unallocated, 50000000000n);
});
test("new mints use time-weighted holdings on both chains without an LP multiplier", () => {
  const r = calculateCampaign([mint(0), mint(50, 100n, B, 4663)], start + 100);
  assert.equal(r.periods[0].weights.get(A), 10000n);
  assert.equal(r.periods[0].weights.get(B), 5000n);
  assert.equal(r.periods[0].awards.get(A), 33333333333n);
  assert.equal(r.periods[0].awards.get(B), 16666666667n);
});
test("outgoing transfers consume eligible units first; repurchases do not restore them", () => {
  const r = calculateCampaign(
    [
      mint(0),
      event(20, { kind: "transfer", from: A, to: B, amount: 40n }),
      event(30, { kind: "transfer", from: B, to: A, amount: 40n }),
    ],
    start + 100,
  );
  assert.equal(balance(r), 60n);
  assert.equal(balance(r, B), 0n);
  assert.equal(r.periods[0].weights.get(A), 6800n);
});
test("self transfers preserve eligibility and no address receives another wallet's totals", () => {
  const r = calculateCampaign(
    [mint(0), event(20, { kind: "transfer", from: A, to: A, amount: 100n })],
    start + 100,
  );
  assert.equal(balance(r), 100n);
  assert.equal(
    campaignResponse(B, new Date((start + 100) * 1000), r).periods[0].reward,
    "0",
  );
});
test("same-wallet bridges preserve only eligible units and earn nothing in flight", () => {
  const r = calculateCampaign(
    [
      mint(0),
      event(20, {
        kind: "bridge-out",
        id: "bridge",
        owner: A,
        recipient: A,
        amount: 150n,
      }),
      event(
        50,
        { kind: "bridge-in", id: "bridge", recipient: A, amount: 150n },
        4663,
      ),
    ],
    start + 100,
  );
  assert.equal(balance(r), 0n);
  assert.equal(balance(r, A, 4663), 100n);
  assert.equal(r.periods[0].weights.get(A), 7000n);
});
test("prelaunch and other-recipient bridges cannot generate new reward credit", () => {
  const r = calculateCampaign(
    [
      event(-10, {
        kind: "bridge-out",
        id: "old",
        owner: A,
        recipient: A,
        amount: 100n,
      }),
      event(
        1,
        { kind: "bridge-in", id: "old", recipient: A, amount: 100n },
        4663,
      ),
      mint(2),
      event(3, {
        kind: "bridge-out",
        id: "new",
        owner: A,
        recipient: B,
        amount: 100n,
      }),
      event(
        4,
        { kind: "bridge-in", id: "new", recipient: B, amount: 100n },
        4663,
      ),
    ],
    start + 100,
  );
  assert.equal(balance(r, A, 4663), 0n);
  assert.equal(balance(r, B, 4663), 0n);
});
test("independent chain clocks cannot place a bridge credit before its source or a later spend before its credit", () => {
  const events = [
    mint(0, 100n, A, 4663),
    event(
      20,
      { kind: "bridge-out", id: "clock", owner: A, recipient: A, amount: 100n },
      4663,
    ),
    event(10, { kind: "bridge-in", id: "clock", recipient: A, amount: 100n }),
    event(15, { kind: "transfer", from: A, to: B, amount: 20n }),
  ];
  const r = calculateCampaign(events, start + 100);
  assert.equal(balance(r, A, 4663), 0n);
  assert.equal(balance(r), 80n);
  assert.equal(r.periods[0].weights.get(A), 8400n);
  assert.equal(balance(calculateCampaign(events, start + 19), A, 4663), 100n);
});
test("a clock-skewed bridge crossing cutoff reconciles against the same causal balances as earnings", () => {
  for (const source of [8453, 4663] as const) {
    const destination = source === 8453 ? 4663 : 8453;
    const events = [
      mint(0, 100n, A, source),
      mint(0, 50n, A, destination),
      event(
        100,
        {
          kind: "bridge-out",
          id: "boundary",
          owner: A,
          recipient: A,
          amount: 100n,
        },
        source,
      ),
      event(
        90,
        { kind: "bridge-in", id: "boundary", recipient: A, amount: 100n },
        destination,
      ),
      event(
        95,
        { kind: "transfer", from: A, to: B, amount: 140n },
        destination,
      ),
    ];
    const r = calculateCampaign(events, start + 97),
      adjustments = campaignClockAdjustments(events, start + 97);
    assert.equal(balance(r, A, source), 100n);
    assert.equal(balance(r, A, destination), 50n);
    // Native destination balance is 10 after the earlier-clocked transfer. Undoing the
    // causally later credit/spend gives the verified causal-cutoff balance 50.
    assert.equal(10n + (adjustments.get(`${destination}:${A}`) ?? 0n), 50n);
    assert.equal(adjustments.get(`${destination}:${B}`), -140n);
    assert.equal(
      balance(calculateCampaign(events, start + 101), A, destination),
      10n,
    );
  }
});
test("rejected redemptions restore only prior eligible units once", () => {
  const out = event(
      20,
      { kind: "redeem-out", id: "r", owner: A, amount: 150n },
      4663,
    ),
    restored = event(
      50,
      { kind: "redeem-restore", id: "r", owner: A, amount: 150n },
      4663,
    );
  const r = calculateCampaign(
    [mint(0, 100n, A, 4663), out, restored],
    start + 100,
  );
  assert.equal(balance(r, A, 4663), 100n);
  assert.equal(r.periods[0].weights.get(A), 7000n);
  assert.throws(
    () =>
      calculateCampaign(
        [
          mint(0, 100n, A, 4663),
          out,
          restored,
          { ...restored, index: restored.index + 100 },
        ],
        start + 100,
      ),
    /Unmatched redemption/,
  );
});
test("duplicate or mismatched bridge deliveries fail closed", () => {
  const out = event(1, {
      kind: "bridge-out",
      id: "x",
      owner: A,
      recipient: A,
      amount: 100n,
    }),
    incoming = event(
      2,
      { kind: "bridge-in", id: "x", recipient: A, amount: 99n },
      4663,
    );
  assert.throws(
    () => calculateCampaign([out, incoming], start + 100),
    /Unmatched campaign bridge/,
  );
  assert.throws(
    () =>
      calculateCampaign(
        [mint(0), mint(0)].map((e) => ({ ...e, index: 1, block: 1n })),
        start + 100,
      ),
    /Duplicate/,
  );
});
test("Sunday cutoff is half-open and splits balances across weeks", () => {
  const r = calculateCampaign([mint(0), mint(end - start, 100n, B)], end + 100);
  assert.equal(r.periods[0].weights.get(B), undefined);
  assert.equal(r.periods[1].weights.get(A), 10000n);
  assert.equal(r.periods[1].weights.get(B), 10000n);
  const response = campaignResponse(A, new Date((end + 100) * 1000), r);
  assert.equal(response.periods[0].state, "finalized");
  assert.equal(response.periods[1].state, "accruing");
});
test("allocation conserves all six-decimal USDC including integer dust", () => {
  for (let n = 1; n <= 50; n++) {
    const weights = new Map(
      Array.from({ length: n }, (_, i) => [
        String(i).padStart(3, "0"),
        BigInt(i + 1) ** 30n,
      ]),
    );
    const a = allocateUsdc(weights);
    assert.equal(
      [...a.awards.values()].reduce((s, x) => s + x, 0n),
      50000000000n,
    );
    assert.equal(a.unallocated, 0n);
  }
  assert.deepEqual(
    [
      ...allocateUsdc(
        new Map([
          [B, 1n],
          [A, 1n],
        ]),
        1n,
      ).awards,
    ],
    [
      [A, 1n],
      [B, 0n],
    ],
  );
  assert.throws(() => allocateUsdc(new Map([[A, -1n]])), /Invalid/);
});
test("scheduled and unavailable results do not fabricate wallet balances or earnings", () => {
  const scheduled = campaignResponse(A, new Date((start - 1) * 1000));
  assert.equal(scheduled.status, "scheduled");
  assert.equal(scheduled.eligibleBalance, null);
  assert.ok(scheduled.periods.every((p) => p.reward === null));
  const missing = campaignResponse(
    A,
    new Date((end + 1) * 1000),
    undefined,
    true,
  );
  assert.equal(missing.status, "unavailable");
  assert.equal(missing.periods[0].state, "processing");
  assert.ok(missing.periods.every((p) => p.reward === null));
  assert.equal(formatUsdc("1"), "<$0.01");
  assert.equal(formatUsdc("50000000000"), "$50,000.00");
});
test("a new week's estimate remains unknown until chain evidence covers that week", () => {
  const result = calculateCampaign([mint(0)], end - 1);
  const response = campaignResponse(A, new Date((end + 100) * 1000), result);
  assert.equal(response.periods[0].state, "processing");
  assert.equal(response.periods[1].state, "accruing");
  assert.equal(response.periods[1].reward, null);
  assert.equal(response.periods[1].shareBps, null);
});
const hash = (n: number) => ("0x" + n.toString(16).padStart(64, "0")) as Hex;
const header: Header = {
  number: "0x64",
  timestamp: `0x${(start + 10).toString(16)}`,
  hash: hash(1),
};
const transferAbi = parseAbi([
  "event Transfer(address indexed from,address indexed to,uint256 value)",
]);
function transfer(index: number, from = ZERO, to = A, amount = 100n): ChainLog {
  return {
    address: CONTRACT_ADDRESSES.SGLD_TOKEN,
    blockNumber: header.number,
    blockHash: header.hash,
    transactionHash: hash(2),
    logIndex: `0x${index.toString(16)}`,
    topics: encodeEventTopics({
      abi: transferAbi,
      eventName: "Transfer",
      args: { from: from as Hex, to: to as Hex },
    }) as Hex[],
    data: encodeAbiParameters([{ type: "uint256" }], [amount]),
  };
}
function mock(logs: ChainLog[]): CampaignSource {
  return {
    rpc: async () => {
      throw Error("Unexpected RPC");
    },
    logs: async () => logs,
    receipt: async () => ({
      transactionHash: hash(2),
      blockHash: header.hash,
      blockNumber: header.number,
      status: "0x1",
      logs,
    }),
    header: async () => header,
  };
}
test("only verified engine mints paired with canonical token transfers create credit", async () => {
  const abi = parseAbi([
    "event SGLDMinted(address indexed user,address indexed collateralToken,uint256 sgldAmount,uint256 collateralSpent)",
  ]);
  const t = transfer(1),
    m: ChainLog = {
      ...t,
      address: CONTRACT_ADDRESSES.SYNCRATE_ENGINE,
      logIndex: "0x2",
      topics: encodeEventTopics({
        abi,
        eventName: "SGLDMinted",
        args: { user: A, collateralToken: B },
      }) as Hex[],
      data: encodeAbiParameters(
        [{ type: "uint256" }, { type: "uint256" }],
        [100n, 4000n],
      ),
    };
  const result = await normalizeCampaignEvents(
    mock([t, m]),
    8453,
    [t, m],
    header,
  );
  assert.equal(result.length, 1);
  assert.equal(result[0].kind, "mint");
  assert.equal(result[0].amount, 100n);
  await assert.rejects(
    normalizeCampaignEvents(mock([m]), 8453, [m], header),
    /no matching/,
  );
  const other = { ...m, address: B };
  assert.equal(
    (
      await normalizeCampaignEvents(mock([t, other]), 8453, [t, other], header)
    )[0].kind,
    "transfer",
  );
});
test("failed receipts and missing canonical log evidence are rejected", async () => {
  const t = transfer(1),
    s = mock([t]);
  s.receipt = async () => ({
    transactionHash: hash(2),
    blockHash: hash(3),
    blockNumber: "0x64",
    status: "0x1",
    logs: [t],
  });
  await assert.rejects(
    normalizeCampaignEvents(s, 8453, [t], header),
    /Unverified/,
  );
  await assert.rejects(
    normalizeCampaignEvents(mock([]), 8453, [t], header),
    /absent/,
  );
});
test("unexpected upgrades fail instead of silently changing eligibility semantics", async () => {
  const abi = parseAbi(["event Upgraded(address indexed implementation)"]);
  const l: ChainLog = {
    ...transfer(1),
    address: RH.engine,
    data: "0x",
    topics: encodeEventTopics({
      abi,
      eventName: "Upgraded",
      args: { implementation: RH.implementation },
    }) as Hex[],
  };
  await assert.rejects(
    normalizeCampaignEvents(mock([l]), 4663, [l], header),
    /upgrade requires review/,
  );
});
test("failed log ranges are subdivided completely and never skipped", async () => {
  const seen: [bigint, bigint][] = [],
    s = mock([]);
  s.rpc = async <T>(_chain: unknown, _method: unknown, params: unknown[]) =>
    ({ ...header, number: params[0] }) as T;
  s.logs = async (_chain, a, b) => {
    seen.push([a, b]);
    if (b - a >= 100n) throw Error("range");
    return [];
  };
  await scanCampaignLogs(s, 8453, 1n, 300n, [A]);
  const leaves = seen.filter(([a, b]) => b - a < 100n);
  assert.equal(
    leaves.reduce((n, [a, b]) => n + b - a + 1n, 0n),
    300n,
  );
  s.logs = async () => {
    throw Error("unavailable");
  };
  await assert.rejects(scanCampaignLogs(s, 8453, 1n, 200n, [A]), /unavailable/);
});
test("before launch the observer performs no chain requests", async () => {
  assert.equal(
    await observeCampaign(mock([]), new Date((start - 1) * 1000)),
    null,
  );
});

test("Robinhood accepted mint credit uses request owner and actual minted output", async () => {
  const id = hash(9),
    abi = parseAbi([
      "event IntentResolved(bytes32 indexed id,bool accepted,uint256 output)",
    ]);
  const t = { ...transfer(1), address: RH.engine },
    resolved = {
      ...t,
      logIndex: "0x2" as Hex,
      topics: encodeEventTopics({
        abi,
        eventName: "IntentResolved",
        args: { id },
      }) as Hex[],
      data: encodeAbiParameters(
        [{ type: "bool" }, { type: "uint256" }],
        [true, 100n],
      ),
    };
  const s = mock([t, resolved]);
  s.rpc = async <T>() =>
    encodeFunctionResult({
      abi: rhAbi,
      functionName: "getRequest",
      result: {
        id,
        kind: 0,
        owner: A,
        recipient: A,
        amount: 4000000n,
        minOutput: 1n,
        deadline: BigInt(start + 100),
        usdgPrice: {
          priceUSD18: 10n ** 18n,
          roundId: 1n,
          updatedAt: BigInt(start),
          observedAt: BigInt(start),
        },
      },
    }) as T;
  const events = await normalizeCampaignEvents(s, 4663, [t, resolved], header);
  assert.equal(events.length, 1);
  assert.equal(events[0].kind, "mint");
  assert.equal(balance(calculateCampaign(events, start + 100), A, 4663), 100n);
});

test("Robinhood bridge credits require a hashed authenticated Base outbox payload", async () => {
  const body = encodeAbiParameters(
    [{ type: "bytes32" }, { type: "address" }, { type: "uint256" }],
    [hash(9), A, 100n],
  );
  const payload = encodeAbiParameters(
    [{ type: "uint8" }, { type: "uint8" }, { type: "bytes" }],
    [2, 4, body],
  );
  const abi = parseAbi([
    "event MessageReceived(bytes32 indexed messageId,bytes32 indexed guid)",
  ]);
  const t = { ...transfer(1), address: RH.engine },
    incoming = {
      ...t,
      logIndex: "0x2" as Hex,
      topics: encodeEventTopics({
        abi,
        eventName: "MessageReceived",
        args: { messageId: keccak256(payload), guid: hash(10) },
      }) as Hex[],
      data: "0x" as Hex,
    };
  const s = mock([t, incoming]);
  s.rpc = async <T>() =>
    encodeFunctionResult({
      abi: rhAbi,
      functionName: "outbox",
      result: payload,
    }) as T;
  const events = await normalizeCampaignEvents(s, 4663, [t, incoming], header);
  assert.equal(events.length, 1);
  assert.equal(events[0].kind, "bridge-in");
  s.rpc = async <T>() =>
    encodeFunctionResult({
      abi: rhAbi,
      functionName: "outbox",
      result: "0x",
    }) as T;
  await assert.rejects(
    normalizeCampaignEvents(s, 4663, [t, incoming], header),
    /Unverified incoming/,
  );
});

test("manual payout artifacts repair partial identical exports but never overwrite differing files", async () => {
  const dir = await mkdtemp(path.join(os.tmpdir(), "syncrate-reward-test-"));
  try {
    await writeFile(path.join(dir, "2026-11-29.json"), "manifest\n");
    assert.equal(
      (await writeCampaignExport(dir, "2026-11-29", "manifest\n", "csv\n"))
        .created,
      2,
    );
    assert.equal(
      (await writeCampaignExport(dir, "2026-11-29", "manifest\n", "csv\n"))
        .created,
      0,
    );
    await assert.rejects(
      writeCampaignExport(dir, "2026-11-29", "different\n", "csv\n"),
      /Existing reward export differs/,
    );
    assert.equal(
      await readFile(path.join(dir, "2026-11-29.json"), "utf8"),
      "manifest\n",
    );
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
