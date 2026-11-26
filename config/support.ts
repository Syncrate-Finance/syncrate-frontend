/** Owner ended Robinhood support and the USDC campaign at this fixed cutoff. */
export const ROBINHOOD_SUPPORT_ENDED_AT = "2026-11-26T16:43:21.000Z";
export const USDC_CAMPAIGN_STOPPED_AT = ROBINHOOD_SUPPORT_ENDED_AT;
export const robinhoodSupportEnd =
  Date.parse(ROBINHOOD_SUPPORT_ENDED_AT) / 1000;
export function isSupportedChain(id: number | undefined): id is 8453 {
  return id === 8453;
}
export function robinhoodPointsWindow(start: number, end: number) {
  if (
    !Number.isSafeInteger(start) ||
    !Number.isSafeInteger(end) ||
    end <= start
  )
    throw Error("Invalid points window");
  return start >= robinhoodSupportEnd
    ? null
    : { start, end: Math.min(end, robinhoodSupportEnd) };
}
