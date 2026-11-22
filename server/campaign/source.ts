import { unstable_cache } from "next/cache";
import { createHash } from "node:crypto";
import {
  decodeEventLog,
  decodeFunctionResult,
  encodeFunctionData,
  erc20Abi,
  keccak256,
  parseAbi,
  decodeAbiParameters,
  type Address,
  type Hex,
} from "viem";
import { CONTRACT_ADDRESSES } from "@/config/contracts";
import { RH, rhAbi, requestMessage } from "@/features/swap/robinhood-model";
import {
  ENGINE_IMPLEMENTATION,
  IMPLEMENTATION_SLOT,
} from "@/features/swap/model";
import { USDC_CAMPAIGN, type CampaignChain } from "@/features/campaign/model";
import { campaignClockAdjustments, type CampaignEvent } from "./engine";

export type ChainLog = {
  address: string;
  topics: Hex[];
  data: Hex;
  blockNumber: Hex;
  blockHash: Hex;
  transactionHash: Hex;
  logIndex: Hex;
  removed?: boolean;
};
export type Header = { number: Hex; timestamp: Hex; hash: Hex };
export type Receipt = {
  transactionHash: Hex;
  blockHash: Hex;
  blockNumber: Hex;
  status: Hex;
  logs: ChainLog[];
};
const ZERO = "0x0000000000000000000000000000000000000000";
const BASE_BIRTH = 60008134n,
  RH_BIRTH = 119199050n;
const lower = (s: string) => s.toLowerCase();
const token = (chain: CampaignChain) =>
  chain === 8453 ? CONTRACT_ADDRESSES.SGLD_TOKEN : RH.engine;
const epoch = Math.floor(Date.parse(USDC_CAMPAIGN.start) / 1000);
const asHex = (n: bigint) => `0x${n.toString(16)}` as Hex;
const addresses = (chain: CampaignChain) =>
  chain === 8453
    ? [
        CONTRACT_ADDRESSES.SGLD_TOKEN,
        CONTRACT_ADDRESSES.SYNCRATE_ENGINE,
        RH.controller,
      ]
    : [RH.engine];
const eventAbi = parseAbi([
  "event Transfer(address indexed from,address indexed to,uint256 value)",
  "event SGLDMinted(address indexed user,address indexed collateralToken,uint256 sgldAmount,uint256 collateralSpent)",
  "event BackingLocked(bytes32 indexed id,address indexed recipient,uint256 amount,bytes32 messageId)",
  "event BackingReturned(bytes32 indexed id,address indexed recipient,uint256 amount)",
  "event BridgeBurned(bytes32 indexed id,address indexed recipient,uint256 amount,bytes32 messageId)",
  "event IntentCreated(bytes32 indexed id,uint8 kind,address indexed owner,bytes32 messageId)",
  "event IntentResolved(bytes32 indexed id,bool accepted,uint256 output)",
  "event MessageReceived(bytes32 indexed messageId,bytes32 indexed guid)",
  "event Upgraded(address indexed implementation)",
]);
export interface CampaignSource {
  rpc<T>(chain: CampaignChain, method: string, params: unknown[]): Promise<T>;
  logs(
    chain: CampaignChain,
    from: bigint,
    to: bigint,
    filter: string[],
    anchorHash: string,
  ): Promise<ChainLog[]>;
  receipt(chain: CampaignChain, hash: Hex): Promise<Receipt>;
  header(chain: CampaignChain, hash: Hex): Promise<Header>;
}
async function mapLimit<T, R>(
  items: T[],
  fn: (item: T) => Promise<R>,
  limit = 4,
) {
  const output: R[] = new Array(items.length);
  let index = 0;
  await Promise.all(
    Array.from({ length: Math.min(limit, items.length) }, async () => {
      while (index < items.length) {
        const i = index++;
        output[i] = await fn(items[i]);
      }
    }),
  );
  return output;
}
/** Only public chain records are cached. Immutable log windows are keyed by a
 * freshly checked canonical end hash; losing a cache entry triggers full reads. */
