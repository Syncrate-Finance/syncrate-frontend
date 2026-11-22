import {
  USDC_CAMPAIGN,
  campaignPeriods,
  type CampaignChain,
  type CampaignResponse,
} from "@/features/campaign/model";
export type CampaignEvent = {
  time: number;
  chain: CampaignChain;
  block: bigint;
  index: number;
  hash: string;
} & (
  | { kind: "mint"; owner: string; recipient: string; amount: bigint }
  | { kind: "transfer"; from: string; to: string; amount: bigint }
  | {
      kind: "bridge-out";
      id: string;
      owner: string;
      recipient: string;
      amount: bigint;
    }
  | { kind: "bridge-in"; id: string; recipient: string; amount: bigint }
  | { kind: "redeem-out"; id: string; owner: string; amount: bigint }
  | { kind: "redeem-restore"; id: string; owner: string; amount: bigint }
);
export type CampaignCalculation = {
  asOf: number;
  balances: Map<string, bigint>;
  periods: {
    weights: Map<string, bigint>;
    awards: Map<string, bigint>;
    unallocated: bigint;
  }[];
};
const key = (chain: CampaignChain, owner: string) =>
  `${chain}:${owner.toLowerCase()}`;
const start = Math.floor(Date.parse(USDC_CAMPAIGN.start) / 1000);
const windows = campaignPeriods().map((p) => ({
  start: Date.parse(p.start) / 1000,
  end: Date.parse(p.end) / 1000,
}));
export function allocateUsdc(
  weights: Map<string, bigint>,
  pool = BigInt(USDC_CAMPAIGN.weeklyPool),
) {
  if (pool < 0n || [...weights.values()].some((n) => n < 0n))
    throw Error("Invalid campaign allocation");
  const entries = [...weights]
    .filter(([, n]) => n > 0n)
    .sort(([a], [b]) => a.localeCompare(b));
  const total = entries.reduce((sum, [, n]) => sum + n, 0n),
    awards = new Map<string, bigint>();
  if (!total) return { awards, unallocated: pool };
  let assigned = 0n;
  const remainders = entries
    .map(([address, n]) => {
      const amount = (pool * n) / total;
      awards.set(address, amount);
      assigned += amount;
      return { address, remainder: (pool * n) % total };
    })
    .sort((a, b) =>
      a.remainder === b.remainder
        ? a.address.localeCompare(b.address)
        : a.remainder > b.remainder
          ? -1
          : 1,
    );
  const left = pool - assigned;
  if (left > BigInt(remainders.length))
    throw Error("Invalid allocation remainder");
  for (let i = 0; i < Number(left); i++)
    awards.set(remainders[i].address, awards.get(remainders[i].address)! + 1n);
  return { awards, unallocated: 0n };
}
/** Credits start at zero. Only verified new mint completions add eligibility;
 * old/incoming tokens cannot create it. Bridges carry existing credit once. */
