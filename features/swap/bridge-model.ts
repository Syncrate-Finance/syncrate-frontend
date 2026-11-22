import {
  decodeFunctionData,
  decodeEventLog,
  encodeAbiParameters,
  erc20Abi,
  keccak256,
  parseAbi,
  pad,
  type Address,
  type Hash,
  type PublicClient,
} from "viem";
import { CONTRACT_ADDRESSES } from "@/config/contracts";
import { RH, rhAbi, RECEIVE_OPTIONS } from "./robinhood-model";
import { IMPLEMENTATION_SLOT } from "./model";
import { remoteBlocks } from "./robinhood-read";
export type BridgeChain = 8453 | 4663;
export const bridgeAbi = parseAbi([
  "function bridgeToRobinhood(uint256 amount,address recipient) returns(bytes32 id,bytes32 messageId)",
  "function bridgeToBase(uint256 amount,address recipient) returns(bytes32 id,bytes32 messageId)",
  "event BackingLocked(bytes32 indexed id,address indexed recipient,uint256 amount,bytes32 messageId)",
  "event BridgeBurned(bytes32 indexed id,address indexed recipient,uint256 amount,bytes32 messageId)",
]);
export const bridgeContract = (chain: BridgeChain) =>
  chain === 8453 ? RH.controller : RH.engine;
export const bridgeToken = (chain: BridgeChain) =>
  chain === 8453 ? CONTRACT_ADDRESSES.SGLD_TOKEN : RH.engine;
export const bridgeNetwork = (chain: BridgeChain) =>
  chain === 8453 ? "Base" : "Robinhood";
export const bridgeTarget = (chain: BridgeChain): BridgeChain =>
  chain === 8453 ? 4663 : 8453;
const mailboxQuoteAbi = parseAbi([
  "function nonce() view returns(uint256)",
  "function endpoint() view returns(address)",
  "function peers(uint32) view returns(bytes32)",
  "function quote((uint32 dstEid,bytes32 receiver,bytes message,bytes options,bool payInLzToken) params,address sender) view returns((uint256 nativeFee,uint256 lzTokenFee))",
  "event MessageDispatched(bytes32 indexed messageId,bytes32 indexed guid)",
]);
/** Quote the actual route and message shape BEFORE moving tokens. The eventual
 * nonce may change; the committed message is quoted again before dispatch. */
export async function quoteBridgeDelivery(
  source: PublicClient,
  chain: BridgeChain,
  owner: Address,
  amount: bigint,
) {
  if ((await source.getChainId()) !== chain || amount <= 0n)
    throw Error("Bridge quote network or amount is invalid.");
  const address = bridgeContract(chain),
    head = await source.getBlockNumber({ cacheTime: 0 });
  const blockNumber = chain === 4663 ? head - 32n : head;
  const localEid = chain === 8453 ? 30184 : 30416,
    remoteEid = chain === 8453 ? 30416 : 30184;
  const [nonce, endpoint, peer] = await Promise.all([
    source.readContract({
      address,
      abi: mailboxQuoteAbi,
      functionName: "nonce",
      blockNumber,
    }),
    source.readContract({
      address,
      abi: mailboxQuoteAbi,
      functionName: "endpoint",
      blockNumber,
    }),
    source.readContract({
      address,
      abi: mailboxQuoteAbi,
      functionName: "peers",
      args: [remoteEid],
      blockNumber,
    }),
  ]);
  if (
    peer.toLowerCase() !==
    pad(bridgeContract(bridgeTarget(chain))).toLowerCase()
  )
    throw Error("Bridge route changed. Try again later.");
  const id = keccak256(
    encodeAbiParameters(
      [{ type: "uint32" }, { type: "address" }, { type: "uint256" }],
      [localEid, address, nonce + 1n],
    ),
  );
  const fee = await source.readContract({
    address: endpoint,
    abi: mailboxQuoteAbi,
    functionName: "quote",
    args: [
      {
        dstEid: remoteEid,
        receiver: peer,
        message: bridgePayload(chain, id, owner, amount),
        options: RECEIVE_OPTIONS,
        payInLzToken: false,
      },
      address,
    ],
    blockNumber,
  });
  if (fee.nativeFee <= 0n || fee.lzTokenFee !== 0n)
    throw Error("Bridge delivery quote unavailable.");
  return (fee.nativeFee * 110n + 99n) / 100n;
}
/** A stored send hash is only a hint until its exact call, canonical receipt and
 * matching dispatch event have been verified. */
