import Image from "next/image";
import Link from "next/link";
import { Plus } from "lucide-react";
import { GeistSans } from "geist/font/sans";
import { APP_ORIGIN } from "@/config/site";
import { HomeNavigation, HomeMetrics } from "./home-controls";
import styles from "./home-dark.module.css";

// Replace with the fundraising announcement permalink when published.
const BOLTS_ANNOUNCEMENT_URL = "https://x.com";

const documents = [
  {
    label: "Smart contract audit",
    title: "AstraSec",
    href: "https://github.com/Syncrate-Finance/audits/blob/main/AstraSec-AuditReport-Syncrate-SGLD.pdf.pdf",
  },
  {
    label: "Physical gold",
    title: "Asset statement",
    href: "/Syncrate_Gold_Procurement_Alluca_Gold.pdf",
  },
  {
    label: "Gold inventory",
    title: "Bureau Veritas",
    href: "/Syncrate_Gold_Bureau_Veritas_Audit_Jun_2026.pdf",
  },
];
const partners = [
  { name: "Alluca Gold", image: "/alluca.png" },
  { name: "Chainlink", image: "/chainlink.PNG" },
  { name: "Amanat Vaults", image: "/amanat.png" },
  { name: "Saffron", image: "/saffron.PNG" },
  { name: "Uniswap", image: "/uniswap.PNG" },
  { name: "Bureau Veritas", image: "/veritas.png" },
];

