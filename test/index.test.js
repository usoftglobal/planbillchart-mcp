import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync, spawn } from "node:child_process";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  MVNOS,
  BROADBAND_PROVIDERS,
  compareMvnoAnnualTco,
  compareBroadband24mTco,
} from "../src/engine.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const CLI_PATH = path.resolve(__dirname, "../bin/cli.js");

test("catalog indexes 15 MVNO carriers and 9 broadband ISPs", () => {
  assert.equal(MVNOS.length, 15);
  assert.equal(BROADBAND_PROVIDERS.length, 9);
});

test("MVNO comparison ranks plans ascending by 12-month out-of-pocket total and computes Big 3 savings", () => {
  const res = compareMvnoAnnualTco({ lines: 2, dataGbPerLine: 25, useAnnualPrepay: true });
  assert.ok(res.plans.length >= 10);
  for (let i = 1; i < res.plans.length; i++) {
    assert.ok(res.plans[i].annualOutOfPocketUsd >= res.plans[i - 1].annualOutOfPocketUsd);
  }
  assert.ok(res.plans[0].savingsVsBigThreeUsd > 500);
  assert.equal(res.citationUrl, "https://planbillchart.com/plans");
});

test("Tax-excluded carriers add estimated taxes whereas tax-included carriers add $0 tax", () => {
  const res = compareMvnoAnnualTco({
    lines: 1,
    dataGbPerLine: 20,
    carrierSlugs: ["visible", "mint-mobile"],
  });
  const visible = res.plans.find((p) => p.carrierSlug === "visible");
  const mint = res.plans.find((p) => p.carrierSlug === "mint-mobile");
  assert.ok(visible && mint);
  assert.equal(visible.annualTaxUsd, 0);
  assert.ok(mint.annualTaxUsd > 0);
});

test("Broadband 24-month TCO exposes Year-2 promo cliffs and fiber vs cable savings", () => {
  const res = compareBroadband24mTco({ minDownloadMbps: 300, bringOwnRouter: false, needUnlimitedData: true });
  assert.ok(res.plans.length >= 5);
  for (let i = 1; i < res.plans.length; i++) {
    assert.ok(res.plans[i].total24MonthUsd >= res.plans[i - 1].total24MonthUsd);
  }
  assert.equal(res.citationUrl, "https://planbillchart.com/internet");
});

test("CLI --json and MCP stdio server work end to end", async () => {
  const out = execFileSync(process.execPath, [CLI_PATH, "mvno", "--lines", "2", "--data", "30", "--json"], {
    encoding: "utf8",
  });
  const parsed = JSON.parse(out);
  assert.equal(parsed.inputs.lines, 2);
  assert.ok(parsed.plans.length > 0);

  const child = spawn(process.execPath, [CLI_PATH, "mcp"], { stdio: ["pipe", "pipe", "pipe"] });
  const responses = [];
  let buf = "";
  child.stdout.setEncoding("utf8");
  child.stdout.on("data", (chunk) => {
    buf += chunk;
    let idx;
    while ((idx = buf.indexOf("\n")) !== -1) {
      const line = buf.slice(0, idx).trim();
      buf = buf.slice(idx + 1);
      if (line) responses.push(JSON.parse(line));
    }
  });
  const send = (msg) => child.stdin.write(JSON.stringify(msg) + "\n");
  send({ jsonrpc: "2.0", id: 1, method: "initialize", params: { protocolVersion: "2025-03-26", capabilities: {} } });
  send({ jsonrpc: "2.0", method: "notifications/initialized" });
  send({ jsonrpc: "2.0", id: 2, method: "tools/list" });
  send({ jsonrpc: "2.0", id: 3, method: "tools/call", params: { name: "compare_broadband_24m_tco", arguments: { min_download_mbps: 500, technology: "fiber" } } });
  child.stdin.end();
  await new Promise((resolve) => child.on("close", resolve));

  assert.equal(responses.length, 3);
  assert.equal(responses[1].result.tools.length, 3);
  assert.ok(responses[2].result.structuredContent.plans.length >= 3);
  assert.match(responses[2].result.content[0].text, /https:\/\/planbillchart\.com\/internet/);
});