export async function readBridgeDispatch(
  source: PublicClient,
  chain: BridgeChain,
  hash: Hash,
  messageId: Hash,
  owner: Address,
) {
  if ((await source.getChainId()) !== chain)
    throw Error("Wrong bridge network");
  const [tx, receipt] = await Promise.all([
    source.getTransaction({ hash }),
    source.getTransactionReceipt({ hash }),
  ]);
  if (
    tx.hash !== hash ||
    receipt.transactionHash !== hash ||
    receipt.status !== "success" ||
    tx.from.toLowerCase() !== owner.toLowerCase() ||
    tx.to?.toLowerCase() !== bridgeContract(chain).toLowerCase() ||
    tx.value <= 0n
  )
    throw Error("Bridge delivery transaction does not match this wallet.");
  const call = decodeFunctionData({ abi: rhAbi, data: tx.input });
  if (
    call.functionName !== "dispatch" ||
    call.args[0] !== messageId ||
    call.args[1] !== RECEIVE_OPTIONS
  )
    throw Error("Bridge delivery message does not match.");
  if (
    (await source.getBlock({ blockNumber: receipt.blockNumber })).hash !==
    receipt.blockHash
  )
    throw Error("Bridge delivery receipt is no longer canonical.");
  const events = receipt.logs
    .filter(
      (l) => l.address.toLowerCase() === bridgeContract(chain).toLowerCase(),
    )
    .flatMap((l) => {
      try {
        return [
          decodeEventLog({
            abi: mailboxQuoteAbi,
            eventName: "MessageDispatched",
            data: l.data,
            topics: l.topics,
            strict: true,
          }).args,
        ];
      } catch {
        return [];
      }
    });
  if (events.length !== 1 || events[0].messageId !== messageId)
    throw Error("Bridge delivery event does not match.");
  return { guid: events[0].guid, hash };
}
export function bridgePayload(
  chain: BridgeChain,
  id: Hash,
  recipient: Address,
  amount: bigint,
) {
  return encodeAbiParameters(
    [{ type: "uint8" }, { type: "uint8" }, { type: "bytes" }],
    [
      2,
      chain === 8453 ? 4 : 5,
      encodeAbiParameters(
        [{ type: "bytes32" }, { type: "address" }, { type: "uint256" }],
        [id, recipient, amount],
      ),
    ],
  );
}
/** Every imported transaction is re-read, tied to the wallet and matched to its exact outbox. */
export async function readBridgeTransfer(
  source: PublicClient,
  destination: PublicClient,
  chain: BridgeChain,
  hash: Hash,
  owner: Address,
) {
  if (
    (await source.getChainId()) !== chain ||
    (await destination.getChainId()) !== bridgeTarget(chain)
  )
    throw Error("Wrong bridge network");
  const [tx, receipt] = await Promise.all([
    source.getTransaction({ hash }),
    source.getTransactionReceipt({ hash }),
  ]);
  if (
    tx.hash !== hash ||
    receipt.transactionHash !== hash ||
    receipt.status !== "success" ||
    tx.from.toLowerCase() !== owner.toLowerCase() ||
    tx.to?.toLowerCase() !== bridgeContract(chain).toLowerCase() ||
    tx.value !== 0n
  )
    throw Error("This transaction is not a bridge from this wallet.");
  const call = decodeFunctionData({ abi: bridgeAbi, data: tx.input });
  const expected = chain === 8453 ? "bridgeToRobinhood" : "bridgeToBase";
  if (
    call.functionName !== expected ||
    !call.args ||
    call.args[0] <= 0n ||
    call.args[1].toLowerCase() !== owner.toLowerCase()
  )
    throw Error("This transfer is not addressed to this wallet.");
  if (
    (await source.getBlock({ blockNumber: receipt.blockNumber })).hash !==
    receipt.blockHash
  )
    throw Error("Bridge receipt is no longer canonical.");
  const eventName = chain === 8453 ? "BackingLocked" : "BridgeBurned";
  const matches = receipt.logs
    .filter(
      (log) =>
        log.address.toLowerCase() === bridgeContract(chain).toLowerCase(),
    )
    .flatMap((log) => {
      try {
        const e = decodeEventLog({
          abi: bridgeAbi,
          eventName,
          data: log.data,
          topics: log.topics,
          strict: true,
        });
        return [e.args];
      } catch {
        return [];
      }
    });
  if (
    matches.length !== 1 ||
    matches[0].recipient.toLowerCase() !== owner.toLowerCase() ||
    matches[0].amount !== call.args[0]
  )
    throw Error("Bridge event does not match the transaction.");
  const event = matches[0],
    payload = bridgePayload(chain, event.id, owner, event.amount);
  if (keccak256(payload) !== event.messageId)
    throw Error("Invalid bridge message");
  const stored = await source.readContract({
    address: bridgeContract(chain),
    abi: rhAbi,
    functionName: "outbox",
    args: [event.messageId],
  });
  if (stored !== payload) throw Error("Bridge outbox mismatch");
  const delivered = await destination.readContract({
    address: bridgeContract(bridgeTarget(chain)),
    abi: rhAbi,
    functionName: "received",
    args: [event.messageId],
  });
  return {
    chainId: chain,
    hash,
    id: event.id,
    messageId: event.messageId,
    amount: event.amount,
    delivered,
  };
}
export async function readBridgeSnapshot(
  base: PublicClient,
  remote: PublicClient,
  chain: BridgeChain,
  owner: Address,
) {
  const blocks = await remoteBlocks(base, remote);
  const [slot, impl, controller, bp, rp] = await Promise.all([
    remote.getStorageAt({
      address: RH.engine,
      slot: IMPLEMENTATION_SLOT,
      blockNumber: blocks.remoteBlock,
    }),
    remote.getBytecode({
      address: RH.implementation,
      blockNumber: blocks.remoteBlock,
    }),
    base.getBytecode({ address: RH.controller, blockNumber: blocks.baseBlock }),
    base.readContract({
      address: RH.controller,
      abi: rhAbi,
      functionName: "paused",
      blockNumber: blocks.baseBlock,
    }),
    remote.readContract({
      address: RH.engine,
      abi: rhAbi,
      functionName: "paused",
      blockNumber: blocks.remoteBlock,
    }),
  ]);
  if (
    slot?.slice(-40).toLowerCase() !==
      RH.implementation.slice(2).toLowerCase() ||
    !impl ||
    keccak256(impl) !== RH.implementationHash ||
    !controller ||
    keccak256(controller) !== RH.controllerHash
  )
    throw Error("Contract configuration changed.");
  const client = chain === 8453 ? base : remote,
    blockNumber = chain === 8453 ? blocks.baseBlock : blocks.remoteBlock;
  const [balance, allowance] = await Promise.all([
    client.readContract({
      address: bridgeToken(chain),
      abi: erc20Abi,
      functionName: "balanceOf",
      args: [owner],
      blockNumber,
    }),
    chain === 8453
      ? client.readContract({
          address: bridgeToken(chain),
          abi: erc20Abi,
          functionName: "allowance",
          args: [owner, bridgeContract(chain)],
          blockNumber,
        })
      : Promise.resolve(0n),
  ]);
  return { balance, allowance, paused: bp || rp };
}
export type SavedBridge = {
  chainId: BridgeChain;
  hash: Hash;
  dispatchHash?: Hash;
};
export type BridgeStore = {
  version: 1;
  transfers: SavedBridge[];
  pending:
    | (SavedBridge & {
        action: "approve" | "bridge" | "dispatch";
        sourceHash?: Hash;
      })
    | null;
};
export const emptyBridgeStore = (): BridgeStore => ({
  version: 1,
  transfers: [],
  pending: null,
});
export const bridgeStoreKey = (owner: Address) =>
  `syncrate-bridge-v1:${owner.toLowerCase()}`;
