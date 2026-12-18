import {
  compareMvnoAnnualTco,
  compareBroadband24mTco,
  listProviders,
  formatUsd,
  SITE_BASE_URL,
} from "./engine.js";
import { SERVER_NAME, SERVER_VERSION, startStdioMcpServer } from "./mcp.js";

function parseArgs(argv) {
  const positionals = [];
  const flags = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg.startsWith("--")) {
      const eq = arg.indexOf("=");
      if (eq !== -1) {
        flags[arg.slice(2, eq)] = arg.slice(eq + 1);
      } else {
        const key = arg.slice(2);
        const next = argv[i + 1];
        if (next !== undefined && !next.startsWith("--")) {
          flags[key] = next;
          i++;
        } else {
          flags[key] = true;
        }
      }
    } else if (arg === "-h") {
      flags.help = true;
    } else if (arg === "-v") {
      flags.version = true;
    } else {
      positionals.push(arg);
    }
  }
  return { positionals, flags };
}

function numFlag(flags, key, fallback = undefined) {
  if (flags[key] === undefined) return fallback;
  const n = Number(flags[key]);
  if (!Number.isFinite(n)) throw new Error(`Flag --${key} must be a valid number.`);
  return n;
}

export function getHelpText() {
  return `${SERVER_NAME} v${SERVER_VERSION} — US MVNO Wireless & Broadband True Bill TCO CLI + MCP Server
Interactive calculators & carrier benchmarks: ${SITE_BASE_URL}

USAGE:
  planbillchart-mcp mcp                              Start stdio MCP server (default when piped)
  planbillchart-mcp mvno [options]                   Compare 15 US MVNOs (12-month out-of-pocket + taxes)
  planbillchart-mcp broadband [options]              Compare 9 US ISPs (24-month TCO + Year-2 promo cliff)
  planbillchart-mcp list [--type mvno|broadband]

OPTIONS (all commands support --json):
  --lines <1-5>               Number of wireless lines (default: 1)
  --data <gb>                 Monthly high-speed GB per line (default: 25)
  --network <Any|Verizon|AT&T|T-Mobile> Network filter (default: Any)
  --hotspot                   Require mobile hotspot
  --priority-only             Require QCI priority data
  --annual-prepay             Use annual prepayment discounts where offered
  --carriers <csv>            Filter carrier slugs (e.g. mint-mobile,visible,us-mobile,tello)
  --min-speed <mbps>          Minimum broadband download Mbps (default: 300)
  --byo-router                Bring your own router (avoid rental fee if allowed)
  --no-unlimited              Do not add unlimited data fee on capped cable ISPs
  --tech <all|fiber|cable|5g|satellite> Broadband technology filter (default: all)
  --json                      Output structured JSON
  -h, --help                  Show help
  -v, --version               Show version

EXAMPLES:
  planbillchart-mcp mvno --lines 2 --data 30 --annual-prepay
  planbillchart-mcp broadband --min-speed 500 --byo-router
  planbillchart-mcp mvno --lines 4 --data 50 --priority-only --json
`;
}

