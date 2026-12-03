"use client";
import { useQuery } from "@tanstack/react-query";
import { ArrowUpRight } from "lucide-react";
import type { PublicMetrics } from "@/features/metrics/types";
import styles from "./marketing.module.css";

const MARKET_CAP_STALE_GRACE_MS = 5 * 60_000;

export function HomepageNumbers() {
  const { data, isPending } = useQuery<PublicMetrics>({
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
    retry: 2,
    retryDelay: (attempt) => Math.min(1_000 * 2 ** attempt, 10_000),
    structuralSharing: (oldData, newData) => {
      const oldCapAge = oldData
        ? Date.now() - Date.parse(oldData.observedAt)
        : Infinity;
      if (
        oldData?.sgldMarketCap.state === "ready" &&
        newData.sgldMarketCap.state !== "ready" &&
        oldCapAge >= 0 &&
        oldCapAge <= MARKET_CAP_STALE_GRACE_MS
      ) {
        return {
          ...newData,
          observedAt: oldData.observedAt,
          sgldMarketCap: oldData.sgldMarketCap,
        };
      }
      return newData;
    },
  });
  const marketCapAge = data
    ? Date.now() - Date.parse(data.observedAt)
    : Infinity;
  const marketCap =
  isPending && !data
    ? null                   
    : data?.sgldMarketCap.state === "ready" &&
        marketCapAge <= MARKET_CAP_STALE_GRACE_MS
      ? data.sgldMarketCap.value
      : data?.sgldMarketCap.state === "ready"
        ? data.sgldMarketCap.value   
        : "—";

  return (
    <section className={styles.numbers} aria-labelledby="numbers-heading">
      <div className={styles.numbersHeading}>
        <h3 id="numbers-heading">The Numbers</h3>
      </div>
      <dl className={styles.numbersGrid} aria-busy={isPending}>
        <div>
          <dd>6,003 <span>grams</span></dd>
          <dt>Total vaulted gold</dt>
        </div>
        <div>
          <dd>{marketCap}</dd>
          <dt>
            <span>SGLD market cap</span>
            <a
              className={styles.metricExplorerLink}
              href="https://basescan.org/token/0x10C5E0643bCc6C915Cad0335f70A96c1532766eb"
              target="_blank"
              rel="noopener noreferrer"
            >
              Basescan <ArrowUpRight size={12} aria-hidden="true" />
            </a>
          </dt>
        </div>
      </dl>
    </section>
  );
}