export function publicCampaignSource(useCache = true): CampaignSource {
  const urls = {
    8453: process.env.REWARDS_BASE_RPC_URL || "https://base-rpc.publicnode.com",
    4663:
      process.env.REWARDS_ROBINHOOD_RPC_URL ||
      "https://rpc.mainnet.chain.robinhood.com",
  };
  for (const value of Object.values(urls))
    if (new URL(value).protocol !== "https:")
      throw Error("Campaign RPC requires HTTPS");
  const identity = createHash("sha256")
    .update(JSON.stringify(urls))
    .digest("hex");
  async function rpc<T>(
    chain: CampaignChain,
    method: string,
    params: unknown[],
  ): Promise<T> {
    let failure = "unavailable";
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch(urls[chain], {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
          cache: "no-store",
          signal: AbortSignal.timeout(20000),
        });
        if (!response.ok) {
          failure = `HTTP ${response.status}`;
          throw Error("RPC response unavailable");
        }
        const body = await response.json();
        if (body.error || body.result === null || body.result === undefined) {
          if (typeof body.error?.code === "number")
            failure = `RPC ${body.error.code}`;
          throw Error("RPC result unavailable");
        }
        return body.result as T;
      } catch {
        if (attempt < 2)
          await new Promise((resolve) =>
            setTimeout(resolve, 500 * (attempt + 1)),
          );
      }
    }
    const block =
      method === "eth_getBlockByNumber" ? `; block ${String(params[0])}` : "";
    throw Error(
      `Campaign chain ${chain} data unavailable (${method}${block}; ${failure}).`,
    );
  }
  const loadLogs = async (
    chain: CampaignChain,
    from: string,
    to: string,
    filter: string[],
    _hash: string,
  ) => {
    const result = await rpc<ChainLog[]>(chain, "eth_getLogs", [
      { address: filter, fromBlock: from, toBlock: to },
    ]);
    if (!Array.isArray(result) || result.length > 3000)
      throw Error("Campaign log window requires smaller ranges");
    return result;
  };
  const cachedLogs = useCache
    ? unstable_cache(loadLogs, [USDC_CAMPAIGN.id, "logs-v1", identity], {
        revalidate: false,
      })
    : loadLogs;
  const loadReceipt = async (chain: CampaignChain, hash: Hex) =>
    rpc<Receipt>(chain, "eth_getTransactionReceipt", [hash]);
  const receipt = useCache
    ? unstable_cache(loadReceipt, [USDC_CAMPAIGN.id, "receipts-v1", identity], {
        revalidate: false,
      })
    : loadReceipt;
  const loadHeader = async (chain: CampaignChain, hash: Hex) => {
    const h = await rpc<Header>(chain, "eth_getBlockByHash", [hash, false]);
    if (h.hash !== hash) throw Error("Campaign header hash mismatch");
    return h;
  };
  const header = useCache
    ? unstable_cache(loadHeader, [USDC_CAMPAIGN.id, "headers-v1", identity], {
        revalidate: false,
      })
    : loadHeader;
  const localHeaders = new Map<string, Promise<Header>>();
  return {
    rpc,
    receipt,
    header: (chain, hash) => {
      const k = `${chain}:${hash}`;
      let value = localHeaders.get(k);
      if (!value) {
        value = header(chain, hash);
        localHeaders.set(k, value);
      }
      return value;
    },
    logs: async (chain, from, to, filter, hash) =>
      cachedLogs(chain, asHex(from), asHex(to), filter, hash),
  };
}
export async function firstCampaignBlock(
  source: CampaignSource,
  chain: CampaignChain,
  time: number,
  head: bigint,
  low = 0n,
) {
  let lo = low,
    hi = head + 1n;
  while (lo < hi) {
    const mid = (lo + hi) / 2n;
    const h = await source.rpc<Header>(chain, "eth_getBlockByNumber", [
      asHex(mid),
      false,
    ]);
    if (!h.hash || BigInt(h.number) !== mid)
      throw Error("Invalid campaign header");
    if (BigInt(h.timestamp) < BigInt(time)) lo = mid + 1n;
    else hi = mid;
  }
  return lo;
}
export async function scanCampaignLogs(
  source: CampaignSource,
  chain: CampaignChain,
  from: bigint,
  to: bigint,
  filter: string[],
) {
  if (from > to) return [];
  const span = chain === 8453 ? 20000n : 500000n,
    windows: { a: bigint; b: bigint }[] = [];
  for (let a = from; a <= to; a += span)
    windows.push({ a, b: a + span - 1n < to ? a + span - 1n : to });
  async function read(a: bigint, b: bigint): Promise<ChainLog[]> {
    const end = await source.rpc<Header>(chain, "eth_getBlockByNumber", [
      asHex(b),
      false,
    ]);
    if (!end.hash || BigInt(end.number) !== b)
      throw Error("Invalid campaign range anchor");
    let logs: ChainLog[];
    try {
      logs = await source.logs(chain, a, b, filter, end.hash);
    } catch (error) {
      if (b - a < 100n) throw error;
      const middle = (a + b) / 2n;
      return [...(await read(a, middle)), ...(await read(middle + 1n, b))];
    }
    for (const log of logs)
      if (
        log.removed ||
        !filter.map(lower).includes(lower(log.address)) ||
        BigInt(log.blockNumber) < a ||
        BigInt(log.blockNumber) > b ||
        !/^0x[\da-f]{64}$/i.test(log.blockHash) ||
        !/^0x[\da-f]{64}$/i.test(log.transactionHash)
      )
        throw Error("Invalid campaign log range");
    return logs;
  }
  const values = await mapLimit(windows, (w) => read(w.a, w.b));
  const logs = values.flat(),
    seen = new Set<string>();
  for (const l of logs) {
    const id = `${l.blockNumber}:${l.logIndex}`;
    if (seen.has(id)) throw Error("Duplicate campaign source log");
    seen.add(id);
  }
  return logs;
}
export function decodeCampaignLog(log: ChainLog) {
  try {
    return decodeEventLog({
      abi: eventAbi,
      data: log.data,
      topics: log.topics as [Hex, ...Hex[]],
      strict: true,
    });
  } catch {
    return null;
  }
}
export async function normalizeCampaignEvents(
  source: CampaignSource,
  chain: CampaignChain,
  logs: ChainLog[],
  anchor: Header,
): Promise<CampaignEvent[]> {
  const grouped = new Map<Hex, ChainLog[]>();
  for (const log of logs) {
    const list = grouped.get(log.transactionHash) ?? [];
    list.push(log);
    grouped.set(log.transactionHash, list);
  }
  const txs = [...grouped.keys()];
  const all = await mapLimit(txs, async (hash) => {
    const receipt = await source.receipt(chain, hash);
    const selected = grouped.get(hash)!;
    if (
      receipt.transactionHash !== hash ||
      receipt.status !== "0x1" ||
      receipt.blockHash !== selected[0].blockHash ||
      BigInt(receipt.blockNumber) > BigInt(anchor.number)
    )
      throw Error("Unverified campaign receipt");
    const header = await source.header(chain, receipt.blockHash);
    if (
      header.hash !== receipt.blockHash ||
      header.number !== receipt.blockNumber
    )
      throw Error("Campaign receipt header mismatch");
    for (const log of selected)
      if (
        log.blockHash !== receipt.blockHash ||
        log.blockNumber !== receipt.blockNumber ||
        !receipt.logs.some(
          (l) =>
            l.logIndex === log.logIndex &&
            lower(l.address) === lower(log.address) &&
            l.data === log.data &&
            JSON.stringify(l.topics) === JSON.stringify(log.topics),
        )
      )
        throw Error("Campaign log is absent from its receipt");
    const transfers = receipt.logs
      .filter((l) => lower(l.address) === lower(token(chain)))
      .flatMap((l) => {
        const decoded = decodeCampaignLog(l);
        return decoded?.eventName === "Transfer"
          ? [{ log: l, ...decoded.args }]
          : [];
      });
    const used = new Set<string>(),
      events: CampaignEvent[] = [];
    const base = (l: ChainLog) => ({
      time: Number(BigInt(header.timestamp)),
      chain,
      block: BigInt(l.blockNumber),
      index: Number(BigInt(l.logIndex)),
      hash,
    });
    function pair(
      before: ChainLog,
      amount: bigint,
      from?: string,
      to?: string,
    ) {
      const matches = transfers
        .filter(
          (t) =>
            !used.has(t.log.logIndex) &&
            BigInt(t.log.logIndex) < BigInt(before.logIndex) &&
            t.value === amount &&
            (!from || lower(t.from) === lower(from)) &&
            (!to || lower(t.to) === lower(to)),
        )
        .sort((a, b) =>
          BigInt(a.log.logIndex) > BigInt(b.log.logIndex) ? -1 : 1,
        );
      if (!matches.length)
        throw Error("Campaign operation has no matching SGLD transfer");
      const match = matches[0];
      used.add(match.log.logIndex);
      return match;
    }
    async function request(id: Hex) {
      const data = await source.rpc<Hex>(chain, "eth_call", [
        {
          to: RH.engine,
          data: encodeFunctionData({
            abi: rhAbi,
            functionName: "getRequest",
            args: [id],
          }),
        },
        anchor.number,
      ]);
      const r = decodeFunctionResult({
        abi: rhAbi,
        functionName: "getRequest",
        data,
      });
      if (r.id !== id || lower(r.owner) === ZERO || r.amount <= 0n)
        throw Error("Unverified campaign mint request");
      return r;
    }
    for (const l of selected.sort((a, b) =>
      Number(BigInt(a.logIndex) - BigInt(b.logIndex)),
    )) {
      const d = decodeCampaignLog(l);
      if (!d) continue;
      if (d.eventName === "Upgraded") {
        if (
          chain !== 4663 ||
          BigInt(l.blockNumber) !== RH_BIRTH ||
          lower(d.args.implementation) !== lower(RH.implementation)
        )
          throw Error("Campaign contract upgrade requires review");
        continue;
      }
      if (
        chain === 8453 &&
        lower(l.address) === lower(CONTRACT_ADDRESSES.SYNCRATE_ENGINE) &&
        d.eventName === "SGLDMinted"
      ) {
        const t = pair(l, d.args.sgldAmount, ZERO, d.args.user);
        events.push({
          ...base(t.log),
          kind: "mint",
          owner: lower(d.args.user),
          recipient: lower(d.args.user),
          amount: t.value,
        });
      } else if (
        chain === 8453 &&
        lower(l.address) === lower(RH.controller) &&
        d.eventName === "BackingLocked"
      ) {
        const t = pair(l, d.args.amount, undefined, RH.controller);
        events.push({
          ...base(t.log),
          kind: "bridge-out",
          id: d.args.id,
          owner: lower(t.from),
          recipient: lower(d.args.recipient),
          amount: t.value,
        });
      } else if (
        chain === 8453 &&
        lower(l.address) === lower(RH.controller) &&
        d.eventName === "BackingReturned"
      ) {
        const t = pair(l, d.args.amount, RH.controller, d.args.recipient);
        events.push({
          ...base(t.log),
          kind: "bridge-in",
          id: d.args.id,
          recipient: lower(d.args.recipient),
          amount: t.value,
        });
      } else if (chain === 4663 && d.eventName === "BridgeBurned") {
        const t = pair(l, d.args.amount, undefined, ZERO);
        events.push({
          ...base(t.log),
          kind: "bridge-out",
          id: d.args.id,
          owner: lower(t.from),
          recipient: lower(d.args.recipient),
          amount: t.value,
        });
      } else if (
        chain === 4663 &&
        d.eventName === "IntentCreated" &&
        d.args.kind === 1
      ) {
        const r = await request(d.args.id);
        if (
          r.kind !== 1 ||
          lower(r.owner) !== lower(d.args.owner) ||
          requestMessage(r) !== d.args.messageId
        )
          throw Error("Campaign redemption request mismatch");
        const t = pair(l, r.amount, r.owner, ZERO);
        events.push({
          ...base(t.log),
          kind: "redeem-out",
          id: r.id,
          owner: lower(r.owner),
          amount: t.value,
        });
      } else if (chain === 4663 && d.eventName === "IntentResolved") {
        const r = await request(d.args.id);
        if (r.kind === 0 && d.args.accepted) {
          const t = pair(l, d.args.output, ZERO, r.recipient);
          events.push({
            ...base(t.log),
            kind: "mint",
            owner: lower(r.owner),
            recipient: lower(r.recipient),
            amount: t.value,
          });
        } else if (r.kind === 1 && !d.args.accepted) {
          const t = pair(l, r.amount, ZERO, r.owner);
          events.push({
            ...base(t.log),
            kind: "redeem-restore",
            id: r.id,
            owner: lower(r.owner),
            amount: t.value,
          });
        }
      } else if (chain === 4663 && d.eventName === "MessageReceived") {
        const raw = await source.rpc<Hex>(8453, "eth_call", [
          {
            to: RH.controller,
            data: encodeFunctionData({
              abi: rhAbi,
              functionName: "outbox",
              args: [d.args.messageId],
            }),
          },
          "latest",
        ]);
        const payload = decodeFunctionResult({
          abi: rhAbi,
          functionName: "outbox",
          data: raw,
        });
        if (payload === "0x" || keccak256(payload) !== d.args.messageId)
          throw Error("Unverified incoming campaign message");
        const [version, kind, body] = decodeAbiParameters(
          [{ type: "uint8" }, { type: "uint8" }, { type: "bytes" }],
          payload,
        );
        if (version !== 2) throw Error("Unsupported campaign message");
        if (kind === 4) {
          const [id, recipient, amount] = decodeAbiParameters(
            [{ type: "bytes32" }, { type: "address" }, { type: "uint256" }],
            body,
          );
          const t = pair(l, amount, ZERO, recipient);
          events.push({
            ...base(t.log),
            kind: "bridge-in",
            id,
            recipient: lower(recipient),
            amount: t.value,
          });
        }
      }
    }
    // Only queried logs are generic transfers. Pre-campaign bridge receipts can
    // contain token transfers outside the campaign token scan and are paired above.
    const selectedIndexes = new Set(
      selected
        .filter((l) => lower(l.address) === lower(token(chain)))
        .map((l) => l.logIndex),
    );
    for (const t of transfers)
      if (
        !used.has(t.log.logIndex) &&
        selectedIndexes.has(t.log.logIndex) &&
        t.value > 0n
      )
        events.push({
          ...base(t.log),
          kind: "transfer",
          from: lower(t.from),
          to: lower(t.to),
          amount: t.value,
        });
    return events;
  });
  return all.flat();
}
export type CampaignObservation = {
  asOf: number;
  events: CampaignEvent[];
  anchors: { base: Header; baseHistory: Header; robinhood: Header };
  actualBalances: Map<string, bigint>;
};
export async function observeCampaign(
  source = publicCampaignSource(),
  now = new Date(),
  verificationWindow?: { start: number; end: number },
): Promise<CampaignObservation | null> {
  const windowStart = verificationWindow?.start ?? epoch,
    windowEnd =
      verificationWindow?.end ??
      Date.parse(USDC_CAMPAIGN.cutoffs.at(-1)!) / 1000;
  if (now.getTime() / 1000 < windowStart) return null;
  const ids = await Promise.all(
    ([8453, 4663] as const).map((chain) =>
      source.rpc<Hex>(chain, "eth_chainId", []),
    ),
  );
  if (ids[0] !== "0x2105" || ids[1] !== "0x1237")
    throw Error("Wrong campaign networks");
  const finals = await Promise.all(
    ([8453, 4663] as const).map((chain) =>
      source.rpc<Header>(chain, "eth_getBlockByNumber", ["finalized", false]),
    ),
  );
  const asOf = Math.min(
    Math.floor(now.getTime() / 1000),
    ...finals.map((h) => Number(BigInt(h.timestamp))),
    windowEnd,
  );
  if (asOf <= windowStart) return null;
  const remoteHead =
    BigInt(await source.rpc<Hex>(4663, "eth_blockNumber", [])) - 64n;
  const rhAnchor = await source.rpc<Header>(4663, "eth_getBlockByNumber", [
    asHex(remoteHead),
    false,
  ]);
  if (
    BigInt(rhAnchor.number) !== remoteHead ||
    Number(BigInt(rhAnchor.timestamp)) < asOf
  )
    throw Error("Robinhood campaign anchor is behind the cutoff");
  const baseStart = await firstCampaignBlock(
    source,
    8453,
    windowStart,
    BigInt(finals[0].number),
    BASE_BIRTH,
  );
  const baseEnd =
    (await firstCampaignBlock(
      source,
      8453,
      asOf,
      BigInt(finals[0].number),
      baseStart,
    )) - 1n;
  const baseAnchor = await source.rpc<Header>(8453, "eth_getBlockByNumber", [
    asHex(baseEnd),
    false,
  ]);
  const slot = async (chain: CampaignChain, address: Address, at: Hex) =>
    source.rpc<Hex>(chain, "eth_getStorageAt", [
      address,
      IMPLEMENTATION_SLOT,
      at,
    ]);
  const baseTokenImplementation =
    "0x2f17942f489a909dE40eacFB0C35A0F79867373E" as Address;
  const [rhSlot, rhCode, controllerCode, engineSlot, tokenSlot, tokenCode] =
    await Promise.all([
      slot(4663, RH.engine, rhAnchor.number),
      source.rpc<Hex>(4663, "eth_getCode", [
        RH.implementation,
        rhAnchor.number,
      ]),
      source.rpc<Hex>(8453, "eth_getCode", [RH.controller, baseAnchor.number]),
      slot(8453, CONTRACT_ADDRESSES.SYNCRATE_ENGINE, baseAnchor.number),
      slot(8453, CONTRACT_ADDRESSES.SGLD_TOKEN, baseAnchor.number),
      source.rpc<Hex>(8453, "eth_getCode", [
        baseTokenImplementation,
        baseAnchor.number,
      ]),
    ]);
  if (
    lower(rhSlot.slice(-40)) !== lower(RH.implementation.slice(2)) ||
    keccak256(rhCode) !== RH.implementationHash ||
    keccak256(controllerCode) !== RH.controllerHash ||
    lower(engineSlot.slice(-40)) !== lower(ENGINE_IMPLEMENTATION.slice(2)) ||
    lower(tokenSlot.slice(-40)) !== lower(baseTokenImplementation.slice(2)) ||
    keccak256(tokenCode) !==
      "0xe92e9e3c0a8967b73a0aaf55ca1e89f18a8e5ef67e3258df7c14f830f7b21421"
  )
    throw Error("Campaign contract identity changed");
  const [baseLogs, controlLogs, rhLogs] = await Promise.all([
    scanCampaignLogs(
      source,
      8453,
      baseStart,
      baseEnd,
      addresses(8453).slice(0, 2),
    ),
    // A finalized source just after the cutoff can precede a delivery whose
    // destination clock is behind. Keep its proof, then clamp by causality.
    scanCampaignLogs(source, 8453, BASE_BIRTH, BigInt(finals[0].number), [
      RH.controller,
    ]),
    scanCampaignLogs(source, 4663, RH_BIRTH, remoteHead, [RH.engine]),
  ]);
  const baseAll = [...baseLogs, ...controlLogs];
  const [baseEvents, rhEvents] = await Promise.all([
    normalizeCampaignEvents(source, 8453, baseAll, finals[0]),
    normalizeCampaignEvents(source, 4663, rhLogs, rhAnchor),
  ]);
  // Complete native-token replay through a recent RH anchor avoids substituting
  // current balances for historical holdings on its non-archive public RPC.
  const rhBalances = new Map<string, bigint>(),
    rhAtCutoff = new Map<string, bigint>();
  let rhSupply = 0n;
  for (const log of [...rhLogs].sort((a, b) =>
    BigInt(a.blockNumber) < BigInt(b.blockNumber)
      ? -1
      : BigInt(a.blockNumber) > BigInt(b.blockNumber)
        ? 1
        : Number(BigInt(a.logIndex) - BigInt(b.logIndex)),
  )) {
    const d = decodeCampaignLog(log);
    if (d?.eventName !== "Transfer") continue;
    const h = await source.header(4663, log.blockHash),
      { value } = d.args,
      from = lower(d.args.from),
      to = lower(d.args.to);
    for (const [map, include] of [
      [rhBalances, true],
      [rhAtCutoff, Number(BigInt(h.timestamp)) < asOf],
    ] as const) {
      if (!include) continue;
      if (from !== ZERO) {
        const b = (map.get(from) ?? 0n) - value;
        if (b < 0n) throw Error("Incomplete Robinhood campaign replay");
        map.set(from, b);
      }
      if (to !== ZERO) map.set(to, (map.get(to) ?? 0n) + value);
    }
    if (from === ZERO) rhSupply += value;
    if (to === ZERO) rhSupply -= value;
  }
  const readBalance = async (chain: CampaignChain, owner: string, at: Hex) =>
    decodeFunctionResult({
      abi: erc20Abi,
      functionName: "balanceOf",
      data: await source.rpc<Hex>(chain, "eth_call", [
        {
          to: token(chain),
          data: encodeFunctionData({
            abi: erc20Abi,
            functionName: "balanceOf",
            args: [owner as Address],
          }),
        },
        at,
      ]),
    });
  const supply = async (chain: CampaignChain, at: Hex) =>
    decodeFunctionResult({
      abi: erc20Abi,
      functionName: "totalSupply",
      data: await source.rpc<Hex>(chain, "eth_call", [
        {
          to: token(chain),
          data: encodeFunctionData({
            abi: erc20Abi,
            functionName: "totalSupply",
          }),
        },
        at,
      ]),
    });
  if ((await supply(4663, rhAnchor.number)) !== rhSupply)
    throw Error("Robinhood campaign supply mismatch");
  await mapLimit([...rhBalances], async ([owner, amount]) => {
    if ((await readBalance(4663, owner, rhAnchor.number)) !== amount)
      throw Error("Robinhood campaign balance mismatch");
  });
  const startBlock = asHex(baseStart - 1n),
    baseSupplyStart = await supply(8453, startBlock),
    baseSupplyEnd = await supply(8453, baseAnchor.number);
  const baseDeltas = new Map<string, bigint>();
  let supplyDelta = 0n;
  for (const log of baseLogs.filter(
    (l) => lower(l.address) === lower(token(8453)),
  )) {
    const d = decodeCampaignLog(log);
    if (d?.eventName !== "Transfer") continue;
    const from = lower(d.args.from),
      to = lower(d.args.to),
      n = d.args.value;
    if (from === ZERO) supplyDelta += n;
    else baseDeltas.set(from, (baseDeltas.get(from) ?? 0n) - n);
    if (to === ZERO) supplyDelta -= n;
    else baseDeltas.set(to, (baseDeltas.get(to) ?? 0n) + n);
  }
  if (baseSupplyStart + supplyDelta !== baseSupplyEnd)
    throw Error("Base campaign supply mismatch");
  const actualBalances = new Map<string, bigint>(
    [...rhAtCutoff].map(([owner, amount]) => [`4663:${owner}`, amount]),
  );
  await mapLimit([...baseDeltas], async ([owner, delta]) => {
    const [opening, closing] = await Promise.all([
      readBalance(8453, owner, startBlock),
      readBalance(8453, owner, baseAnchor.number),
    ]);
    if (opening + delta !== closing)
      throw Error("Base campaign balance mismatch");
    actualBalances.set(`8453:${owner}`, closing);
  });
  const events = [...baseEvents, ...rhEvents];
  for (const [key, delta] of campaignClockAdjustments(events, asOf)) {
    const [chain, owner] = key.split(":");
    const raw =
      actualBalances.get(key) ??
      (chain === "8453"
        ? await readBalance(8453, owner, baseAnchor.number)
        : 0n);
    if (raw + delta < 0n) throw Error("Campaign causal balance mismatch");
    actualBalances.set(key, raw + delta);
  }
  // Re-read both anchor hashes after all evidence has been gathered.
  const anchors = await Promise.all(
    ([8453, 4663] as const).map((chain, i) =>
      source.rpc<Header>(chain, "eth_getBlockByNumber", [
        [baseAnchor, rhAnchor][i].number,
        false,
      ]),
    ),
  );
  if (anchors[0].hash !== baseAnchor.hash || anchors[1].hash !== rhAnchor.hash)
    throw Error("Campaign anchor changed during calculation");
  const history = await source.rpc<Header>(8453, "eth_getBlockByNumber", [
    finals[0].number,
    false,
  ]);
  if (history.hash !== finals[0].hash)
    throw Error("Campaign history anchor changed during calculation");
  return {
    asOf,
    events,
    anchors: { base: baseAnchor, baseHistory: finals[0], robinhood: rhAnchor },
    actualBalances,
  };
}
