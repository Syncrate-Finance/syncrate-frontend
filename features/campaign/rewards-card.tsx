"use client";
import { useAccount } from "wagmi";
import { useQuery } from "@tanstack/react-query";
import { USDC_CAMPAIGN, formatUsdc, type CampaignResponse } from "./model";
import { WalletControl } from "@/features/dashboard/shell";
import styles from "./rewards.module.css";
function date(value: string) {
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  }).format(new Date(value));
}
export function CampaignRewards() {
  const wallet = useAccount(),
    address = wallet.isConnected ? wallet.address?.toLowerCase() : undefined;
  const query = useQuery({
    queryKey: ["usdc-campaign", address],
    queryFn: async ({ signal }) => {
      const response = await fetch(
        "/api/v1/rewards" + (address ? "?address=" + address : ""),
        { cache: "no-store", signal },
      );
      if (!response.ok) throw Error("Rewards unavailable");
      return (await response.json()) as CampaignResponse;
    },
    refetchInterval: 60000,
    staleTime: 30000,
    retry: 1,
  });
  const data =
    query.data?.address === (address ?? null) ? query.data : undefined;
  const unavailable = query.isError || data?.status === "unavailable";
  const current =
    data?.periods.find((p) => p.state === "accruing") ??
    data?.periods.find((p) => p.state === "processing") ??
    data?.periods.find((p) => p.state === "scheduled") ??
    data?.periods.at(-1);
  const total = data?.periods
    .filter((p) => p.state === "finalized")
    .reduce((n, p) => n + BigInt(p.reward ?? "0"), 0n);
  return (
    <section className={styles.card} aria-labelledby="usdc-rewards-title">
      <div className={styles.heading}>
        <div>
          <span className={styles.eyebrow}>NEW MINTS · BASE + ROBINHOOD</span>
          <h2 id="usdc-rewards-title">USDC rewards</h2>
          <p>Mint SGLD and keep it in your wallet. No LP multiplier.</p>
        </div>
        <div className={styles.pool}>
          <strong>$200,000</strong>
          <span>Four weekly pools of $50,000</span>
        </div>
      </div>
      <div className={styles.metrics}>
        <div>
          <span>Estimated weekly USDC</span>
          <strong>
            {!address
              ? "—"
              : unavailable
                ? "Unavailable"
                : current?.reward !== null && current?.reward !== undefined
                  ? formatUsdc(current.reward)
                  : "—"}
          </strong>
          <small>
            {data?.status === "scheduled"
              ? "Starts Nov 23, 00:00 UTC"
              : unavailable
                ? "Verified reward data is temporarily unavailable"
                : current
                  ? `${date(current.start)} – ${date(current.end)} UTC`
                  : "Loading campaign…"}
          </small>
        </div>
        <div>
          <span>Finalized weekly rewards</span>
          <strong>
            {address && data && !unavailable
              ? formatUsdc(String(total ?? 0n))
              : "—"}
          </strong>
          <small>Paid manually after weekly verification</small>
        </div>
        <div>
          <span>Weekly allocation</span>
          <strong>{formatUsdc(USDC_CAMPAIGN.weeklyPool)}</strong>
          <small>Sunday, 00:00 UTC · Nov 29 – Dec 20</small>
        </div>
      </div>
      {!wallet.isConnected && (
        <div className={styles.connect}>
          <p>Connect your wallet to view your campaign rewards.</p>
          <WalletControl compact requiredChainId={null} />
        </div>
      )}
      {unavailable && (
        <button
          className={styles.retry}
          onClick={() => void query.refetch()}
          disabled={query.isFetching}
        >
          {query.isFetching ? "Refreshing…" : "Refresh rewards"}
        </button>
      )}
      {address && data && data.periods.some((p) => p.state === "finalized") && (
        <div className={styles.history}>
          <table>
            <caption>Your weekly USDC allocations</caption>
            <thead>
              <tr>
                <th>Week ending (UTC)</th>
                <th>USDC reward</th>
                <th>Payout method</th>
              </tr>
            </thead>
            <tbody>
              {data.periods
                .filter((p) => p.state === "finalized")
                .map((p) => (
                  <tr key={p.end}>
                    <td>{date(p.end)}</td>
                    <td>{p.reward !== null ? formatUsdc(p.reward) : "—"}</td>
                    <td>Manual payout</td>
                  </tr>
                ))}
            </tbody>
          </table>
        </div>
      )}
      <p className={styles.note}>
        Estimates can change until the weekly cutoff. Only new mints retained by
        their original minter qualify; ordinary transfers and redemptions reduce
        eligibility. A verified bridge to the same wallet preserves eligibility.
      </p>
      {data?.verifiedThrough && (
        <span className={styles.updated}>
          Verified through{" "}
          {new Date(data.verifiedThrough).toLocaleString("en-US", {
            timeZone: "UTC",
          })}{" "}
          UTC
        </span>
      )}
    </section>
  );
}
