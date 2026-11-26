# Robinhood-only user fee collection

**Cancelled November26:** owner discontinued Robinhood support. This proposal
was never implemented or deployed. No relay wallet or funding setup is required.
Historical recovery and liabilities remain covered in base-only-retirement.md.

Owner decision November23: collect all user-facing settlement fees on Robinhood;
do not sponsor them from Syncrate's revenue. This document is a development plan,
not an activated relayer or a deployed contract change.

## Current cause

The current engine stores a Robinhood request. Dispatching it pays the LayerZero
outbound fee on Robinhood. Base receives the message and stores a result in a
separate Base outbox. Its permissionless `dispatch` needs Base ETH for its payable
message fee and transaction gas. The frontend currently asks the user to fund and
sign that Base reply. Ordinary destination delivery itself requires no user claim
for accepted SGLD mints. Removing the small settlement note does not change this
transaction flow. Recovery controls remain until automatic settlement is proven.

## Proposed funded relay flow

1. Quote the Robinhood outbound delivery plus a bounded relay price covering Base
   transaction gas, the Base reply's LayerZero fee and the operator's service fee.
   Show a single estimated total on Robinhood; source transaction gas is still
   paid by the user's wallet. Use native ETH initially, with USDG principal kept
   separate. No unlimited fee approval or silent price increase.
2. Extend the existing upgradeable Robinhood engine with a payable entry point
   that preserves the original wallet as request owner/recipient, escrows the
   agreed relay fee per request and dispatches the source message atomically.
   A separate wrapper calling today's request function would incorrectly become
   the request owner; it is not a drop-in fix.
3. A dedicated, restricted operator service watches canonical requests, tracks
   actual Base receipt/results and dispatches only the authenticated result
   already stored by the verified Base controller. It uses its own Base working
   capital. Collecting ETH on Robinhood does not itself move ETH to Base.
4. On authenticated terminal result arrival, settle the pre-agreed operator fee
   on Robinhood and credit any refundable escrow to the original user. Quotes
   must bind chain, engine, wallet, request parameters, fee ceiling, expiry and
   replay-protected nonce. Payment rules for rejected and cancelled requests
   must reflect delivery costs already incurred without consuming USDG principal.
5. The UI follows settlement automatically, stays on Robinhood and shows success
   only after the actual accepted result and SGLD credit. A relayer outage leaves
   a visible pending state and genuine recovery path, not a fake success.

## Engineering and release gates

- Review current contract-repository main against deployed dac1784, append safe
  upgrade storage, and preserve pending requests, balances, roles and peer config.
  Existing immutable Base controller should remain unchanged if its permissionless
  dispatch suffices. No live upgrade, deployment or new signing key is performed
  by this frontend patch.
- Specify fee refund/cancellation/timeout rules, quote signer and relay identities,
  user escape paths and protected native-fee liabilities before deployment.
- Implement fee escrow and quote verification tests, replay/reentrancy/storage
  checks, and the bounded durable relay worker with idempotency, canonical receipt
  checks, gas ceilings, retry policy and low-balance monitoring.
- Configure an owner-controlled funded Base relay account and service credentials
  privately. Never reuse or expose the protocol admin's keystore. Owner must
  approve concrete costs and sign contract changes locally.
- Run native tests and fork rehearsals, then an owner-signed small live mint through
  both delivery legs before switching off user-driven reply controls.
- Existing rewards collectors pin the reviewed engine implementation and reject
  upgrades. Update and verify those identities/event semantics with the upgrade;
  preserve all existing points and new-mint campaign history. A contract upgrade
  without that coordination would make rewards data unavailable.

The presentation update removes the sentence about cross-chain settlement and
fees on both networks, while retaining redemption-fee and payout-queue information.
