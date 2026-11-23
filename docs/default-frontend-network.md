# Default frontend network

Base (8453) is the first Reown/Wagmi network and AppKit's default, per the owner's November 23 update. Disconnected visitors see the Base SGLD/USDC/USDT mint card. A wallet connected to Robinhood Chain (4663) sees the Robinhood SGLD/USDG card. Unsupported networks see the Base card with its explicit switch action; no automatic wallet switch or signature is requested. This supersedes the earlier Robinhood-first preference.

The Base form remains mounted to preserve in-progress confirmation/recovery state, but its quote polling is disabled while hidden. Robinhood recovery stays mounted on Base as before. Header network selection remains inside Reown. Staking and legacy admin tools keep their explicit Base requirements. Portfolio balances continue following the connected wallet's actual chain.

This is frontend presentation and connection preference only. Contract addresses, ABIs, chain IDs, RPC destinations, fees, caps, bridge delivery and transaction handlers are unchanged.
