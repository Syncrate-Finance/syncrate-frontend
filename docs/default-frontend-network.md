# Default frontend network

Robinhood Chain (4663) is the first Reown/Wagmi network and AppKit's default. Disconnected visitors see the Robinhood SGLD/USDG mint card with its read-only live gold quote and connection button. A connected Base wallet still sees the Base SGLD/USDC/USDT interface. Unsupported networks see the Robinhood card with its explicit switch action; no automatic wallet switch or signature is requested.

The Base form remains mounted to preserve in-progress confirmation/recovery state, but its quote polling is disabled while hidden. Robinhood recovery stays mounted on Base as before. Header network selection remains inside Reown. Staking and legacy admin tools keep their explicit Base requirements. Portfolio balances continue following the connected wallet's actual chain.

This is frontend presentation and connection preference only. Contract addresses, ABIs, chain IDs, RPC destinations, fees, caps, bridge delivery and transaction handlers are unchanged.