export function MarketingHomepage() {
  return (
    <div className={`${styles.page} ${GeistSans.variable}`}>
      <a className={styles.skip} href="#main-content">
        Skip to content
      </a>
      <HomeNavigation />
      <main id="main-content">
        <section className={styles.hero} aria-labelledby="home-heading">
          <div className={styles.corners} aria-hidden="true">
            {[0, 1, 2, 3].map((n) => (
              <div key={n} className={styles.corner}>
                <i />
                <i />
                <i />
              </div>
            ))}
          </div>
          <div className={styles.heroContent}>
            <p className={styles.kicker}>PHYSICAL GOLD. DIGITAL FREEDOM.</p>
            <h1 id="home-heading">
              Gold, built for
              <br />
              <span>what comes next.</span>
            </h1>
            <p className={styles.heroDescription}>
              Real gold in your wallet.
              <br />
              Hold it. Move it. Put it to work.
            </p>
            <div className={styles.actions}>
              <a className={styles.primary} href={APP_ORIGIN}>
                Buy SGLD
              </a>
              <Link className={styles.secondary} href="/sgld">
                Discover SGLD
              </Link>
            </div>
          </div>
          <div className={styles.backing}>
            <span>Backed by</span>
            <a
              href={BOLTS_ANNOUNCEMENT_URL}
              target="_blank"
              rel="noopener noreferrer"
              aria-label="Bolts Capital"
            >
              <Image src="/bolts-capital.svg" width={32} height={38} alt="" />
              <span className={styles.backerName}>
                <span>bolts</span>
                <span>capital</span>
              </span>
            </a>
          </div>
          <HomeMetrics />
        </section>
        <section
          id="products"
          className={`${styles.container} ${styles.products}`}
          aria-labelledby="products-heading"
        >
          <div className={styles.sectionIntro}>
            <p className={styles.kicker}>THE GOLD. THE POSSIBILITIES.</p>
            <h2 id="products-heading">
              An enduring asset.
              <br />
              <span>A new way to hold it.</span>
            </h2>
          </div>
          <article className={styles.product}>
            <div className={styles.productCopy}>
              <span className={styles.assetLabel}>
                <Image src="/SGLD-icon.png" width={32} height={32} alt="" />{" "}
                SGLD
              </span>
              <h3>
                Real gold.
                <br />
                Always within reach.
              </h3>
              <p>
                One SGLD represents one troy ounce of physical gold, held in
                secure custody in the UAE. Own a fraction. Transfer it onchain.
                Make gold part of your everyday portfolio.
              </p>
              <div className={styles.actions}>
                <a className={styles.primary} href={APP_ORIGIN}>
                  Explore SGLD
                </a>
                <Link className={styles.textLink} href="/sgld">
                  Learn more
                </Link>
              </div>
            </div>
            <div className={styles.goldVisual}>
              <Image
                src="/images/gold-bullion-still.webp"
                fill
                sizes="(max-width: 760px) 100vw, 50vw"
                alt="Physical gold bullion bars"
                className={styles.goldPhoto}
              />
              <div className={styles.coin}>
                <Image
                  src="/SGLD-icon.png"
                  width={244}
                  height={244}
                  sizes="(max-width: 760px) 160px, 244px"
                  alt="Syncrate Gold SGLD"
                />
              </div>
              <span className={styles.visualCaption}>
                PHYSICAL VALUE. ONCHAIN POSSIBILITIES.
              </span>
            </div>
          </article>
          <article className={`${styles.product} ${styles.yieldProduct}`}>
            <div className={styles.yieldVisual} aria-hidden="true">
              <div className={styles.orbit} />
              <div className={styles.orbit} />
              <div className={styles.orbit} />
              <Image
                src="/sySGLD-icon.png"
                width={230}
                height={230}
                sizes="(max-width: 760px) 160px, 230px"
                alt=""
              />
              <span className={styles.term}>30 DAYS / 90 DAYS</span>
            </div>
            <div className={styles.productCopy}>
              <span className={styles.assetLabel}>
                <Image src="/sySGLD-icon.png" width={32} height={32} alt="" />{" "}
                sySGLD
              </span>
              <h3>
                Earn on
                <br />
                your gold.
              </h3>
              <p>
                Stake SGLD for 30 or 90 days and receive sySGLD. Yield comes
                from gold leasing with vetted counterparties and is paid in
                SGLD.
              </p>
              <div className={styles.actions}>
                <a className={styles.primary} href={APP_ORIGIN + "/stake"}>
                  Explore sySGLD
                </a>
                <Link className={styles.textLink} href="/sysgld">
                  How it works
                </Link>
              </div>
            </div>
          </article>
        </section>
        <section
          id="transparency"
          className={`${styles.container} ${styles.verification}`}
          aria-labelledby="verify-heading"
        >
          <div className={styles.verifyHeading}>
            <div>
              <p className={styles.kicker}>TRANSPARENCY, BUILT IN.</p>
              <h2 id="verify-heading">
                Real gold.
                <br />
                <span>Open to verification.</span>
              </h2>
            </div>
            <p>
              Explore the gold behind SGLD
              <br />
              and the contracts that power it.
            </p>
          </div>
          <div id="audits" className={styles.documents}>
            {documents.map((d) => (
              <a
                key={d.title}
                href={d.href}
                target="_blank"
                rel="noopener noreferrer"
              >
                <span>{d.label}</span>
                <h3>{d.title}</h3>
              </a>
            ))}
          </div>
          <a
            className={styles.contractLink}
            href="https://basescan.org/token/0x10C5E0643bCc6C915Cad0335f70A96c1532766eb"
            target="_blank"
            rel="noopener noreferrer"
          >
            View the SGLD contract
          </a>
        </section>
        <section className={styles.partners} aria-labelledby="partners-heading">
          <h2 id="partners-heading">Building with</h2>
          <div className={styles.partnerWindow}>
            <div className={styles.partnerTrack}>
              {[false, true].map((duplicate) => (
                <ul
                  key={String(duplicate)}
                  aria-hidden={duplicate ? true : undefined}
                  aria-label={duplicate ? undefined : "Syncrate ecosystem"}
                >
                  {partners.map((p) => (
                    <li key={p.name}>
                      <Image
                        src={p.image}
                        width={140}
                        height={55}
                        alt={duplicate ? "" : p.name}
                      />
                    </li>
                  ))}
                </ul>
              ))}
            </div>
          </div>
        </section>
        <section
          id="faq"
          className={`${styles.container} ${styles.faq}`}
          aria-labelledby="faq-heading"
        >
          <div>
            <p className={styles.kicker}>A LITTLE MORE CLARITY.</p>
            <h2 id="faq-heading">
              Gold.
              <br />
              <span>Simply explained.</span>
            </h2>
          </div>
          <div className={styles.questions}>
            {[
              [
                "What is SGLD?",
                "SGLD is Syncrate’s gold-backed token. Each token represents one troy ounce of physical gold held in secure custody in the UAE, and can be held and transferred in your wallet.",
              ],
              [
                "How do I buy SGLD?",
                "Open the Syncrate app, connect your wallet on Base, and mint SGLD with USDC or USDT. You can also redeem SGLD through the app.",
              ],
              [
                "How does sySGLD earn yield?",
                "When you stake SGLD, the underlying gold is leased to vetted counterparties. Interest collected from those leases funds yield paid in SGLD. Yield is variable, and withdrawals follow your chosen 30 or 90 day term.",
              ],
            ].map(([q, a]) => (
              <details key={q}>
                <summary>
                  {q}
                  <Plus size={20} aria-hidden="true" />
                </summary>
                <p>{a}</p>
              </details>
            ))}
          </div>
        </section>
        <section className={styles.finalCta}>
          <div className={styles.ctaGlow} aria-hidden="true" />
          <h2>
            Your gold.
            <br />
            <span>Your next move.</span>
          </h2>
          <a className={styles.primary} href={APP_ORIGIN}>
            Open the app
          </a>
        </section>
      </main>
      <footer className={styles.footer}>
        <a href="/" aria-label="Syncrate home">
          <Image
            src="/logo.png"
            width={38}
            height={38}
            alt="Syncrate"
            className={styles.logo}
          />
        </a>
        <nav aria-label="Footer navigation">
          <Link href="/insights">Insights</Link>
          <a href="https://syncrate-1.gitbook.io/syncrate-docs/">
            Documentation
          </a>
          <a href="mailto:team@syncrate.org">Talk to our team</a>
          <a href="https://x.com/syncratefinance">X</a>
          <Link href="/terms">Terms & disclosures</Link>
        </nav>
        <span>© {new Date().getFullYear()} Syncrate</span>
      </footer>
    </div>
  );
}
