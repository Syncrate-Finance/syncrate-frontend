"use client";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowUpRight, Menu, X } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { APP_ORIGIN } from "@/config/site";
import type { PublicMetrics } from "@/features/metrics/types";
import styles from "./home-dark.module.css";

export function HomeNavigation() {
  const [open, setOpen] = useState(false);
  const menuButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const close = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        menuButton.current?.focus();
      }
    };
    document.addEventListener("keydown", close);
    return () => document.removeEventListener("keydown", close);
  }, [open]);
  return (
    <header className={styles.header}>
      <a href="/" aria-label="Syncrate home">
        <Image
          src="/logo.png"
          width={42}
          height={42}
          alt="Syncrate"
          priority
          className={styles.logo}
        />
      </a>
      <nav
        id="home-navigation"
        aria-label="Main navigation"
        className={`${styles.navigation} ${open ? styles.menuOpen : ""}`}
        onClick={() => setOpen(false)}
      >
        <Link href="/sgld">SGLD</Link>
        <Link href="/sysgld">sySGLD</Link>
        <a href="#transparency">Transparency</a>
        <a href="#faq">FAQs</a>
      </nav>
      <a className={styles.headerCta} href={APP_ORIGIN}>
        Open app <ArrowUpRight size={16} />
      </a>
      <button
        ref={menuButton}
        type="button"
        className={styles.menuButton}
        aria-label={open ? "Close menu" : "Open menu"}
        aria-expanded={open}
        aria-controls="home-navigation"
        onClick={() => setOpen(!open)}
      >
        {open ? <X /> : <Menu />}
      </button>
    </header>
  );
}

export function HomeMetrics() {
  const { data, isError, isPending } = useQuery<PublicMetrics>({
    queryKey: ["public-homepage-metrics"],
    queryFn: async ({ signal }) => {
      const r = await fetch("/api/v1/metrics", { signal, cache: "no-store" });
      if (!r.ok) throw Error("Metrics unavailable");
      return r.json();
    },
    staleTime: 30000,
    refetchInterval: 60000,
    refetchIntervalInBackground: false,
    retry: 1,
  });
  const fresh =
    data && !isError && Date.now() - Date.parse(data.observedAt) <= 120000;
  const cap =
    fresh && data.sgldMarketCap.state === "ready"
      ? data.sgldMarketCap.value
      : "—";
  return (
    <dl
      className={styles.metrics}
      aria-label="Syncrate in numbers"
      aria-busy={isPending}
    >
      <div>
        <dd>
          193 <span>oz</span>
        </dd>
        <dt>Total bullion inventory</dt>
      </div>
      <div>
        <dd>{cap}</dd>
        <dt>SGLD market cap</dt>
      </div>
      <div>
        <dd>
          1 <span>troy oz</span>
        </dd>
        <dt>Physical gold per SGLD</dt>
      </div>
      <div>
        <dd>24/7</dd>
        <dt>Onchain access</dt>
      </div>
    </dl>
  );
}