export function calculateCampaign(
  events: CampaignEvent[],
  asOf: number,
): CampaignCalculation {
  if (!Number.isSafeInteger(asOf) || asOf < start)
    throw Error("Invalid campaign observation time");
  const balances = new Map<string, bigint>(),
    last = new Map<string, number>();
  const periods = windows.map(() => ({ weights: new Map<string, bigint>() }));
  const bridges = new Map<
    string,
    {
      owner: string;
      recipient: string;
      amount: bigint;
      credit: bigint;
      used: boolean;
    }
  >();
  const redemptions = new Map<
    string,
    { owner: string; amount: bigint; credit: bigint; used: boolean }
  >();
  const seen = new Set<string>();
  function accrue(chain: CampaignChain, owner: string, time: number) {
    const k = key(chain, owner),
      from = last.get(k) ?? start,
      to = Math.min(time, asOf),
      amount = balances.get(k) ?? 0n;
    if (to < from) throw Error("Non-monotonic campaign event");
    windows.forEach((w, i) => {
      const seconds = Math.max(
        0,
        Math.min(to, w.end) - Math.max(from, w.start),
      );
      if (seconds && amount) {
        const weights = periods[i].weights;
        weights.set(
          owner,
          (weights.get(owner) ?? 0n) + amount * BigInt(seconds),
        );
      }
    });
    last.set(k, to);
    return k;
  }
  function credit(
    chain: CampaignChain,
    owner: string,
    amount: bigint,
    time: number,
  ) {
    const k = accrue(chain, owner, time);
    balances.set(k, (balances.get(k) ?? 0n) + amount);
  }
  function debit(
    chain: CampaignChain,
    owner: string,
    amount: bigint,
    time: number,
  ) {
    const k = accrue(chain, owner, time),
      old = balances.get(k) ?? 0n,
      removed = old < amount ? old : amount;
    balances.set(k, old - removed);
    return removed;
  }
  const ordered = [...events].sort(
    (a, b) =>
      a.time - b.time ||
      a.chain - b.chain ||
      (a.block < b.block ? -1 : a.block > b.block ? 1 : a.index - b.index),
  );
  for (const original of ordered) {
    const e = { ...original } as CampaignEvent;
    for (const field of ["owner", "recipient", "from", "to"] as const)
      if (field in e)
        (e as unknown as Record<string, unknown>)[field] = String(
          (e as unknown as Record<string, unknown>)[field],
        ).toLowerCase();
    if (e.time >= asOf) continue;
    if (!Number.isSafeInteger(e.time) || e.index < 0 || e.amount <= 0n)
      throw Error("Invalid campaign event");
    const identity = `${e.chain}:${e.block}:${e.index}`;
    if (seen.has(identity)) throw Error("Duplicate campaign event");
    seen.add(identity);
    const time = Math.max(e.time, start);
    if (e.kind === "mint") {
      if (e.time >= start && e.owner === e.recipient)
        credit(e.chain, e.owner, e.amount, time);
    } else if (e.kind === "transfer") {
      if (e.time >= start && e.from !== e.to)
        debit(e.chain, e.from, e.amount, time);
    } else if (e.kind === "bridge-out") {
      const k = `${e.chain}:${e.id}`;
      if (bridges.has(k)) throw Error("Duplicate bridge source");
      const removed = debit(e.chain, e.owner, e.amount, time);
      bridges.set(k, {
        owner: e.owner,
        recipient: e.recipient,
        amount: e.amount,
        credit: e.owner === e.recipient ? removed : 0n,
        used: false,
      });
    } else if (e.kind === "bridge-in") {
      const source = bridges.get(`${e.chain === 8453 ? 4663 : 8453}:${e.id}`);
      if (
        !source ||
        source.used ||
        source.amount !== e.amount ||
        source.recipient !== e.recipient
      )
        throw Error("Unmatched campaign bridge delivery");
      source.used = true;
      credit(e.chain, e.recipient, source.credit, time);
    } else if (e.kind === "redeem-out") {
      const k = `${e.chain}:${e.id}`;
      if (redemptions.has(k)) throw Error("Duplicate redemption");
      redemptions.set(k, {
        owner: e.owner,
        amount: e.amount,
        credit: debit(e.chain, e.owner, e.amount, time),
        used: false,
      });
    } else {
      const r = redemptions.get(`${e.chain}:${e.id}`);
      if (!r || r.used || r.owner !== e.owner || r.amount !== e.amount)
        throw Error("Unmatched redemption restoration");
      r.used = true;
      credit(e.chain, e.owner, r.credit, time);
    }
  }
  for (const k of balances.keys()) {
    const [chain, owner] = k.split(":");
    accrue(Number(chain) as CampaignChain, owner, asOf);
  }
  return {
    asOf,
    balances,
    periods: periods.map((p) => ({ ...p, ...allocateUsdc(p.weights) })),
  };
}
export function campaignResponse(
  address: string | null,
  now: Date,
  result?: CampaignCalculation,
  unavailable = false,
): CampaignResponse {
  address = address?.toLowerCase() ?? null;
  const time = Math.floor(now.getTime() / 1000),
    scheduled = time < start;
  return {
    campaign: USDC_CAMPAIGN,
    address,
    status: unavailable
      ? "unavailable"
      : scheduled
        ? "scheduled"
        : time >= windows.at(-1)!.end
          ? "completed"
          : "live",
    verifiedThrough: result ? new Date(result.asOf * 1000).toISOString() : null,
    eligibleBalance:
      address && result
        ? String(
            (result.balances.get(key(8453, address)) ?? 0n) +
              (result.balances.get(key(4663, address)) ?? 0n),
          )
        : null,
    periods: campaignPeriods().map((p, i) => {
      const w = windows[i],
        state =
          time < w.start
            ? "scheduled"
            : time < w.end
              ? "accruing"
              : result && result.asOf >= w.end
                ? "finalized"
                : "processing",
        data = result?.periods[i],
        weight = address ? (data?.weights.get(address) ?? 0n) : 0n,
        total = data
          ? [...data.weights.values()].reduce((sum, n) => sum + n, 0n)
          : 0n;
      return {
        ...p,
        state,
        reward:
          address && data && state !== "scheduled"
            ? String(data.awards.get(address) ?? 0n)
            : null,
        shareBps:
          address && data
            ? String(total ? (weight * 10000n) / total : 0n)
            : null,
      };
    }),
  };
}
