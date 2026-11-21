# Bridge and activity interface

The mint card and one shared Bridge & activity card replace separate recovery dashboards. Bridge transfers and Robinhood mint/redemption requests retain their original wallet-scoped storage and onchain validation. Recovery import forms sit inside small disclosures. The shared activity slot stays mounted when its parent disclosure closes, so closing the card does not discard pending request state. Robinhood recovery errors remain visible on Base.

Network selection stays inside Reown. Robinhood Chain's official compact feather asset is configured through AppKit's `chainImages` option and appears in the mint/bridge network label. USDG uses the issuer's token icon in both directions. Existing SGLD assets are unchanged.

Icon sources:

- Robinhood Chain official brand kit: https://docs.robinhood.com/chain/brand-guidelines/ and https://cdn.robinhood.com/robinhood_chain/brand_assets/robinhood-chain-brand-assets-v1.zip (`Robinhood_Avatar.jpg`, resized proportionally to 96px for the web without cropping or recoloring).
- USDG issuer brand resources: https://globaldollar.com/brand and https://424565.fs1.hubspotusercontent-na1.net/hubfs/424565/GDN_USDG_Token_32x32.png (unchanged).

A bridge still requires two wallet-signed transactions after any token approval: commit SGLD, then dispatch its existing message with an ETH delivery fee. The confirmed commit now opens activity and explicitly prompts Send delivery. Destination `received(messageId)` remains the completion check; a successful source transaction alone never reports delivery. Sending again pays another message fee, disclosed in the confirmation dialog. No automatic dispatch, signing, retry, contract change or relayer is introduced.

Reported test transaction `0xc749414059ee838b6c696ddcac2b227544933921647eb9b4e45c02820ab408bc` committed 0.1 SGLD on Base at block 60567633 for `0x6b29377777593010940020f64a7ba0df80da29f0`. Read-only verification at 2026-11-21T23:51:36Z matched its exact call, canonical receipt, event and outbox. No MessageDispatched event existed through Base block 60573593; Robinhood had not received its message. The owner must send that existing message, not create a replacement bridge. These observations do not prove subsequent delivery.
