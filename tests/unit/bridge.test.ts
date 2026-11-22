import { test } from "node:test";
import assert from "node:assert/strict";
import {
  encodeFunctionData,
  encodeAbiParameters,
  encodeEventTopics,
  keccak256,
  type Address,
  type Hash,
  type PublicClient,
  parseAbi,
  pad,
} from "viem";
import {
  bridgeAbi,
  bridgeContract,
  bridgePayload,
  readBridgeTransfer,
  decodeBridgeStore,
  emptyBridgeStore,
  bridgeStoreKey,
  type BridgeChain,
  quoteBridgeDelivery,
  readBridgeDispatch,
} from "../../features/swap/bridge-model";
import { RECEIVE_OPTIONS, rhAbi } from "../../features/swap/robinhood-model";
const owner = "0x1111111111111111111111111111111111111111" as Address,
  other = "0x2222222222222222222222222222222222222222" as Address;
const hash = `0x${"aa".repeat(32)}` as Hash,
  id = `0x${"bb".repeat(32)}` as Hash,
  blockHash = `0x${"cc".repeat(32)}` as Hash;
function fixture(chain: BridgeChain) {
  const amount = 10n ** 18n,
    payload = bridgePayload(chain, id, owner, amount),
    messageId = keccak256(payload),
    eventName = chain === 8453 ? "BackingLocked" : "BridgeBurned";
  const tx = {
    hash,
    from: owner,
    to: bridgeContract(chain) as Address,
    value: 0n,
    input: encodeFunctionData({
      abi: bridgeAbi,
      functionName: chain === 8453 ? "bridgeToRobinhood" : "bridgeToBase",
      args: [amount, owner],
    }),
  };
  const receipt = {
    transactionHash: hash,
    status: "success",
    blockNumber: 100n,
    blockHash,
    logs: [
      {
        address: bridgeContract(chain),
        topics: encodeEventTopics({
          abi: bridgeAbi,
          eventName,
          args: { id, recipient: owner },
        }),
        data: encodeAbiParameters(
          [{ type: "uint256" }, { type: "bytes32" }],
          [amount, messageId],
        ),
      },
    ],
  };
  const source = {
    getChainId: async () => chain,
    getTransaction: async () => tx,
    getTransactionReceipt: async () => receipt,
    getBlock: async () => ({ hash: blockHash }),
    readContract: async () => payload,
  };
  const destination = {
    getChainId: async () => (chain === 8453 ? 4663 : 8453),
    readContract: async () => false,
  };
  return {
    source: source as unknown as PublicClient,
    destination: destination as unknown as PublicClient,
    tx,
    receipt,
    payload,
  };
}
test("both bridge directions bind the user's exact transaction, receipt and authenticated outbox", async () => {
  for (const chain of [8453, 4663] as const) {
    const f = fixture(chain);
    const t = await readBridgeTransfer(
      f.source,
      f.destination,
      chain,
      hash,
      owner,
    );
    assert.equal(t.amount, 10n ** 18n);
    assert.equal(t.delivered, false);
    assert.equal(t.messageId, keccak256(f.payload));
  }
  assert.notEqual(
    bridgePayload(8453, id, owner, 1n),
    bridgePayload(4663, id, owner, 1n),
  );
});
test("foreign-wallet, redirected, substituted and reorged transfers cannot fund a dispatch", async () => {
  {
    const f = fixture(8453);
    await assert.rejects(
      readBridgeTransfer(f.source, f.destination, 8453, hash, other),
    );
  }
  {
    const f = fixture(8453);
    f.tx.to = other;
    await assert.rejects(
      readBridgeTransfer(f.source, f.destination, 8453, hash, owner),
    );
  }
  {
    const f = fixture(8453);
    f.tx.input = encodeFunctionData({
      abi: bridgeAbi,
      functionName: "bridgeToRobinhood",
      args: [10n ** 18n, other],
    });
    await assert.rejects(
      readBridgeTransfer(f.source, f.destination, 8453, hash, owner),
    );
  }
  {
    const f = fixture(4663);
    f.receipt.blockHash = id;
    await assert.rejects(
      readBridgeTransfer(f.source, f.destination, 4663, hash, owner),
    );
  }
  {
    const f = fixture(4663);
    f.source.readContract = (async () => "0x") as never;
    await assert.rejects(
      readBridgeTransfer(f.source, f.destination, 4663, hash, owner),
      /outbox/,
    );
  }
  {
    const f = fixture(8453);
    f.receipt.logs = [];
    await assert.rejects(
      readBridgeTransfer(f.source, f.destination, 8453, hash, owner),
    );
  }
});
test("bridge recovery is wallet scoped, bounded and rejects unknown networks or pending actions", () => {
  assert.notEqual(bridgeStoreKey(owner), bridgeStoreKey(other));
  const valid = {
    version: 1,
    transfers: [{ chainId: 8453, hash }],
    pending: { chainId: 4663, hash, action: "bridge" },
  };
  assert.deepEqual(decodeBridgeStore(JSON.stringify(valid)), valid);
  for (const bad of [
    null,
    "no",
    JSON.stringify({ ...valid, transfers: [{ chainId: 1, hash }] }),
    JSON.stringify({
      ...valid,
      pending: { chainId: 4663, hash, action: "mint" },
    }),
    JSON.stringify({ ...valid, transfers: Array(21).fill(valid.transfers[0]) }),
  ])
    assert.deepEqual(decodeBridgeStore(bad), emptyBridgeStore());
});