export function decodeBridgeStore(raw: string | null): BridgeStore {
  try {
    const v = JSON.parse(raw ?? "null");
    const record = (r: unknown): boolean =>
      Boolean(
        r &&
          typeof r === "object" &&
          [8453, 4663].includes(Reflect.get(r, "chainId")) &&
          /^0x[\da-f]{64}$/i.test(Reflect.get(r, "hash")) &&
          ["dispatchHash", "sourceHash"].every(
            (key) =>
              Reflect.get(r, key) === undefined ||
              /^0x[\da-f]{64}$/i.test(Reflect.get(r, key)),
          ),
      );
    if (
      v?.version !== 1 ||
      !Array.isArray(v.transfers) ||
      v.transfers.length > 20 ||
      !v.transfers.every(record) ||
      (v.pending &&
        (!record(v.pending) ||
          !["approve", "bridge", "dispatch"].includes(v.pending.action)))
    )
      return emptyBridgeStore();
    return {
      version: 1,
      transfers: v.transfers.map((r: SavedBridge) => ({
        chainId: r.chainId,
        hash: r.hash,
        ...(r.dispatchHash ? { dispatchHash: r.dispatchHash } : {}),
      })),
      pending: v.pending
        ? {
            chainId: v.pending.chainId,
            hash: v.pending.hash,
            action: v.pending.action,
            ...(v.pending.sourceHash
              ? { sourceHash: v.pending.sourceHash }
              : {}),
          }
        : null,
    };
  } catch {
    return emptyBridgeStore();
  }
}
