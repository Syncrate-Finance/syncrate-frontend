import { APP_ORIGIN } from "@/config/site";
import Image from "next/image";
import Link from "next/link";
import { GeistSans } from "geist/font/sans";
import {
  ArrowRight,
  ArrowUpRight,
  Coins,
  Vault,
  ClipboardCheck,
} from "lucide-react";
import { MarketingHeader } from "./interactions";
import { MarketingFooter } from "./footer";
import { PartnerMarquee } from "./partners";
import { SysgldIcon } from "./product-icon";
import { HomepageNumbers } from "./numbers";
import { listPublishedArticles } from "@/server/services/content";
import styles from "./marketing.module.css";
export async function MarketingHomepage() {
  let articles: Awaited<ReturnType<typeof listPublishedArticles>>["docs"] = [];
  let contentUnavailable = false;
  try {
    articles = (await listPublishedArticles()).docs.slice(0, 3);
  } catch {
    contentUnavailable = true;
  }
  return (
    <div
      className={`${styles.marketing} ${styles.homepage} ${GeistSans.variable}`}
    >
      <a href="#main-content" className={styles.skipLink}>
        Skip to content
      </a>
      <div className={styles.announcementBar} role="region" aria-label="Company announcement">
        <p>
          <strong>Syncrate secures $10M in Treasury Facility from Bolts Capital.</strong>
          <a
            href="https://x.com/Syncrate_Finance/status/REPLACE_WITH_POST_ID"
            target="_blank"
            rel="noopener noreferrer"
            aria-label="Read the full announcement on X"
          >
            Read the full announcement <ArrowUpRight size={13} aria-hidden="true" />
          </a>
        </p>
      </div>
      <MarketingHeader />
      <main id="main-content">
        <section
          className={`${styles.container} ${styles.hero}`}
          aria-labelledby="home-heading"
        >
          <div className={styles.heroCopy} style={{ gridColumn: "1 / -1" }}>
            <h1 id="home-heading">
              <span>Tokenized gold,</span>
              <span>
                built for <em>DeFi.</em>
              </span>
            </h1>
            <p className={styles.heroDescription}>
              Syncrate is building the infrastructe to make physical gold
              accessible and productive, while delivering transparent, gold-denomimated yield powered by
              gold financing.
            </p>
            <div className={styles.heroActions}>
              <Link href={APP_ORIGIN} className={styles.primaryButton}>
                Buy SGLD
              </Link>
            </div>
          </div>
        </section>
        <section
          className={`${styles.container} ${styles.backingSection}`}
          aria-label="Backed by Bolts Capital"
        >
          <span className={styles.backingLabel}>Backed by</span>
          <div className={styles.backingLockup}>
            <Image src="/bolts-capital.svg" width={32} height={38} alt="https://boltscapital.com" />
            <span className={styles.backerName}>
              <span>Bolts</span>
              <span>Capital</span>
            </span>
          </div>
        </section>
        <section className={styles.container} aria-label="Syncrate numbers">
          <HomepageNumbers />
        </section>
        <section
          id="products"
          className={`${styles.container} ${styles.products}`}
          aria-labelledby="products-heading"
        >
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>02</p>
              <h2 id="products-heading">
                Our Products
              </h2>
            </div>
          </div>
          <div className={styles.productGrid}>
            <article className={styles.sgldProduct}>
              <div className={styles.productTop}>
                <span className={styles.productLabel}></span>
                <span></span>
              </div>
              <div className={styles.sgldHeading}>
                <Image src="/SGLD-icon.png" width={74} height={74} alt="" />
                <h3>SGLD</h3>
              </div>
              <h4>
                Physical gold,
                <br />
                made accessible onchain.
              </h4>
              <p>
                Each Syncrate Gold (SGLD) is a direct ownership to 1 troy ounce of LMBA-certified
                physical gold bars, held in secure vaults with reputable
                custodians in the United Arab Emirates.
              </p>
              <div className={styles.productLinks}>
                <a className={styles.primaryButton} href={APP_ORIGIN}>
                  Buy SGLD
                </a>
                <Link className={styles.productInfoButton} href="#transparency">
                  Read our transparency reports
                </Link>
              </div>
              <div className={styles.productTechnical}>
                <a
                  href="https://basescan.org/token/0x10C5E0643bCc6C915Cad0335f70A96c1532766eb"
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  Basescan
                  <ArrowUpRight size={12} />
                </a>
              </div>
            </article>
            <article id="financing" className={styles.yieldProduct}>
              <div className={styles.productTop}>
                <span className={styles.productLabel}></span>
                <span></span>
              </div>
              <div className={styles.sgldHeading}>
                <SysgldIcon />
                <h3>sySGLD</h3>
              </div>
              <h4>
                Yield, funded by
                <br />
                the gold market.
              </h4>
              <p>
                sySGLD is Syncrate's yield-bearing gold asset, generating yield
                from short term gold leasing with reputable gold resellers and
                bullion banks in the UAE.
              </p>
              <div className={styles.productLinks}>
                <a className={styles.primaryButton} href={APP_ORIGIN + "/stake"}>
                  Mint sySGLD
                </a>
                <Link href="/sysgld" className={styles.productInfoButton}>
                  How it works
                </Link>
              </div>
            </article>
          </div>
        </section>
        <section
          id="audits"
          className={`${styles.container} ${styles.insights}`}
          aria-labelledby="audits-heading"
        >
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>03</p>
              <h2 id="audits-heading">Security</h2>
            </div>
            <p className={`${styles.sectionDescription} ${styles.securityStatement}`}>
              <strong>
                The SGLD token and minting contracts have been rigorously reviewed by
                independent third-party auditors. Multisig and deployer keys are stored
                across multiple brand-new devices that have never been connected to the internet.
              </strong>
            </p>
            </div>
          <div className={styles.documentList}>
            <a
              href="https://github.com/Syncrate-Finance/audits/blob/main/AstraSec-AuditReport-Syncrate-SGLD.pdf.pdf"
              target="_blank"
              rel="noopener noreferrer"
            >
              <span className={styles.documentNumber}></span>
              <div>
                <span className={styles.documentType}></span>
                <h3>SGLD Audit by AstraSec</h3>
                <p>This audit reports by AstraSec covered the SGLDToken and SyncrateEngine contracts.
                    Zero critial findings</p>
              </div>
              <ArrowUpRight size={22} strokeWidth={1.3} aria-hidden="true" />
            </a>
          </div>
        </section>
        <section
          id="approach"
          className={styles.approach}
          aria-labelledby="approach-heading"
        >
          <div className={styles.container}>
            <div className={styles.approachIntro}>
              <div>
                <p className={styles.eyebrow}>04</p>
                <h2 id="approach-heading">
                  Real gold.
                  <br />A connected system.
                </h2>
              </div>
            </div>
            <div className={styles.process}>
              {[
                {
                  number: "",
                  title: "Gold Sourcing",
                  copy: "The underlying gold backing SGLD and sySGLD is sourced directly from Sharjah Refinery through a partnership with Alluca Gold, a DMCC-licensed gold trading company.",
                  href: "#transparency",
                  cta: "See asset statements",
                  Icon: Coins,
                },
                {
                  number: "",
                  title: "Custody",
                  copy: "The underlying gold backing SGLD is held in secure custodial storage with Amanat Vaults, a leading custodian in the UAE.",
                  href: "#transparency",
                  cta: "See custody reports",
                  Icon: Vault,
                },
                {
                  number: "",
                  title: "Transparency",
                  copy: "Syncrate conducts bi-annual inventory audit with Bureau Veritas, ensuring every circulating SGLD and sySGLD is always backed by physical gold bars.",
                  href: APP_ORIGIN,
                  cta: "Read audit reports",
                  Icon: ClipboardCheck,
                },
              ].map(({ number, title, copy, href, cta, Icon }) => (
                <article key={title}>
                  <span className={styles.processNumber}>{number}</span>
                  <Icon
                    className={styles.processIcon}
                    size={28}
                    strokeWidth={1.1}
                  />
                  <h3>{title}</h3>
                  <p>{copy}</p>
                  <Link href={href}>
                    {cta}
                    <ArrowUpRight size={15} />
                  </Link>
                </article>
              ))}
            </div>
          </div>
        </section>
        <section
          id="transparency"
          className={styles.transparency}
          aria-labelledby="transparency-heading"
        >
          <div className={`${styles.container} ${styles.documentGrid}`}>
            <div className={styles.documentIntro}>
              <p className={styles.eyebrow}>05</p>
              <h2 id="transparency-heading">
                Transparency
                <br />
              </h2>
              <p>
                SGLD is built with transparency in mind. Our
                transparency dashboard brings the sourcing, custody and asset
                statement of Syncrate's gold bullion together.
              </p>
            </div>
            <div className={styles.documentList}>
              {[
                {
                  number: "01",
                  title: "Gold Audit Reports",
                  detail: "Conducted by Bureau Veritas",
                  href: "https://syncrate-1.gitbook.io/syncrate-docs/sgld/asset-verification",
                },
                {
                  number: "02",
                  title: "Asset Statements",
                  detail: "Prepared by Alluca Gold, our gold sourcing partner",
                  href: "/Syncrate_Gold_Procurement_Alluca_Gold.pdf",
                  type: "PDF",
                },
                
              ].map((doc) => (
                <a
                  key={doc.number}
                  href={doc.href}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  <span className={styles.documentNumber}>{doc.number}</span>
                  <div>
                    <span className={styles.documentType}>{doc.type}</span>
                    <h3>{doc.title}</h3>
                    <p>{doc.detail}</p>
                  </div>
                  <ArrowUpRight size={22} strokeWidth={1.3} />
                </a>
              ))}

            </div>
          </div>
        </section>
        <section
          id="insights"
          className={`${styles.container} ${styles.insights}`}
          aria-labelledby="insights-heading"
        >
          <div className={styles.sectionHeading}>
            <div>
              <p className={styles.eyebrow}>06</p>
              <h2 id="insights-heading">Blog & News</h2>
            </div>
          </div>
          <div className={styles.insightGrid}>
            {[
              ...articles.map((article) => ({
                title: article.title,
                href: `/insights/${article.slug}`,
                label: "SYNCRATE INSIGHT",
                summary:
                  article.summary ??
                  "Read the latest perspective from Syncrate.",
              })),
              {
                title: "SGLD is live: gold, built for DeFi",
                href: "/blog/sgld-is-live",
                label: "Jul 2026",
                summary:
                  "SGLD is Syncrate’s tokenized gold asset, designed to bring gold onchain as a programmable financial primitive. our goal isn't just to wrap gold in a digital container - it's to make gold actively usable.",
              },
              {
                title: "Rethinking the gold thesis",
                href: "/blog/rethinking-the-gold-thesis",
                label: "Sept 2026",
                summary:
                  "Gold is the ultimate financial escape hatch. For centuries, its core value proposition has been structural independence: a non-sovereign store of value that carries zero counterparty risk and absolute preservation.",
              },
            ]
              .slice(0, 3)
              .map((article, index) => (
                <Link
                  key={article.href}
                  href={article.href}
                  className={styles.insightCard}
                >
                  <span className={styles.eyebrow}>{article.label}</span>
                  <h3>{article.title}</h3>
                  <p>{article.summary}</p>
                  <div>
                    <span>Read the full blog</span>
                  </div>
                  <span className={styles.articleNumber} aria-hidden="true">
                    {String(index + 1).padStart(2, "0")}
                  </span>
                </Link>
              ))}
          </div>
        </section>
        <PartnerMarquee />
      </main>

      <MarketingFooter />
    </div>
  );
}
