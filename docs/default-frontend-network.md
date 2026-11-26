# Default frontend network

Base (8453) is the only Reown/Wagmi network and AppKit's default, per the owner's November 26 retirement decision. Visitors see only the Base SGLD/USDC/USDT mint card. Wallets on other networks are asked to switch to Base; no automatic wallet switch or signature is requested. Robinhood mint and bridge controls are no longer mounted.

The Base form keeps its existing confirmation/recovery state. Header wallet connection remains inside Reown. Staking, portfolio and admin tools use Base. Historical Robinhood recovery references are retained for operators, separate from the supported site; see base-only-retirement.md.

This is frontend presentation and connection preference only. Contract addresses, ABIs, chain IDs, RPC destinations, fees, caps, bridge delivery and transaction handlers are unchanged.
