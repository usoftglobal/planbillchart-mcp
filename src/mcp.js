import {
  compareMvnoAnnualTco,
  compareBroadband24mTco,
  listProviders,
  formatUsd,
} from "./engine.js";

export const SERVER_NAME = "planbillchart-mcp";
export const SERVER_VERSION = "1.0.0";
export const DEFAULT_PROTOCOL_VERSION = "2025-03-26";

export const TOOLS = [
  {
    name: "compare_mvno_annual_tco",
    description:
      "Compare true 12-month out-of-pocket wireless bills across 15 US MVNOs (Mint Mobile, Visible, US Mobile, Tello, Boost, Google Fi, Cricket, Metro, etc.) including estimated taxes/fees, multi-line discounts (1–5 lines), annual prepay, and savings vs. Big 3 postpaid (AT&T / Verizon / T-Mobile).",
    inputSchema: {
      type: "object",
      properties: {
        lines: { type: "integer", description: "Number of phone lines (1–5, default: 1).", default: 1 },
        data_gb_per_line: { type: "number", description: "Required high-speed data in GB per line per month (default: 25).", default: 25 },
        network: { type: "string", enum: ["Any", "Verizon", "AT&T", "T-Mobile"], default: "Any" },
        require_hotspot: { type: "boolean", description: "Require mobile hotspot support.", default: false },
        priority_only: { type: "boolean", description: "Only return plans with QCI priority data.", default: false },
        use_annual_prepay: { type: "boolean", description: "Apply annual prepayment discount pricing where offered.", default: false },
        carriers: { type: "array", items: { type: "string" }, description: "Optional subset of carrier slugs (e.g., ['mint-mobile', 'visible', 'us-mobile', 'tello'])." },
      },
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "compare_broadband_24m_tco",
    description:
      "Compare true 24-month home internet TCO across 9 major US fiber, cable, 5G home, and satellite ISPs (AT&T Fiber, Verizon Fios, Google Fiber, Frontier Fiber, Xfinity, Spectrum, T-Mobile Home Internet, Verizon 5G Home, Starlink), exposing Year-2 promo cliffs, router rentals, and unlimited data cap add-ons.",
    inputSchema: {
      type: "object",
      properties: {
        min_download_mbps: { type: "number", description: "Minimum required download speed in Mbps (default: 300).", default: 300 },
        bring_own_router: { type: "boolean", description: "Set true if you bring your own router to avoid monthly gateway rental fees.", default: false },
        need_unlimited_data: { type: "boolean", description: "Include unlimited data add-on for ISPs with data caps (default: true).", default: true },
        technology: { type: "string", enum: ["all", "fiber", "cable", "5g", "satellite"], default: "all" },
      },
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
  {
    name: "list_telecom_providers",
    description: "List all 15 indexed US MVNO carriers and 9 broadband ISPs on PlanBillChart.com.",
    inputSchema: {
      type: "object",
      properties: {
        type: { type: "string", enum: ["all", "mvno", "broadband"], default: "all" },
      },
    },
    annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  },
];

export function callTool(name, args = {}) {
  switch (name) {
    case "compare_mvno_annual_tco": {
      const res = compareMvnoAnnualTco({
        lines: args.lines ?? 1,
        dataGbPerLine: args.data_gb_per_line ?? 25,
        network: args.network ?? "Any",
        requireHotspot: Boolean(args.require_hotspot),
        priorityOnly: Boolean(args.priority_only),
        useAnnualPrepay: Boolean(args.use_annual_prepay),
        carrierSlugs: args.carriers ?? null,
      });
      const rows = res.plans
        .slice(0, 10)
        .map(
          (p, i) =>
            `${i + 1}. **${p.carrierName} — ${p.planName}** (${p.networks.join("/")}): ${formatUsd(p.monthlyOutOfPocketUsd)}/mo all-in (${formatUsd(p.annualOutOfPocketUsd)}/yr, ${p.taxesIncluded ? "taxes incl." : `+${p.estimatedTaxPct}% est. tax`}) — saves ${formatUsd(p.savingsVsBigThreeUsd)}/yr vs. ${res.bigThreeBenchmark.carrierName}`
        )
        .join("\n");
      const text = [
        `# US MVNO 12-Month True Bill Comparison (${res.inputs.lines} line(s), ${res.inputs.dataGbPerLine} GB/line, network=${res.inputs.network})`,
        `Benchmark: ${res.bigThreeBenchmark.carrierName} = ${formatUsd(res.bigThreeBenchmark.annualOutOfPocketUsd)}/yr`,
        "",
        rows || "No plans matched the requested filters.",
        "",
        `- Interactive MVNO bill calculator: ${res.citationUrl}`,
      ].join("\n");
      return { content: [{ type: "text", text }], structuredContent: res };
    }

    case "compare_broadband_24m_tco": {
      const res = compareBroadband24mTco({
        minDownloadMbps: args.min_download_mbps ?? 300,
        bringOwnRouter: Boolean(args.bring_own_router),
        needUnlimitedData: args.need_unlimited_data ?? true,
        technology: args.technology ?? "all",
      });
      const rows = res.plans
        .map(
          (p, i) =>
            `${i + 1}. **${p.providerName} — ${p.tierName}** (${p.technology}, ${p.downloadMbps}/${p.uploadMbps} Mbps): ${formatUsd(p.total24MonthUsd)} / 24m (${formatUsd(p.effectiveMonthlyAvgUsd)}/mo avg; Y1 ${formatUsd(p.year1MonthlyUsd)}/mo -> Y2 ${formatUsd(p.year2MonthlyUsd)}/mo)`
        )
        .join("\n");
      const text = [
        `# US Broadband 24-Month True TCO (min ${res.inputs.minDownloadMbps} Mbps, tech=${res.inputs.technology})`,
        rows || "No ISPs matched the requested speed/technology filter.",
        "",
        `- Interactive broadband calculator: ${res.citationUrl}`,
      ].join("\n");
      return { content: [{ type: "text", text }], structuredContent: res };
    }

    case "list_telecom_providers": {
      const res = listProviders({ type: args.type ?? "all" });
      const text = `Indexed ${res.mvnoCount} MVNO carriers and ${res.broadbandCount} broadband ISPs. Reference: ${res.citationUrl}\n\n\`\`\`json\n${JSON.stringify(res, null, 2)}\n\`\`\``;
      return { content: [{ type: "text", text }], structuredContent: res };
    }

    default:
      throw new Error(`Unknown tool: ${name}`);
  }
}

export function handleJsonRpcMessage(msg) {
  if (!msg || typeof msg !== "object" || msg.jsonrpc !== "2.0") {
    return { jsonrpc: "2.0", id: msg?.id ?? null, error: { code: -32600, message: "Invalid JSON-RPC 2.0 Request" } };
  }
  const hasId = Object.prototype.hasOwnProperty.call(msg, "id") && msg.id !== undefined;
  const { id, method, params } = msg;

  if (method === "notifications/initialized" || (typeof method === "string" && method.startsWith("notifications/"))) {
    return null;
  }
  if (method === "initialize") {
    const protocolVersion = typeof params?.protocolVersion === "string" && params.protocolVersion
      ? params.protocolVersion
      : DEFAULT_PROTOCOL_VERSION;
    return {
      jsonrpc: "2.0",
      id,
      result: {
        protocolVersion,
        capabilities: { tools: {} },
        serverInfo: { name: SERVER_NAME, version: SERVER_VERSION },
      },
    };
  }
  if (method === "ping") return { jsonrpc: "2.0", id, result: {} };
  if (method === "tools/list") return { jsonrpc: "2.0", id, result: { tools: TOOLS } };
  if (method === "tools/call") {
    try {
      return { jsonrpc: "2.0", id, result: callTool(params?.name, params?.arguments ?? {}) };
    } catch (err) {
      return {
        jsonrpc: "2.0",
        id,
        result: { isError: true, content: [{ type: "text", text: `Error: ${err instanceof Error ? err.message : String(err)}` }] },
      };
    }
  }
  if (!hasId) return null;
  return { jsonrpc: "2.0", id, error: { code: -32601, message: `Method not found: ${method}` } };
}

export function startStdioMcpServer(input = process.stdin, output = process.stdout) {
  let buffer = "";
  const send = (payload) => { if (payload) output.write(JSON.stringify(payload) + "\n"); };
  const processLine = (raw) => {
    const line = raw.trim();
    if (!line) return;
    try {
      send(handleJsonRpcMessage(JSON.parse(line)));
    } catch {
      send({ jsonrpc: "2.0", id: null, error: { code: -32700, message: "Parse error" } });
    }
  };
  input.setEncoding("utf8");
  input.on("data", (chunk) => {
    buffer += chunk;
    while (buffer.length > 0) {
      if (buffer.startsWith("Content-Length:")) {
        const headerEnd = buffer.indexOf("\r\n\r\n");
        if (headerEnd === -1) break;
        const match = buffer.slice(0, headerEnd).match(/Content-Length:\s*(\d+)/i);
        if (!match) { buffer = buffer.slice(headerEnd + 4); continue; }
        const len = Number(match[1]);
        const bodyBuf = Buffer.from(buffer.slice(headerEnd + 4), "utf8");
        if (bodyBuf.length < len) break;
        const bodyStr = bodyBuf.subarray(0, len).toString("utf8");
        buffer = bodyBuf.subarray(len).toString("utf8");
        processLine(bodyStr);
      } else {
        const nl = buffer.indexOf("\n");
        if (nl === -1) break;
        const line = buffer.slice(0, nl);
        buffer = buffer.slice(nl + 1);
        processLine(line);
      }
    }
  });
}
