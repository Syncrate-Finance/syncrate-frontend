# Base-only support and USDC campaign closure

Owner instruction November26: remove Robinhood entirely from the supported site,
and stop the USDC incentive campaign now. Fixed cutoff **2026-11-26 16:43:21 UTC**
(08:43:21 Pacific). This supersedes earlier Robinhood launch, fee-relayer and USDC
campaign plans. No relayer is being deployed or funded.

## Public application

Reown/Wagmi registers only Base. The app renders only the existing Base USDC/USDT
mint/redemption card. Robinhood mint, USDG selector and bridge controls are no longer
mounted or linked. Portfolio and live holdings read Base only; a wallet on another
chain is asked to switch to Base. SYNC points copy describes Base participation.
The USDC campaign card is removed and its public endpoint returns stopped metadata
without calculating new earnings, presenting a payout or inventing zero balances.

## Historical records and SYNC

Existing ledgers, awards, Base escrow exclusions and archived chain definitions
are retained for audit and recovery. This is not continued public network support.
The stopped USDC program is separate from SYNC points. No future $50k allocations
are promised or automatically finalized. Existing unpaid estimates and historical
records require reconciliation and an owner-reviewed settlement policy before
any payout export; they are not erased or silently reset to zero.
Read-only audit: `pnpm exec tsx scripts/campaign-rewards.ts --audit-stopped --output FILE`.
It verifies history through the fixed stop and writes weights/evidence only, with
no USDC allocations or payouts. Normal weekly payout export is explicitly closed.

SYNC continues on Base. For a week straddling the retirement, only verified RH
seconds before the cutoff remain eligible; Base seconds continue normally. Later
weeks use explicit Base-only v4 settlement and make no RH RPC request. v2/v3 old
records remain valid and immutable; v4 cannot precede retirement or revert to old
policies. The old Base archive-provider blocker is not bypassed and no missing
settlement is fabricated by this change.

## Onchain wind-down is separate

Removing the frontend does not pause contracts, retire token supply, release
backing escrow, refund USDG or close old packets. No agent transaction is sent.
Current public liabilities must be checked and operator recovery instructions
retained outside the normal site for users with old requests.

Do not blanket-pause the RH engine: `bridgeToBase` is guarded by `whenNotPaused`,
so that would stop an exit. Its admin can disable USDG as allowed collateral to
stop new mint requests while leaving other code paths intact. Do not blindly
pause the Base controller either: its pause rejects both Mint and Redeem request
processing, although Return handling precedes the pause check. A safe owner-signed
sequence depends on outstanding supply, intents, queues and in-flight messages.
Source code is pinned at dac1784; no roles, peers, caps or implementations change
in this frontend/support-policy release.

Permissionless existing outbox dispatch and contract claim/refund paths remain
onchain. Old source transactions must be completed/recovered rather than replaced
by duplicate bridge requests. Any owner action needs a concrete reviewed command
and the owner's local signature. Never access an admin keystore or broadcast as
the agent. Preserve the public snapshot and recovery handoff before operations.
