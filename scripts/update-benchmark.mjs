#!/usr/bin/env node
/**
 * Weekly benchmark updater for shopify-dtc-tech-stack-2026.
 * Fetches live verified public datasets from:
 *   - https://dtclens.com/api/v1/public/benchmark.json
 *   - https://dtclens.com/api/v1/public/brand-summary?limit=200
 *   - https://adpulse.dtclens.com/api/public/discover.json
 */

import fs from "node:fs/promises";
import path from "node:path";

const BENCHMARK_URL = "https://dtclens.com/api/v1/public/benchmark.json";
const BRANDS_URL = "https://dtclens.com/api/v1/public/brand-summary?limit=600";
const DISCOVER_URL = "https://adpulse.dtclens.com/api/public/discover.json";

async function fetchJson(url, optional = false) {
  try {
    const res = await fetch(url, {
      headers: { "user-agent": "shopify-dtc-tech-stack-2026-updater/1.0" },
    });
    if (!res.ok) {
      throw new Error(`HTTP ${res.status} for ${url}`);
    }
    return await res.json();
  } catch (err) {
    if (optional) return null;
    throw err;
  }
}

function csvCell(val) {
  const s = String(val ?? "").replace(/\r?\n/g, " ");
  if (/[",]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function mdCell(val) {
  return String(val ?? "").replace(/\|/g, "\\|").replace(/\r?\n/g, " ");
}

async function main() {
  const [benchmark, brandRes, discover] = await Promise.all([
    fetchJson(BENCHMARK_URL, false),
    fetchJson(BRANDS_URL, false),
    fetchJson(DISCOVER_URL, true),
  ]);

  const brands = Array.isArray(brandRes?.brands) ? brandRes.brands : [];
  if (!benchmark?.ok || brands.length === 0) {
    throw new Error("Unexpected empty benchmark or brands payload");
  }

  const rootDir = path.resolve(import.meta.dirname, "..");
  const dataDir = path.join(rootDir, "data");
  await fs.mkdir(dataDir, { recursive: true });

  const snapshot = {
    source: "https://dtclens.com",
    generatedAt: new Date().toISOString(),
    totalBrands: benchmark.totalBrands ?? brands.length,
    sourceUpdatedAt: benchmark.updatedAt ?? null,
    categories: benchmark.categories ?? [],
    topThemes: benchmark.topThemes ?? [],
    topApps: benchmark.topApps ?? [],
    topPixels: benchmark.topPixels ?? [],
    adpulseDiscoverSummary: discover?.ok
      ? {
          boardsCount: discover.boardsCount ?? 0,
          adsCount: discover.adsCount ?? 0,
          brandsCount: discover.brandsCount ?? 0,
        }
      : null,
  };

  await fs.writeFile(
    path.join(dataDir, "benchmark.json"),
    `${JSON.stringify(snapshot, null, 2)}\n`,
    "utf8",
  );

  const csvHeader = [
    "store_domain",
    "store_title",
    "category",
    "theme_name",
    "currency",
    "price_min",
    "price_median",
    "price_max",
    "total_products",
    "discounted_products",
    "apps_count",
    "pixels_count",
    "app_ids",
    "pixel_ids",
    "outreach_score",
    "updated_at",
  ].join(",");

  const csvRows = brands.map((b) =>
    [
      csvCell(b.storeDomain),
      csvCell(b.storeTitle),
      csvCell(b.category),
      csvCell(b.themeName),
      csvCell(b.currency),
      csvCell(b.priceMin),
      csvCell(b.priceMedian),
      csvCell(b.priceMax),
      csvCell(b.totalProducts),
      csvCell(b.discountedProducts),
      csvCell(Array.isArray(b.appIds) ? b.appIds.length : 0),
      csvCell(Array.isArray(b.pixelIds) ? b.pixelIds.length : 0),
      csvCell(Array.isArray(b.appIds) ? b.appIds.join("|") : ""),
      csvCell(Array.isArray(b.pixelIds) ? b.pixelIds.join("|") : ""),
      csvCell(b.outreachScore),
      csvCell(b.updatedAt),
    ].join(","),
  );

  await fs.writeFile(
    path.join(dataDir, "shopify-brands-sample.csv"),
    `${[csvHeader, ...csvRows].join("\n")}\n`,
    "utf8",
  );

  const catTable = (benchmark.categories ?? [])
    .slice(0, 12)
    .map((c) => `| ${mdCell(c.category)} | ${c.count} | $${Number(c.medianPrice ?? 0).toFixed(2)} |`)
    .join("\n");

  const appsTable = (benchmark.topApps ?? [])
    .slice(0, 15)
    .map((a) => `| ${mdCell(a.name)} (\`${mdCell(a.id)}\`) | ${a.count} | ${a.sharePct}% |`)
    .join("\n");

  const pixelsTable = (benchmark.topPixels ?? [])
    .slice(0, 10)
    .map((p) => `| ${mdCell(p.name)} (\`${mdCell(p.id)}\`) | ${p.count} | ${p.sharePct}% |`)
    .join("\n");

  const brandTable = brands
    .slice(0, 25)
    .map(
      (b) =>
        `| [${mdCell(b.storeDomain)}](https://dtclens.com/brands/${encodeURIComponent(b.storeDomain)}) | ${mdCell(b.category)} | ${mdCell(b.themeName || "Custom")} | $${Number(b.priceMedian ?? 0).toFixed(2)} | ${(b.appIds || []).length} apps · ${(b.pixelIds || []).length} pixels |`,
    )
    .join("\n");

  const readme = `# Shopify DTC Tech Stack Benchmark 2026 (${snapshot.totalBrands} Verified Brands)

Open, weekly-refreshed empirical benchmark of Shopify DTC brand tech stacks, installed Shopify apps, paid acquisition pixels, theme architecture, and pricing tiers — powered by live storefront inspections from **[ShopLens](https://dtclens.com/stats/shopify-dtc-benchmark)**.

> Last refreshed: \`${snapshot.generatedAt}\` · Verified Shopify stores indexed: **${snapshot.totalBrands}**${discover?.ok ? ` · Curated Meta Ad Creatives: **${discover.adsCount}**` : ""}

---

## Files in This Dataset

- [\`data/benchmark.json\`](./data/benchmark.json) — Aggregated category pricing, theme share, top app adoption, and ad pixel penetration.
- [\`data/shopify-brands-sample.csv\`](./data/shopify-brands-sample.csv) — Store-level CSV breakdown of ${brands.length} verified Shopify DTC merchants.

---

## Vertical Categories & Median Pricing

| Category | Indexed Brands | Median Price |
| :--- | :---: | :---: |
${catTable}

---

## Top Shopify Apps Installed

| App | Stores | Adoption Rate |
| :--- | :---: | :---: |
${appsTable}

---

## Top Paid Social & Analytics Pixels

| Pixel | Stores | Adoption Rate |
| :--- | :---: | :---: |
${pixelsTable}

---

## Sample Verified Shopify Stores (Top 25)

| Domain | Category | Theme | Median Price | Detected Stack |
| :--- | :--- | :--- | :---: | :--- |
${brandTable}

---

## Free Tools, MCP Server & Chrome Extensions

- **Free Web Tools (No Login)**: [Shopify Theme Detector](https://dtclens.com/tools/shopify-theme-detector) · [Shopify App Detector](https://dtclens.com/tools/shopify-app-detector) · [Shopify CSV Fixer](https://dtclens.com/tools/shopify-csv-fixer) · [Stockout & Markdown Audit](https://dtclens.com/tools/shopify-stockout-audit)
- **Live MCP Server for AI Agents**: [\`YungeG/dtclens-mcp\`](https://github.com/YungeG/dtclens-mcp) (\`npx -y github:YungeG/dtclens-mcp\`)
- **ShopLens Chrome Extension**: [Chrome Web Store](https://chromewebstore.google.com/detail/gilbidopchlleliopglkmbhpdefcefng)
- **AdPulse Meta Ad Library Discover Hub**: [Winning DTC Ads](https://adpulse.dtclens.com/discover) · [Chrome Extension](https://chromewebstore.google.com/detail/bihldgkonnkekgpmlpijoabgblodfach)

## License

MIT
`;

  await fs.writeFile(path.join(rootDir, "README.md"), readme, "utf8");
  console.log(
    `Refreshed benchmark (${snapshot.totalBrands} totalBrands, ${brands.length} CSV rows)`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
