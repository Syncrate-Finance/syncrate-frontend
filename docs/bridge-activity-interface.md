# Bridge and activity interface

The mint card and one shared Bridge & activity card replace separate recovery dashboards. Bridge transfers and Robinhood mint/redemption requests retain their original wallet-scoped storage and onchain validation. Recovery import forms sit inside small disclosures. The shared activity slot stays mounted when its parent disclosure closes, so closing the card does not discard pending request state. Robinhood recovery errors remain visible on Base.

Network selection stays inside Reown. Robinhood Chain's official compact feather asset is configured through AppKit's `chainImages` option and appears in the mint/bridge network label. USDG uses the issuer's token icon in both directions. Existing SGLD assets are unchanged.

Icon sources:

- Robinhood Chain official brand kit: https://docs.robinhood.com/chain/brand-guidelines/ and https://cdn.robinhood.com/robinhood_chain/brand_assets/robinhood-chain-brand-assets-v1.zip (`Robinhood_Avatar.jpg`, resized proportionally to 96px for the web without cropping or recoloring).
- USDG issuer brand resources: https://globaldollar.com/brand and https://424565.fs1.hubspotusercontent-na1.net/hubfs/424565/GDN_USDG_Token_32x32.png (unchanged).

A bridge uses one guided flow with separate wallet confirmations required by the existing contracts. Before committing, the app quotes the actual LayerZero endpoint using the configured application, authenticated peer, bridge payload shape and receive options. It checks ETH for the reviewed maximum delivery fee plus a conservative two-million-gas reserve across approval/commit/dispatch. Every actual transaction is also simulated, estimated and balance-checked before requesting a wallet signature.

After approval when necessary, the app commits the bridge, verifies its canonical receipt/event/outbox, and immediately requests the delivery signature using that exact committed message. It rechecks the quote against the reviewed fee ceiling and checks wallet/chain context before each signature. Browser refresh, rejected signing, RPC failures or a higher fee never create another bridge automatically. An interrupted transfer can be completed from activity using its original message.

Confirmed dispatch receipts are linked to their source transfer and verified against the wallet, calldata, message, event and canonical block. Activity shows In transit and a tracking link; retry sits behind a disclosure with the additional-fee warning. Destination `received(messageId)` remains the completion check; successful source transactions alone never report delivery. SGLD is automatically credited by the receiving contract, with no destination claim or destination gas needed for a normal bridge. No agent signing, unattended retry, contract change or relayer service is introduced. This is not an atomic one-transaction bridge; wallet confirmations and asynchronous DVN delivery remain required.

Reported test transaction `0xc749414059ee838b6c696ddcac2b227544933921647eb9b4e45c02820ab408bc` committed 0.1 SGLD on Base at block 60567633 for `0x6b29377777593010940020f64a7ba0df80da29f0`. Read-only verification at 2026-11-21T23:51:36Z matched its exact call, canonical receipt, event and outbox. No MessageDispatched event existed through Base block 60573593; Robinhood had not received its message. The owner must send that existing message, not create a replacement bridge. These observations do not prove subsequent delivery.

The screenshot's generic error was reproduced as an actual OutOfFunds simulation failure. At 2026-11-22T00:05Z the wallet had 0.0000050477290819 ETH on Base and its reviewed message value was 0.000213328204200345 ETH, before network gas. A balance-only state override made the exact dispatch simulation succeed. This was read-only, with no real funds, signed transaction or actual DVN delivery. The new pre-commit endpoint quote matched that existing outbox's fee to the rounding wei.

Existing dependency audit findings remain outside this change: one high, thirteen moderate and one low. No package/lockfile change or audit bypass is included.
