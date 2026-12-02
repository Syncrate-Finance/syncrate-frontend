"use client";
import { useQuery } from "@tanstack/react-query";
import type { PublicMetrics } from "@/features/metrics/types";
import styles from "./marketing.module.css";

export function HomepageNumbers() {
  const { data, isError, isPending } = useQuery<PublicMetrics>({
    queryKey: ["public-homepage-metrics"],
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/v1/metrics", {
        signal,
        cache: "no-store",
      });
      if (!response.ok) throw new Error("Metrics unavailable");
      return response.json();
    },
    staleTime: 30_000,
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
    retry: 1,
  });
  const fresh =
    !isError &&
    data != null &&
    Date.now() - Date.parse(data.observedAt) <= 120_000;
  const marketCap =
    fresh && data.sgldMarketCap.state === "ready"
      ? data.sgldMarketCap.value
      : "—";

  return (
    <section className={styles.numbers} aria-labelledby="numbers-heading">
      <div className={styles.numbersHeading}>
        <h3 id="numbers-heading">The Numbers</h3>
      </div>
      <dl className={styles.numbersGrid} aria-busy={isPending}>
        <div>
          <dd>6.003 <span>kg</span></dd>
          <dt>Total bullion inventory</dt>
        </div>
        <div>
          <dd>{marketCap}</dd>
          <dt>SGLD market cap</dt>
        </div>
        <div>
          <dd>1 <span>troy oz</span></dd>
          <dt>Physical gold per SGLD</dt>
        </div>
        <div>
          <dd>24/7</dd>
          <dt>Available</dt>
        </div>
      </dl>
    </section>
  );
}