test("pre-commit delivery quote uses the actual route, sender and exact bridge message on both chains", async () => {
  for (const chain of [8453, 4663] as const) {
    const target = chain === 8453 ? 4663 : 8453,
      endpoint = other,
      nonce = 7n,
      amount = 10n ** 17n;
    const nextId = keccak256(
      encodeAbiParameters(
        [{ type: "uint32" }, { type: "address" }, { type: "uint256" }],
        [chain === 8453 ? 30184 : 30416, bridgeContract(chain), nonce + 1n],
      ),
    );
    let quoted = false;
    const source = {
      getChainId: async () => chain,
      getBlockNumber: async () => 1000n,
      readContract: async (call: any) => {
        assert.equal(call.blockNumber, chain === 8453 ? 1000n : 968n);
        if (call.functionName === "nonce") return nonce;
        if (call.functionName === "endpoint") return endpoint;
        if (call.functionName === "peers") return pad(bridgeContract(target));
        assert.equal(call.address, endpoint);
        assert.equal(call.functionName, "quote");
        assert.deepEqual(call.args, [
          {
            dstEid: chain === 8453 ? 30416 : 30184,
            receiver: pad(bridgeContract(target)),
            message: bridgePayload(chain, nextId, owner, amount),
            options: RECEIVE_OPTIONS,
            payInLzToken: false,
          },
          bridgeContract(chain),
        ]);
        quoted = true;
        return { nativeFee: 1001n, lzTokenFee: 0n };
      },
    } as unknown as PublicClient;
    assert.equal(
      await quoteBridgeDelivery(source, chain, owner, amount),
      1102n,
    );
    assert.equal(quoted, true);
  }
});
test("wrong networks, changed peers and unsupported fees stop the bridge fee review", async () => {
  const source: any = {
    getChainId: async () => 8453,
    getBlockNumber: async () => 1000n,
    readContract: async ({ functionName }: any) =>
      functionName === "nonce"
        ? 1n
        : functionName === "endpoint"
          ? other
          : functionName === "peers"
            ? id
            : { nativeFee: 100n, lzTokenFee: 0n },
  };
  await assert.rejects(quoteBridgeDelivery(source, 4663, owner, 1n), /network/);
  await assert.rejects(quoteBridgeDelivery(source, 8453, owner, 1n), /route/);
  source.readContract = async ({ functionName }: any) =>
    functionName === "nonce"
      ? 1n
      : functionName === "endpoint"
        ? other
        : functionName === "peers"
          ? pad(bridgeContract(4663))
          : { nativeFee: 100n, lzTokenFee: 1n };
  await assert.rejects(
    quoteBridgeDelivery(source, 8453, owner, 1n),
    /unavailable/,
  );
});
test("delivery status requires the exact wallet call, message event and canonical receipt", async () => {
  const eventAbi = parseAbi([
    "event MessageDispatched(bytes32 indexed messageId,bytes32 indexed guid)",
  ]);
  for (const chain of [8453, 4663] as const) {
    const f = fixture(chain),
      messageId = keccak256(f.payload),
      guid = id;
    f.tx.value = 1n;
    f.tx.input = encodeFunctionData({
      abi: rhAbi,
      functionName: "dispatch",
      args: [messageId, RECEIVE_OPTIONS],
    });
    f.receipt.logs = [
      {
        address: bridgeContract(chain),
        topics: encodeEventTopics({
          abi: eventAbi,
          eventName: "MessageDispatched",
          args: { messageId, guid },
        }),
        data: "0x",
      },
    ] as never;
    assert.deepEqual(
      await readBridgeDispatch(f.source, chain, hash, messageId, owner),
      { guid, hash },
    );
    await assert.rejects(
      readBridgeDispatch(f.source, chain, hash, messageId, other),
      /wallet/,
    );
    await assert.rejects(
      readBridgeDispatch(f.source, chain, hash, id, owner),
      /message/,
    );
    f.receipt.blockHash = id;
    await assert.rejects(
      readBridgeDispatch(f.source, chain, hash, messageId, owner),
      /canonical/,
    );
    f.receipt.blockHash = blockHash;
    f.receipt.logs = [];
    await assert.rejects(
      readBridgeDispatch(f.source, chain, hash, messageId, owner),
      /event/,
    );
  }
});
test("refresh retains the bridge-to-delivery link without trusting malformed send hashes", () => {
  const record = {
    version: 1,
    transfers: [{ chainId: 8453, hash, dispatchHash: id }],
    pending: { chainId: 8453, hash: id, sourceHash: hash, action: "dispatch" },
  };
  assert.deepEqual(decodeBridgeStore(JSON.stringify(record)), record);
  assert.deepEqual(
    decodeBridgeStore(
      JSON.stringify({
        ...record,
        transfers: [{ chainId: 8453, hash, dispatchHash: "bad" }],
      }),
    ),
    emptyBridgeStore(),
  );
  assert.deepEqual(
    decodeBridgeStore(
      JSON.stringify({
        ...record,
        pending: { ...record.pending, sourceHash: "bad" },
      }),
    ),
    emptyBridgeStore(),
  );
});
