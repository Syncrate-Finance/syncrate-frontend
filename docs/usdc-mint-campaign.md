# New-mint USDC campaign

**STOPPED by owner November26 at16:43:21UTC.** No new USDC accrual or future
weekly allocation is offered. The public promotion is removed; the API returns
stopped metadata. Original policy and chain records below remain historical.
Use `--audit-stopped --output FILE` for verified pre-stop weights only. Payout
exports are closed until historical settlement is reviewed. See base-only-retirement.md.

Owner-approved policy, November 22, 2026. This campaign is separate from Sync
Points. Existing points, old awards, Sunday workflows and LP multipliers are
unchanged and never enter the USDC calculation.

## Schedule and eligibility

Start: **November 23, 2026 at 00:00 UTC**. Allocate **50,000 USDC** at each
Sunday cutoff: November 29, December 6, December 13 and December 20, 00:00 UTC.
The first interval is six days. The total budget is 200,000 USDC. Amounts use
six decimal integer units; an empty interval leaves its pool unallocated.

Only successful new mints completed after launch and retained in the minter's
own wallet qualify. Base engine `SGLDMinted` and accepted Robinhood mint results
are the issuance sources. A Robinhood request submitted before launch but minted
after launch qualifies at completion. Minting to a different recipient does not.
Admin token mints, escrow mints, old holdings, purchases, incoming transfers and
LP positions do not create eligibility. There is no LP multiplier.

Outgoing transfers consume eligible units first, up to the transferred amount.
Incoming tokens never restore that credit. Self-transfers preserve it. This is
an explicit conservative accounting rule for fungible balances, not an attempt
to identify individual token units. Staking or LP deposits are outgoing transfers.
Redemptions stop earning immediately. A rejected Robinhood redemption restores
only the eligible credit previously removed, without earning while pending.

Authenticated bridges to the same address carry only that wallet's remaining
eligible credit, once. No earning occurs while the bridge is pending. Delivery
does not count as another new mint. Bridging to a different recipient forfeits
eligibility. The Base backing controller is never rewarded for escrow holdings.
Per-chain log order and authenticated bridge causality take precedence over
independent chain clocks. A delivery with an earlier timestamp is clamped to its
source timestamp; later operations on that chain retain their causal order.
At a cutoff crossing, verified native balances are reconciled to that same causal
cutoff by undoing only the verified transfers shifted beyond it. This prevents
an earlier destination clock from double counting a bridge or invalidating a
legitimate allocation. The manifest includes the Base history-proof anchor.

Each wallet's weight is eligible SGLD multiplied by seconds held inside the
interval, aggregated across Base and Robinhood. Reward = weekly pool multiplied
by wallet weight divided by all eligible weight. Integer remainders go to the
largest fractional remainders, with address order resolving ties. The allocated
total equals exactly 50,000 USDC when at least one wallet qualifies.

## Dashboard and verification

`app.syncrate.org/points` adds a USDC card alongside the existing points UI.
`GET /api/v1/rewards?address=0x...` projects only that wallet's public rewards.
Requests without an address expose campaign schedule/status only. Estimates
refresh every minute and can change until cutoff. Weekly amounts become finalized
only when both chains have finalized the full cutoff. The API uses a common
finalized timestamp and half-open intervals, so boundary events belong to the
next week. No wallet signature or server signing key is required.
At a Sunday boundary, a new week's estimate remains unavailable until verified
chain data covers that week; an earlier observation is never shown as zero.

The collector replays relevant events and verifies receipts, contract identities,
anchors, token supply and account balances. Robinhood replays all native SGLD
events from its proxy birth and reconciles against a recent supported state
anchor; this avoids fake historical account reads on a non-archive RPC. Base
checks opening and closing account state. Failed ranges are retried/subdivided,
never skipped. Unexpected upgrades fail closed pending review. Missing data means
Unavailable, not zero rewards. Complete source data remains an operational
requirement. Cached public records accelerate recomputation; cache loss cannot
erase earnings because the public events can be replayed.

Default endpoints are public Base PublicNode and the official Robinhood RPC.
Optional server-only `REWARDS_BASE_RPC_URL` and `REWARDS_ROBINHOOD_RPC_URL` can
override them. Never use NEXT_PUBLIC variables for credential-bearing endpoints.
The existing `POINTS_RPC_URL` and old points backfill are not used by this campaign.
Public endpoints can rate-limit; monitor the rewards API after launch. A successful
prelaunch source rehearsal is not proof of future uptime or actual payouts.

## Manual payout operation

The owner collects addresses in their own spreadsheet and pays USDC themselves.
There is no claim contract, claim button, automatic transfer or funded-balance
assertion. A dashboard allocation does not mean a payment has been sent.

Run from this repository after a cutoff:

```sh
pnpm exec tsx scripts/campaign-rewards.ts --week 1 --output ./reward-exports/week-1
```

Choose weeks 1 through 4. The tool refuses unfinished/unfinalized intervals and
reconciles the same calculation used by the API. It writes a wallet/USDC CSV, a
JSON manifest with chain anchors and weights, and a SHA-256 digest. Review the
manifest and sum before paying. Use each immutable weekly manifest once; record
actual payment hashes separately and never infer payment from an allocation.
The owner chooses the payout chain and verifies the recipient address. These
exports contain public addresses, not a collection of user identity details.

Existing differing files are never overwritten. Identical partial exports can
complete missing companion files. A later verification may use a different recent
Robinhood reconciliation anchor, so export to a separate review directory rather
than overwrite an earlier manifest; compare awards and do not pay twice.

Read-only source rehearsal, without issuing awards or sending funds:

```sh
pnpm exec tsx scripts/campaign-rewards.ts --verify-sources
```

This uses a past 24-hour window. It does not change the actual campaign start or
create campaign earnings before November 23. Weekly calculation happens on demand
from the fixed cutoffs; there is no new scheduled funds-transfer job.