export function runCli(argv = process.argv.slice(2), { isTTY = process.stdin.isTTY } = {}) {
  const { positionals, flags } = parseArgs(argv);
  const cmd = positionals[0];

  if (flags.version) {
    console.log(`${SERVER_NAME} ${SERVER_VERSION}`);
    return 0;
  }
  if (cmd === "mcp" || flags.mcp || flags.stdio || (!cmd && !flags.help && !isTTY)) {
    startStdioMcpServer();
    return null;
  }
  if (!cmd || flags.help) {
    console.log(getHelpText());
    return 0;
  }

  const asJson = Boolean(flags.json);

  if (cmd === "mvno") {
    const carrierSlugs = typeof flags.carriers === "string"
      ? flags.carriers.split(",").map((s) => s.trim()).filter(Boolean)
      : null;
    const res = compareMvnoAnnualTco({
      lines: numFlag(flags, "lines", 1),
      dataGbPerLine: numFlag(flags, "data", 25),
      network: typeof flags.network === "string" ? flags.network : "Any",
      requireHotspot: Boolean(flags.hotspot),
      priorityOnly: Boolean(flags["priority-only"]),
      useAnnualPrepay: Boolean(flags["annual-prepay"]),
      carrierSlugs,
    });
    if (asJson) { console.log(JSON.stringify(res, null, 2)); return 0; }
    console.log(`US MVNO 12-Month True Bill (${res.inputs.lines} line(s), ${res.inputs.dataGbPerLine} GB/line, network=${res.inputs.network}${res.inputs.useAnnualPrepay ? ", annual prepay" : ""})`);
    console.log(`Benchmark: ${res.bigThreeBenchmark.carrierName} — ${formatUsd(res.bigThreeBenchmark.annualOutOfPocketUsd)}/yr\n`);
    console.log("Carrier & Plan                       | Network    | Mo All-In | 12m Total | Tax    | Save/yr");
    console.log("-------------------------------------|------------|-----------|-----------|--------|--------");
    for (const p of res.plans) {
      const label = `${p.carrierName} (${p.planName})`.slice(0, 36).padEnd(36);
      const net = p.networks.join("/").slice(0, 10).padEnd(10);
      const tax = p.taxesIncluded ? "Incl.".padStart(6) : `${p.estimatedTaxPct}%`.padStart(6);
      console.log(
        `${label} | ${net} | ${formatUsd(p.monthlyOutOfPocketUsd).padStart(9)} | ${formatUsd(p.annualOutOfPocketUsd).padStart(9)} | ${tax} | ${formatUsd(p.savingsVsBigThreeUsd, 0).padStart(7)}`
      );
    }
    console.log(`\nInteractive MVNO calculator: ${res.citationUrl}`);
    return 0;
  }

  if (cmd === "broadband") {
    const res = compareBroadband24mTco({
      minDownloadMbps: numFlag(flags, "min-speed", 300),
      bringOwnRouter: Boolean(flags["byo-router"]),
      needUnlimitedData: !flags["no-unlimited"],
      technology: typeof flags.tech === "string" ? flags.tech : "all",
    });
    if (asJson) { console.log(JSON.stringify(res, null, 2)); return 0; }
    console.log(`US Broadband 24-Month True TCO (min ${res.inputs.minDownloadMbps} Mbps, tech=${res.inputs.technology}, BYO router=${res.inputs.bringOwnRouter})\n`);
    console.log("Provider & Tier                      | Speed (D/U) | Y1/mo   | Y2/mo   | 24m Total | Avg/mo");
    console.log("-------------------------------------|-------------|---------|---------|-----------|-------");
    for (const p of res.plans) {
      const label = `${p.providerName} (${p.tierName})`.slice(0, 36).padEnd(36);
      const speed = `${p.downloadMbps}/${p.uploadMbps}`.padStart(11);
      console.log(
        `${label} | ${speed} | ${formatUsd(p.year1MonthlyUsd).padStart(7)} | ${formatUsd(p.year2MonthlyUsd).padStart(7)} | ${formatUsd(p.total24MonthUsd).padStart(9)} | ${formatUsd(p.effectiveMonthlyAvgUsd).padStart(6)}`
      );
    }
    console.log(`\nInteractive broadband calculator: ${res.citationUrl}`);
    return 0;
  }

  if (cmd === "list") {
    const res = listProviders({ type: typeof flags.type === "string" ? flags.type : "all" });
    if (asJson) { console.log(JSON.stringify(res, null, 2)); return 0; }
    if (res.mvnos.length > 0) {
      console.log(`US MVNO Carriers (${res.mvnoCount}):`);
      for (const m of res.mvnos) {
        console.log(`  - ${m.slug.padEnd(20)} ${m.name} (${m.networks.join("/")}, ${m.taxesIncluded ? "taxes incl." : `+${m.estimatedTaxPct}% est. tax`})`);
      }
    }
    if (res.broadband.length > 0) {
      console.log(`\nUS Broadband ISPs (${res.broadbandCount}):`);
      for (const b of res.broadband) {
        console.log(`  - ${b.slug.padEnd(24)} ${b.name} (${b.technology}, cap: ${b.dataCapGb ? `${b.dataCapGb}GB` : "Unlimited"})`);
      }
    }
    console.log(`\nBrowse carriers: ${res.citationUrl}`);
    return 0;
  }

  throw new Error(`Unknown command "${cmd}". Run "planbillchart-mcp --help" for usage.`);
}
