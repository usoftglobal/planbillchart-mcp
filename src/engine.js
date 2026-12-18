import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const catalog = JSON.parse(readFileSync(path.join(__dirname, "data/catalog.json"), "utf8"));

export const SITE_BASE_URL = "https://planbillchart.com";
export const BIG_THREE_BENCHMARKS = catalog.bigThreeBenchmarks;
export const MVNOS = catalog.mvnos;
export const BROADBAND_PROVIDERS = catalog.broadband;

export function round2(n) {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function formatUsd(amount, decimals = 2) {
  const safe = Number.isFinite(amount) ? amount : 0;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(safe);
}

export function clampLines(lines) {
  const rounded = Math.round(Number(lines) || 1);
  if (rounded <= 1) return 1;
  if (rounded >= 5) return 5;
  return rounded;
}

function computeTierAnnualBaseUsd(tier, safeLines, useAnnualPrepay) {
  const idx = safeLines - 1;
  const regularTotalMonthly = tier.lineMonthlyUsd[idx];

  if (useAnnualPrepay && tier.annualMonthlyPerLineUsd > 0) {
    const annualPerLine = tier.annualMonthlyPerLineUsd * 12 * safeLines;
    return Math.min(annualPerLine, regularTotalMonthly * 12);
  }
  if (tier.introMonths > 0 && tier.introMonthlyPerLineUsd < regularTotalMonthly / safeLines) {
    const introTotal = tier.introMonthlyPerLineUsd * safeLines * tier.introMonths;
    const remainingMonths = Math.max(0, 12 - tier.introMonths);
    return introTotal + regularTotalMonthly * remainingMonths;
  }
  return regularTotalMonthly * 12;
}

export function calculateBigThreeBenchmark(lines = 1, preferredNetwork = "Any") {
  const idx = clampLines(lines) - 1;
  const matching =
    preferredNetwork === "Any"
      ? BIG_THREE_BENCHMARKS.carriers
      : BIG_THREE_BENCHMARKS.carriers.filter(
          (c) => c.network.toLowerCase() === preferredNetwork.toLowerCase()
        );
  const pool = matching.length > 0 ? matching : BIG_THREE_BENCHMARKS.carriers;

  const totals = pool.map((carrier) => {
    const base = carrier.lineMonthlyUsd[idx];
    const taxMultiplier = carrier.taxesIncluded
      ? 1
      : 1 + BIG_THREE_BENCHMARKS.avgPostpaidTaxRatePct / 100;
    const monthly = base * taxMultiplier;
    return { name: carrier.name, monthly, annual: monthly * 12 };
  });

  if (preferredNetwork !== "Any" && totals.length === 1) {
    return {
      carrierName: totals[0].name,
      monthlyOutOfPocketUsd: round2(totals[0].monthly),
      annualOutOfPocketUsd: round2(totals[0].annual),
    };
  }

  const avgMonthly = totals.reduce((sum, item) => sum + item.monthly, 0) / totals.length;
  return {
    carrierName: "Big 3 Postpaid Average (AT&T / Verizon / T-Mobile)",
    monthlyOutOfPocketUsd: round2(avgMonthly),
    annualOutOfPocketUsd: round2(avgMonthly * 12),
  };
}

export function selectBestTierForUsage(
  carrier,
  dataGbPerLine,
  requireHotspot = false,
  { lines = 1, priorityOnly = false, useAnnualPrepay = false } = {}
) {
  const safeLines = clampLines(lines);
  const candidates = carrier.tiers.filter((tier) => {
    const meetsData = tier.isUnlimited || tier.dataGb >= dataGbPerLine;
    const meetsHotspot = !requireHotspot || tier.hotspotGb > 0;
    const meetsPriority = !priorityOnly || tier.priorityData;
    return meetsData && meetsHotspot && meetsPriority;
  });
  if (candidates.length === 0) return null;

  return [...candidates].sort((a, b) => {
    const costDiff =
      computeTierAnnualBaseUsd(a, safeLines, useAnnualPrepay) -
      computeTierAnnualBaseUsd(b, safeLines, useAnnualPrepay);
    if (Math.abs(costDiff) > 0.005) return costDiff;
    if (a.isUnlimited !== b.isUnlimited) return a.isUnlimited ? -1 : 1;
    if (a.dataGb !== b.dataGb) return b.dataGb - a.dataGb;
    if (a.priorityData !== b.priorityData) return a.priorityData ? -1 : 1;
    return b.hotspotGb - a.hotspotGb;
  })[0];
}

export function compareMvnoAnnualTco({
  lines = 1,
  dataGbPerLine = 25,
  network = "Any",
  requireHotspot = false,
  priorityOnly = false,
  useAnnualPrepay = false,
  carrierSlugs = null,
} = {}) {
  const safeLines = clampLines(lines);
  const safeData = Math.max(1, Number(dataGbPerLine) || 1);
  const normNet =
    typeof network === "string" && ["verizon", "at&t", "att", "t-mobile", "tmobile"].includes(network.trim().toLowerCase())
      ? network.trim().toLowerCase() === "att"
        ? "AT&T"
        : network.trim().toLowerCase() === "tmobile"
          ? "T-Mobile"
          : network.trim().toLowerCase() === "verizon"
            ? "Verizon"
            : network.trim().toLowerCase() === "at&t"
              ? "AT&T"
              : "T-Mobile"
      : "Any";

  const benchmark = calculateBigThreeBenchmark(safeLines, normNet);
  const filterSlugs =
    Array.isArray(carrierSlugs) && carrierSlugs.length > 0
      ? new Set(carrierSlugs.map((s) => s.trim().toLowerCase()))
      : null;

  const plans = [];
  for (const carrier of MVNOS) {
    if (filterSlugs && !filterSlugs.has(carrier.slug.toLowerCase()) && !filterSlugs.has(carrier.id.toLowerCase())) {
      continue;
    }
    if (normNet !== "Any" && !carrier.networks.includes(normNet)) {
      continue;
    }
    const tier = selectBestTierForUsage(carrier, safeData, Boolean(requireHotspot), {
      lines: safeLines,
      priorityOnly: Boolean(priorityOnly),
      useAnnualPrepay: Boolean(useAnnualPrepay),
    });
    if (!tier) continue;

    const annualBaseUsd = computeTierAnnualBaseUsd(tier, safeLines, Boolean(useAnnualPrepay));
    const taxRate = carrier.taxesIncluded ? 0 : carrier.estimatedTaxPct / 100;
    const annualTaxUsd = annualBaseUsd * taxRate;
    const annualOutOfPocketUsd = annualBaseUsd + annualTaxUsd;
    const monthlyOutOfPocketUsd = annualOutOfPocketUsd / 12;

    plans.push({
      carrierSlug: carrier.slug,
      carrierName: carrier.name,
      networks: carrier.networks,
      planName: tier.name,
      dataLabel: tier.isUnlimited ? "Unlimited" : `${tier.dataGb} GB`,
      priorityData: tier.priorityData,
      hotspotGb: tier.hotspotGb,
      taxesIncluded: carrier.taxesIncluded,
      estimatedTaxPct: carrier.taxesIncluded ? 0 : carrier.estimatedTaxPct,
      promoCliffRisk: carrier.promoCliffRisk,
      lines: safeLines,
      monthlyBaseSubtotalUsd: round2(annualBaseUsd / 12),
      estimatedMonthlyTaxUsd: round2(annualTaxUsd / 12),
      monthlyOutOfPocketUsd: round2(monthlyOutOfPocketUsd),
      annualBaseUsd: round2(annualBaseUsd),
      annualTaxUsd: round2(annualTaxUsd),
      annualOutOfPocketUsd: round2(annualOutOfPocketUsd),
      effectiveMonthlyPerLineUsd: round2(monthlyOutOfPocketUsd / safeLines),
      savingsVsBigThreeUsd: round2(Math.max(0, benchmark.annualOutOfPocketUsd - annualOutOfPocketUsd)),
      carrierUrl: `${SITE_BASE_URL}/carriers/${carrier.slug}`,
    });
  }

  plans.sort((a, b) => a.annualOutOfPocketUsd - b.annualOutOfPocketUsd);

  return {
    inputs: {
      lines: safeLines,
      dataGbPerLine: safeData,
      network: normNet,
      requireHotspot: Boolean(requireHotspot),
      priorityOnly: Boolean(priorityOnly),
      useAnnualPrepay: Boolean(useAnnualPrepay),
    },
    bigThreeBenchmark: benchmark,
    planCount: plans.length,
    plans,
    citationUrl: `${SITE_BASE_URL}/plans`,
    compareUrl: `${SITE_BASE_URL}/compare`,
  };
}

export function calculateBroadband24MonthBill(provider, tier, { bringOwnRouter = false, needUnlimitedData = true } = {}) {
  const monthlyEquipmentFeeUsd =
    tier.equipmentIncluded || (bringOwnRouter && provider.byoRouterAllowed)
      ? 0
      : provider.routerRentalMonthlyUsd;

  const monthlyUnlimitedDataFeeUsd =
    needUnlimitedData && provider.dataCapGb !== null ? provider.unlimitedAddOnMonthlyUsd : 0;

  const combinedAddonFee =
    provider.id === "xfinity" && monthlyUnlimitedDataFeeUsd > 0
      ? monthlyUnlimitedDataFeeUsd
      : monthlyEquipmentFeeUsd + monthlyUnlimitedDataFeeUsd;

  const introMonths = Math.min(24, Math.max(0, tier.introMonths));
  const postIntroMonths = 24 - introMonths;
  const oneTimeHardwareUsd = provider.oneTimeHardwareUsd ?? 0;

  const year1MonthlyUsd = tier.introMonthlyUsd + combinedAddonFee;
  const year2MonthlyUsd = tier.standardMonthlyUsd + combinedAddonFee;

  const firstYearTotalUsd =
    oneTimeHardwareUsd +
    (introMonths >= 12
      ? year1MonthlyUsd * 12
      : year1MonthlyUsd * introMonths + year2MonthlyUsd * (12 - introMonths));

  const secondYearTotalUsd =
    introMonths >= 24
      ? year1MonthlyUsd * 12
      : introMonths > 12
        ? year1MonthlyUsd * (introMonths - 12) + year2MonthlyUsd * (24 - introMonths)
        : year2MonthlyUsd * 12;

  const total24MonthUsd =
    oneTimeHardwareUsd + year1MonthlyUsd * introMonths + year2MonthlyUsd * postIntroMonths;

  return {
    providerSlug: provider.slug,
    providerName: provider.name,
    technology: provider.technology,
    tierName: tier.name,
    downloadMbps: tier.downloadMbps,
    uploadMbps: tier.uploadMbps,
    promoCliffRisk: provider.promoCliffRisk,
    year1MonthlyUsd: round2(year1MonthlyUsd),
    year2MonthlyUsd: round2(year2MonthlyUsd),
    year2CliffDeltaUsd: round2(Math.max(0, tier.standardMonthlyUsd - tier.introMonthlyUsd)),
    monthlyEquipmentFeeUsd:
      provider.id === "xfinity" && monthlyUnlimitedDataFeeUsd > 0 ? 0 : round2(monthlyEquipmentFeeUsd),
    oneTimeHardwareUsd: round2(oneTimeHardwareUsd),
    monthlyUnlimitedDataFeeUsd: round2(monthlyUnlimitedDataFeeUsd),
    firstYearTotalUsd: round2(firstYearTotalUsd),
    secondYearTotalUsd: round2(secondYearTotalUsd),
    total24MonthUsd: round2(total24MonthUsd),
    effectiveMonthlyAvgUsd: round2(total24MonthUsd / 24),
  };
}

export function compareBroadband24mTco({
  minDownloadMbps = 300,
  bringOwnRouter = false,
  needUnlimitedData = true,
  technology = "all",
} = {}) {
  const minSpeed = Math.max(0, Number(minDownloadMbps) || 0);
  const techFilter = typeof technology === "string" ? technology.trim().toLowerCase() : "all";

  const results = [];
  for (const provider of BROADBAND_PROVIDERS) {
    if (techFilter !== "all" && !provider.technology.toLowerCase().includes(techFilter)) {
      continue;
    }
    const eligibleTiers = provider.tiers.filter((t) => t.downloadMbps >= minSpeed);
    if (eligibleTiers.length === 0) continue;

    const evaluated = eligibleTiers
      .map((t) =>
        calculateBroadband24MonthBill(provider, t, {
          bringOwnRouter: Boolean(bringOwnRouter),
          needUnlimitedData: Boolean(needUnlimitedData),
        })
      )
      .sort((a, b) => a.total24MonthUsd - b.total24MonthUsd);

    results.push(evaluated[0]);
  }

  results.sort((a, b) => a.total24MonthUsd - b.total24MonthUsd);

  return {
    inputs: {
      minDownloadMbps: minSpeed,
      bringOwnRouter: Boolean(bringOwnRouter),
      needUnlimitedData: Boolean(needUnlimitedData),
      technology: techFilter,
    },
    providerCount: results.length,
    plans: results,
    citationUrl: `${SITE_BASE_URL}/internet`,
  };
}

export function listProviders({ type = "all" } = {}) {
  return {
    mvnoCount: type === "broadband" ? 0 : MVNOS.length,
    broadbandCount: type === "mvno" ? 0 : BROADBAND_PROVIDERS.length,
    mvnos:
      type === "broadband"
        ? []
        : MVNOS.map((m) => ({
            slug: m.slug,
            name: m.name,
            networks: m.networks,
            taxesIncluded: m.taxesIncluded,
            estimatedTaxPct: m.estimatedTaxPct,
            tierCount: m.tiers.length,
            url: `${SITE_BASE_URL}/carriers/${m.slug}`,
          })),
    broadband:
      type === "mvno"
        ? []
        : BROADBAND_PROVIDERS.map((b) => ({
            slug: b.slug,
            name: b.name,
            technology: b.technology,
            dataCapGb: b.dataCapGb,
            routerRentalMonthlyUsd: b.routerRentalMonthlyUsd,
            tierCount: b.tiers.length,
            url: `${SITE_BASE_URL}/internet`,
          })),
    citationUrl: `${SITE_BASE_URL}/carriers`,
  };
}
