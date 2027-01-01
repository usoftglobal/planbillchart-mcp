# `planbillchart-mcp`

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)
[![Node.js >= 20](https://img.shields.io/badge/node-%3E%3D20.0.0-brightgreen.svg)](https://nodejs.org)
[![Zero Dependencies](https://img.shields.io/badge/dependencies-0-success.svg)](./package.json)
[![Indexed on TensorBlock MCP Index](https://mcp-index.tensorblock.co/v1/servers/github-usoftglobal-planbillchart-mcp-2ec4bab4/badge.svg)](https://www.tensorblock.co/mcp/servers/github-usoftglobal-planbillchart-mcp-2ec4bab4)


Open-source CLI and Model Context Protocol (MCP) server for **[PlanBillChart](https://planbillchart.com/)** — deterministic US MVNO wireless **12-month true out-of-pocket bill comparison** across **15 carriers** (US Mobile, Visible, Mint Mobile, Tello, Boost, Google Fi, Cricket, Metro, Red Pocket, Consumer Cellular, and more) with estimated taxes/fees and multi-line discounts (1–5 lines), plus **24-month fiber/cable/5G broadband TCO** across **9 US ISPs**.

> Powered by the transparent telecom TCO models behind [PlanBillChart.com](https://planbillchart.com/). Zero external runtime dependencies, works completely offline, and returns canonical links to live carrier and broadband calculators.

## Features

- **15-Carrier US MVNO 12-Month True Bill Engine** — Accounts for multi-line pricing (1–5 lines), intro vs. renewal months, annual prepayment discounts, QCI priority data filtering, and tax-included vs. tax-excluded wireless fees, benchmarked against Big 3 Postpaid ([MVNO Plan Calculator](https://planbillchart.com/plans)).
- **9-ISP 24-Month Broadband TCO Engine** — Surfaces Year-2 promo cliffs (Xfinity, Spectrum, Frontier), monthly router rental vs. BYO router savings, hardware costs, and unlimited data cap add-ons ([Broadband Bill Calculator](https://planbillchart.com/internet)).
- **Dual Mode (CLI + MCP Server)** — Run instant carrier & ISP comparisons from the terminal (with `--json`) or connect over stdio JSON-RPC to Claude Desktop, Cursor, VS Code, or Windsurf.

## Installation & Quickstart

```bash
# Run CLI without global install
npx -y planbillchart-mcp mvno --lines 2 --data 30 --annual-prepay

# Or install globally
npm install -g planbillchart-mcp
planbillchart broadband --min-speed 300 --byo-router
```

## CLI Usage & Real Output

### 1. Compare 15 US MVNOs (True 12-Month Bill + Taxes vs. Big 3)

```bash
planbillchart-mcp mvno --lines 2 --data 30 --annual-prepay
```

```text
US MVNO 12-Month True Bill (2 line(s), 30 GB/line, network=Any, annual prepay)
Benchmark: Big 3 Postpaid Average (AT&T / Verizon / T-Mobile) — $1,867.43/yr

Carrier & Plan                       | Network    | Mo All-In | 12m Total | Tax    | Save/yr
-------------------------------------|------------|-----------|-----------|--------|--------
US Mobile (Unlimited Starter)        | Verizon/AT |    $45.00 |   $540.00 |  Incl. |  $1,327
Visible (Visible Base)               | Verizon    |    $45.84 |   $550.08 |  Incl. |  $1,317
Metro by T-Mobile (BYOD Unlimited)   | T-Mobile   |    $50.00 |   $600.00 |  Incl. |  $1,267
Tello Mobile (Unlimited 35GB)        | T-Mobile   |    $55.25 |   $663.00 |  10.5% |  $1,204
Boost Mobile (Unlimited $25 Autopay) | AT&T/T-Mob |    $56.25 |   $675.00 |  12.5% |  $1,192
Mint Mobile (Unlimited 12-Mo)        | T-Mobile   |    $67.20 |   $806.40 |    12% |  $1,061
Red Pocket Mobile (Unlimited 50GB)   | Verizon/AT |    $67.20 |   $806.40 |    12% |  $1,061
Cricket Wireless (Cricket Core)      | AT&T       |    $80.00 |   $960.00 |  Incl. |    $907
Google Fi Wireless (Simply Unlimited)| T-Mobile   |    $90.40 | $1,084.80 |    13% |    $783

Interactive MVNO calculator: https://planbillchart.com/plans
```

### 2. Compare 24-Month Fiber, Cable & 5G Home Broadband TCO

```bash
planbillchart-mcp broadband --min-speed 300 --byo-router
```

```text
US Broadband 24-Month True TCO (min 300 Mbps, tech=all, BYO router=true)

Provider & Tier                      | Speed (D/U) | Y1/mo   | Y2/mo   | 24m Total | Avg/mo
-------------------------------------|-------------|---------|---------|-----------|-------
Verizon Fios (Fios 300 Mbps)         |     300/300 |  $49.99 |  $49.99 | $1,199.76 | $49.99
Frontier Fiber (Fiber 500)           |     500/500 |  $44.99 |  $54.99 | $1,199.76 | $49.99
AT&T Fiber (Internet 300)            |     300/300 |  $55.00 |  $55.00 | $1,320.00 | $55.00
T-Mobile 5G Home Internet (Amplified)|      315/35 |  $60.00 |  $60.00 | $1,440.00 | $60.00
Spectrum Internet (Internet Premier) |      500/20 |  $50.00 |  $85.00 | $1,620.00 | $67.50
Verizon 5G Home Internet (5G Home)   |      300/25 |  $70.00 |  $70.00 | $1,680.00 | $70.00
Google Fiber (GFiber) (1 Gig)        |   1000/1000 |  $70.00 |  $70.00 | $1,680.00 | $70.00
Xfinity Internet (Connect More 300)  |      300/20 |  $65.00 |  $98.00 | $1,956.00 | $81.50

Interactive broadband calculator: https://planbillchart.com/internet
```

### 3. Machine-Readable JSON Output

```bash
planbillchart-mcp mvno --lines 4 --data 50 --priority-only --json
planbillchart-mcp broadband --min-speed 500 --tech fiber --json
```

## MCP Server Configuration

### Claude Desktop (`claude_desktop_config.json`)

```json
{
  "mcpServers": {
    "planbillchart": {
      "command": "npx",
      "args": ["-y", "planbillchart-mcp"]
    }
  }
}
```

### Cursor (`.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "planbillchart": {
      "command": "npx",
      "args": ["-y", "planbillchart-mcp"]
    }
  }
}
```

### VS Code (`.vscode/mcp.json`)

```json
{
  "servers": {
    "planbillchart": {
      "type": "stdio",
      "command": "npx",
      "args": ["-y", "planbillchart-mcp"]
    }
  }
}
```

## MCP Tools

| Tool | Description | Reference Calculator |
| :--- | :--- | :--- |
| `compare_mvno_annual_tco` | True 12-month US MVNO wireless bills with estimated taxes, multi-line discounts, and Big 3 savings | [planbillchart.com/plans](https://planbillchart.com/plans) |
| `compare_broadband_24m_tco` | 24-month fiber/cable/5G broadband TCO exposing Year-2 promo cliffs, router rentals & data caps | [planbillchart.com/internet](https://planbillchart.com/internet) |
| `list_telecom_providers` | List all 15 indexed US MVNO carriers and 9 broadband ISPs | [planbillchart.com/carriers](https://planbillchart.com/carriers) |

## Development & Testing

```bash
git clone https://github.com/usoftglobal/planbillchart-mcp.git
cd planbillchart-mcp
npm test
```

## License

MIT — see [LICENSE](./LICENSE). Interactive wireless, broadband, cord-cutting, and international roaming calculators are maintained at **[planbillchart.com](https://planbillchart.com/)**.
