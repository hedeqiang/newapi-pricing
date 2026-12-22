import type { Manifest } from "./types.js";

export function renderFaviconSvg(): string {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" rx="16" fill="#18181b"/>
  <path d="M22 36.5C22 40.09 25.58 43 32 43C38.42 43 42 40.09 42 36.5C42 32.91 38.6 31.3 32 30.2C25.4 29.1 22 27.5 22 24C22 20.69 25.58 18 32 18C38.42 18 41.5 20.4 41.5 23.5" stroke="#fafaf9" stroke-width="4.5" stroke-linecap="round"/>
  <path d="M32 12V52" stroke="#fafaf9" stroke-width="4.5" stroke-linecap="round"/>
</svg>
`;
}

export function renderIndexHtml(manifest: Manifest): string {
  const generatedIso = manifest.generatedAt;
  const totalModels = manifest.stats.totalModels;
  const totalProviders = manifest.stats.providers;

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>newapi-pricing — LLM Pricing Feed</title>
  <link rel="icon" type="image/svg+xml" href="./favicon.svg" />
  <style>
    :root {
      color-scheme: light;
      --bg: #fafaf9;
      --surface: #ffffff;
      --surface-subtle: #f5f5f4;
      --surface-hover: #f0efed;
      --border: #e7e5e4;
      --border-strong: #d6d3d1;
      --text: #18181b;
      --text-secondary: #52525b;
      --muted: #71717a;
      --btn-bg: #18181b;
      --btn-text: #fafaf9;
      --btn-hover: #27272a;
      --live: #16a34a;
      --live-ring: rgba(22, 163, 74, 0.18);
      --badge-models-bg: #f4f4f5;
      --badge-models-fg: #3f3f46;
      --badge-or-bg: #fef3c7;
      --badge-or-fg: #92400e;
      --badge-ll-bg: #ffedd5;
      --badge-ll-fg: #9a3412;
      --badge-ov-bg: #dcfce7;
      --badge-ov-fg: #166534;
      --shadow-sm: 0 1px 2px rgba(24, 24, 27, 0.04);
      --mono: ui-monospace, SFMono-Regular, "SF Mono", Menlo, Monaco, Consolas, monospace;
      --sans: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
    }

    html[data-theme="dark"] {
      color-scheme: dark;
      --bg: #0c0c0d;
      --surface: #141416;
      --surface-subtle: #1b1b1e;
      --surface-hover: #222226;
      --border: #27272a;
      --border-strong: #3f3f46;
      --text: #f4f4f5;
      --text-secondary: #d4d4d8;
      --muted: #8e8e93;
      --btn-bg: #f4f4f5;
      --btn-text: #09090b;
      --btn-hover: #e4e4e7;
      --live: #22c55e;
      --live-ring: rgba(34, 197, 94, 0.22);
      --badge-models-bg: #27272a;
      --badge-models-fg: #e4e4e7;
      --badge-or-bg: rgba(245, 158, 11, 0.14);
      --badge-or-fg: #fbbf24;
      --badge-ll-bg: rgba(249, 115, 22, 0.14);
      --badge-ll-fg: #fb923c;
      --badge-ov-bg: rgba(34, 197, 94, 0.14);
      --badge-ov-fg: #4ade80;
      --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.3);
    }

    * { box-sizing: border-box; }

    body {
      margin: 0;
      font-family: var(--sans);
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
      -webkit-font-smoothing: antialiased;
    }

    .wrap {
      max-width: 1240px;
      margin: 0 auto;
      padding: 32px 24px 72px;
    }

    /* Header */
    .topbar {
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: flex-start;
      gap: 20px;
      padding-bottom: 24px;
      border-bottom: 1px solid var(--border);
      margin-bottom: 24px;
    }

    .brand {
      display: flex;
      flex-direction: column;
      gap: 6px;
    }

    .brand-row {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .logo-mark {
      width: 28px;
      height: 28px;
      border-radius: 7px;
      background: var(--btn-bg);
      color: var(--btn-text);
      display: inline-flex;
      align-items: center;
      justify-content: center;
      font-family: var(--mono);
      font-size: 0.78rem;
      font-weight: 700;
      letter-spacing: -0.04em;
      flex-shrink: 0;
    }

    h1 {
      margin: 0;
      font-size: 1.45rem;
      font-weight: 650;
      letter-spacing: -0.025em;
    }

    .live-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 2px 9px;
      border-radius: 999px;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      font-size: 0.74rem;
      color: var(--text-secondary);
      font-weight: 500;
    }

    .live-dot {
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: var(--live);
      box-shadow: 0 0 0 3px var(--live-ring);
    }

    .subtitle {
      margin: 0;
      color: var(--muted);
      font-size: 0.9rem;
    }

    .top-actions {
      display: flex;
      align-items: center;
      gap: 10px;
      flex-wrap: wrap;
    }

    .stat-strip {
      display: inline-flex;
      align-items: center;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      overflow: hidden;
      box-shadow: var(--shadow-sm);
    }

    .stat-cell {
      padding: 6px 12px;
      font-size: 0.8rem;
      color: var(--muted);
      border-right: 1px solid var(--border);
      white-space: nowrap;
    }

    .stat-cell:last-child { border-right: none; }
    .stat-cell strong { color: var(--text); font-weight: 600; font-variant-numeric: tabular-nums; }

    .icon-btn {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      height: 34px;
      padding: 0 11px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      color: var(--text-secondary);
      font-size: 0.8rem;
      font-weight: 500;
      cursor: pointer;
      text-decoration: none;
      box-shadow: var(--shadow-sm);
      transition: background 0.15s ease, border-color 0.15s ease, color 0.15s ease;
    }

    .icon-btn:hover {
      background: var(--surface-subtle);
      border-color: var(--border-strong);
      color: var(--text);
    }

    /* Endpoints */
    .endpoints {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(310px, 1fr));
      gap: 12px;
      margin-bottom: 24px;
    }

    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px 16px;
      box-shadow: var(--shadow-sm);
      display: flex;
      flex-direction: column;
      gap: 9px;
    }

    .card.featured {
      border-color: var(--border-strong);
    }

    .card-head {
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 8px;
    }

    .card-title {
      font-size: 0.84rem;
      font-weight: 600;
      color: var(--text);
    }

    .card-tag {
      font-size: 0.72rem;
      color: var(--muted);
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      padding: 1px 7px;
      border-radius: 999px;
    }

    .url-row {
      display: flex;
      gap: 8px;
      align-items: center;
    }

    .url-code {
      flex: 1;
      min-width: 0;
      font-family: var(--mono);
      font-size: 0.76rem;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 7px 10px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--text-secondary);
      text-decoration: none;
      transition: border-color 0.15s ease, color 0.15s ease;
    }

    .url-code:hover {
      border-color: var(--border-strong);
      color: var(--text);
    }

    button.copy-btn {
      display: inline-flex;
      align-items: center;
      gap: 5px;
      background: var(--btn-bg);
      color: var(--btn-text);
      border: 1px solid transparent;
      border-radius: 6px;
      padding: 7px 11px;
      font-size: 0.76rem;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
      transition: opacity 0.15s ease, background 0.15s ease;
    }

    .ico {
      width: 14px;
      height: 14px;
      flex-shrink: 0;
    }

    .search-icon {
      position: absolute;
      left: 11px;
      top: 50%;
      transform: translateY(-50%);
      width: 15px;
      height: 15px;
      color: var(--muted);
      pointer-events: none;
    }

    .footer {
      margin-top: 28px;
      padding-top: 18px;
      border-top: 1px solid var(--border);
      display: flex;
      flex-wrap: wrap;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      font-size: 0.78rem;
      color: var(--muted);
    }

    .footer a {
      color: var(--text-secondary);
      text-decoration: none;
    }

    .footer a:hover {
      color: var(--text);
      text-decoration: underline;
    }

    button.copy-btn:hover { background: var(--btn-hover); }

    button.copy-btn.secondary {
      background: var(--surface-subtle);
      color: var(--text);
      border-color: var(--border);
    }

    button.copy-btn.secondary:hover {
      background: var(--surface-hover);
      border-color: var(--border-strong);
    }

    /* Controls */
    .toolbar {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
      margin-bottom: 14px;
    }

    .search-box {
      position: relative;
      flex: 1;
      min-width: 240px;
    }

    .search-box input {
      width: 100%;
      height: 38px;
      padding: 0 38px 0 34px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      color: var(--text);
      font-size: 0.86rem;
      outline: none;
      box-shadow: var(--shadow-sm);
      transition: border-color 0.15s ease;
    }

    .search-box input:focus,
    .select-wrap select:focus {
      border-color: var(--text);
    }

    .search-kbd {
      position: absolute;
      right: 10px;
      top: 50%;
      transform: translateY(-50%);
      font-family: var(--mono);
      font-size: 0.72rem;
      color: var(--muted);
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      border-radius: 4px;
      padding: 1px 5px;
      pointer-events: none;
    }

    .select-wrap {
      position: relative;
      display: inline-flex;
      align-items: center;
    }

    .select-wrap select {
      appearance: none;
      -webkit-appearance: none;
      -moz-appearance: none;
      height: 38px;
      min-width: 172px;
      padding: 0 34px 0 12px;
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 8px;
      color: var(--text);
      font-family: var(--sans);
      font-size: 0.86rem;
      font-weight: 500;
      line-height: 1;
      outline: none;
      box-shadow: var(--shadow-sm);
      cursor: pointer;
      transition: background 0.15s ease, border-color 0.15s ease;
    }

    .select-wrap select:hover {
      background: var(--surface-subtle);
      border-color: var(--border-strong);
    }

    .select-wrap select option {
      background: var(--surface);
      color: var(--text);
    }

    .select-chevron {
      position: absolute;
      right: 11px;
      top: 50%;
      transform: translateY(-50%);
      width: 14px;
      height: 14px;
      color: var(--muted);
      pointer-events: none;
    }

    .seg-group {
      display: inline-flex;
      align-items: center;
      height: 38px;
      background: var(--surface-subtle);
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 3px;
      gap: 2px;
    }

    .seg-btn {
      height: 30px;
      background: transparent;
      border: none;
      border-radius: 6px;
      padding: 0 10px;
      font-size: 0.78rem;
      font-weight: 500;
      color: var(--muted);
      cursor: pointer;
      transition: background 0.12s ease, color 0.12s ease;
    }

    .seg-btn:hover { color: var(--text); }
    .seg-btn.active {
      background: var(--surface);
      color: var(--text);
      box-shadow: var(--shadow-sm);
    }

    .result-bar {
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 8px;
      font-size: 0.78rem;
      color: var(--muted);
    }

    /* Table */
    .table-wrap {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow-x: auto;
      box-shadow: var(--shadow-sm);
    }

    table {
      width: 100%;
      border-collapse: collapse;
      font-size: 0.85rem;
    }

    th, td {
      text-align: left;
      padding: 11px 14px;
      border-bottom: 1px solid var(--border);
      vertical-align: middle;
    }

    th {
      background: var(--surface-subtle);
      color: var(--muted);
      font-weight: 600;
      font-size: 0.74rem;
      text-transform: uppercase;
      letter-spacing: 0.04em;
      white-space: nowrap;
    }

    tbody tr:hover { background: var(--surface-hover); }
    tbody tr:last-child td { border-bottom: none; }

    .mono { font-family: var(--mono); font-size: 0.8rem; }
    .num {
      font-family: var(--mono);
      font-size: 0.8rem;
      font-variant-numeric: tabular-nums;
      white-space: nowrap;
      color: var(--text-secondary);
    }

    .model-id {
      font-family: var(--mono);
      font-size: 0.82rem;
      font-weight: 600;
      color: var(--text);
    }

    .provider-cell {
      color: var(--text-secondary);
      font-size: 0.82rem;
      white-space: nowrap;
    }

    .badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 5px;
      font-size: 0.72rem;
      font-weight: 600;
      font-family: var(--mono);
      white-space: nowrap;
    }

    .b-models-dev { background: var(--badge-models-bg); color: var(--badge-models-fg); }
    .b-openrouter { background: var(--badge-or-bg); color: var(--badge-or-fg); }
    .b-litellm { background: var(--badge-ll-bg); color: var(--badge-ll-fg); }
    .b-override { background: var(--badge-ov-bg); color: var(--badge-ov-fg); }

    .expr-cell {
      max-width: 440px;
    }

    .expr-btn {
      display: inline-block;
      width: 100%;
      text-align: left;
      background: transparent;
      border: 1px solid transparent;
      border-radius: 5px;
      padding: 3px 6px;
      margin: -3px -6px;
      font-family: var(--mono);
      font-size: 0.76rem;
      color: var(--muted);
      cursor: pointer;
      word-break: break-word;
      transition: background 0.12s ease, border-color 0.12s ease, color 0.12s ease;
    }

    .expr-btn:hover {
      background: var(--surface-subtle);
      border-color: var(--border);
      color: var(--text);
    }

    .empty {
      padding: 44px 20px;
      text-align: center;
      color: var(--muted);
    }

    .load-more-wrap {
      padding: 14px;
      text-align: center;
      border-top: 1px solid var(--border);
      background: var(--surface-subtle);
    }

    .toast {
      position: fixed;
      bottom: 24px;
      right: 24px;
      background: var(--btn-bg);
      color: var(--btn-text);
      padding: 9px 14px;
      border-radius: 8px;
      font-size: 0.8rem;
      font-weight: 500;
      opacity: 0;
      transform: translateY(8px);
      pointer-events: none;
      transition: opacity 0.18s ease, transform 0.18s ease;
      z-index: 100;
    }

    .toast.show {
      opacity: 1;
      transform: translateY(0);
    }

    @media (max-width: 720px) {
      .wrap { padding: 20px 14px 56px; }
      .stat-strip { width: 100%; justify-content: space-between; }
    }
  </style>
</head>
<body>
  <div class="wrap">
    <header class="topbar">
      <div class="brand">
        <div class="brand-row">
          <span class="logo-mark" aria-hidden="true">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">
              <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7h5a3.5 3.5 0 0 1 0 7H6"/>
            </svg>
          </span>
          <h1>newapi-pricing</h1>
          <span class="live-pill"><span class="live-dot"></span>Hourly Sync</span>
        </div>
        <p class="subtitle">Multi-source LLM pricing feed for NewAPI &middot; overrides &gt; models.dev &gt; OpenRouter &gt; LiteLLM</p>
      </div>
      <div class="top-actions">
        <div class="stat-strip">
          <span class="stat-cell"><strong id="stat-models">${totalModels}</strong> models</span>
          <span class="stat-cell"><strong id="stat-providers">${totalProviders}</strong> providers</span>
          <span class="stat-cell">Updated <strong id="stat-time">${generatedIso}</strong></span>
        </div>
        <a class="icon-btn" href="https://github.com/hedeqiang/newapi-pricing" target="_blank" rel="noreferrer">
          <svg class="ico" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <path d="M12 .5C5.65.5.5 5.65.5 12c0 5.08 3.29 9.39 7.86 10.91.57.1.78-.25.78-.55v-2.16c-3.2.7-3.87-1.36-3.87-1.36-.52-1.33-1.28-1.68-1.28-1.68-1.05-.72.08-.7.08-.7 1.16.08 1.77 1.19 1.77 1.19 1.03 1.77 2.7 1.26 3.36.96.1-.75.4-1.26.73-1.55-2.55-.29-5.24-1.28-5.24-5.68 0-1.26.45-2.28 1.19-3.09-.12-.29-.52-1.46.11-3.04 0 0 .97-.31 3.18 1.18a11.1 11.1 0 0 1 5.79 0c2.21-1.49 3.18-1.18 3.18-1.18.63 1.58.23 2.75.11 3.04.74.81 1.19 1.83 1.19 3.09 0 4.41-2.69 5.39-5.25 5.67.41.36.78 1.06.78 2.14v3.17c0 .31.21.66.79.55A11.51 11.51 0 0 0 23.5 12C23.5 5.65 18.35.5 12 .5Z"/>
          </svg>
          GitHub
        </a>
        <button class="icon-btn" id="theme-toggle" type="button" aria-label="Toggle theme"></button>
      </div>
    </header>

    <section class="endpoints">
      <div class="card featured">
        <div class="card-head">
          <span class="card-title">NewAPI Ratio Sync</span>
          <span class="card-tag">Recommended &middot; /api/ratio_config</span>
        </div>
        <div class="url-row">
          <a class="url-code" id="url-ratio-short" href="./api/ratio_config" target="_blank">api/ratio_config</a>
          <button class="copy-btn" data-target="url-ratio-short">
            <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            Copy
          </button>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <span class="card-title">BaseLLM v1 Compatible</span>
          <span class="card-tag">ratio_config-v1-base.json</span>
        </div>
        <div class="url-row">
          <a class="url-code" id="url-ratio" href="./api/newapi/ratio_config-v1-base.json" target="_blank">api/newapi/ratio_config-v1-base.json</a>
          <button class="copy-btn secondary" data-target="url-ratio">
            <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            Copy
          </button>
        </div>
      </div>

      <div class="card">
        <div class="card-head">
          <span class="card-title">Structured Prices JSON</span>
          <span class="card-tag">USD / 1M tokens</span>
        </div>
        <div class="url-row">
          <a class="url-code" id="url-prices" href="./api/prices.json" target="_blank">api/prices.json</a>
          <button class="copy-btn secondary" data-target="url-prices">
            <svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            Copy
          </button>
        </div>
      </div>
    </section>

    <div class="toolbar">
      <div class="search-box">
        <svg class="search-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>
        </svg>
        <input id="q" type="search" placeholder="Search models, e.g. claude-opus-5-6, gpt-5.6, gemini..." />
        <span class="search-kbd">/</span>
      </div>
      <div class="select-wrap">
        <select id="provider" aria-label="Filter by provider"><option value="">All Providers</option></select>
        <svg class="select-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4.5 6.5L8 10l3.5-3.5" />
        </svg>
      </div>
      <div class="select-wrap">
        <select id="sort" aria-label="Sort models">
          <option value="date-desc">Newest first</option>
          <option value="date-asc">Oldest first</option>
          <option value="name-asc">Name A–Z</option>
          <option value="price-asc">Input Price ↑</option>
          <option value="price-desc">Input Price ↓</option>
        </select>
        <svg class="select-chevron" viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M4.5 6.5L8 10l3.5-3.5" />
        </svg>
      </div>
      <div class="seg-group" id="source-tabs" role="tablist">
        <button class="seg-btn active" data-source="">All</button>
        <button class="seg-btn" data-source="models.dev">models.dev</button>
        <button class="seg-btn" data-source="openrouter">openrouter</button>
        <button class="seg-btn" data-source="litellm">litellm</button>
        <button class="seg-btn" data-source="override">override</button>
      </div>
    </div>

    <div class="result-bar">
      <span id="result-count">Loading models...</span>
      <span>Prices in USD per 1M tokens &middot; Click any expression to copy</span>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Model ID</th>
            <th>Released</th>
            <th>Provider</th>
            <th>Source</th>
            <th>Input</th>
            <th>Output</th>
            <th>Cache R / W</th>
            <th>NewAPI billing_expr</th>
          </tr>
        </thead>
        <tbody id="rows"><tr><td colspan="8" class="empty">Loading api/prices.json...</td></tr></tbody>
      </table>
      <div class="load-more-wrap" id="load-more-wrap" style="display:none;">
        <button class="copy-btn secondary" id="load-more" type="button">Show all models</button>
      </div>
    </div>

    <footer class="footer">
      <span>newapi-pricing &middot; <a href="https://github.com/hedeqiang/newapi-pricing/blob/main/LICENSE" target="_blank" rel="noreferrer">MIT License</a></span>
      <span><a href="./api/manifest.json" target="_blank">manifest.json</a> &middot; <a href="https://github.com/hedeqiang/newapi-pricing" target="_blank" rel="noreferrer">hedeqiang/newapi-pricing</a></span>
    </footer>
  </div>

  <div class="toast" id="toast">Copied</div>

  <script>
    // Theme management (defaults to system preference, persisted in localStorage)
    const root = document.documentElement;
    const toggleBtn = document.getElementById("theme-toggle");
    const SUN_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M4.93 4.93l1.41 1.41m11.32 11.32 1.41 1.41M2 12h2m16 0h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41"/></svg>Light';
    const MOON_SVG = '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3a6 6 0 0 0 9 9 9 9 0 1 1-9-9Z"/></svg>Dark';
    function applyTheme(mode) {
      root.setAttribute("data-theme", mode);
      toggleBtn.innerHTML = mode === "dark" ? SUN_SVG : MOON_SVG;
    }
    const savedTheme = localStorage.getItem("np-theme");
    const systemDark = window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
    applyTheme(savedTheme || (systemDark ? "dark" : "light"));
    toggleBtn.addEventListener("click", () => {
      const next = root.getAttribute("data-theme") === "dark" ? "light" : "dark";
      localStorage.setItem("np-theme", next);
      applyTheme(next);
    });

    // Format updated timestamp locally
    const timeEl = document.getElementById("stat-time");
    const parsedTime = new Date(timeEl.textContent);
    if (!Number.isNaN(parsedTime.getTime())) {
      timeEl.title = timeEl.textContent;
      timeEl.textContent = parsedTime.toLocaleString(undefined, {
        month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false
      });
    }

    // Toast helper
    const toastEl = document.getElementById("toast");
    let toastTimer;
    function showToast(msg) {
      toastEl.textContent = msg;
      toastEl.classList.add("show");
      clearTimeout(toastTimer);
      toastTimer = setTimeout(() => toastEl.classList.remove("show"), 1400);
    }

    // Resolve absolute endpoint URLs
    const base = new URL(".", window.location.href).href;
    for (const id of ["url-ratio-short", "url-ratio", "url-prices"]) {
      const el = document.getElementById(id);
      const abs = new URL(el.getAttribute("href"), base).href;
      el.textContent = abs;
      el.href = abs;
    }

    document.querySelectorAll("button[data-target]").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const text = document.getElementById(btn.dataset.target).textContent;
        await navigator.clipboard.writeText(text);
        showToast("URL copied to clipboard");
      });
    });

    const fmt = (v) => (typeof v === "number" ? "$" + v : "—");
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const badgeClass = (s) => "b-" + s.replace(/[^a-z0-9]/gi, "-");

    let allModels = [];
    let activeSource = "";
    let showLimit = 150;

    const qEl = document.getElementById("q");
    const provEl = document.getElementById("provider");
    const sortEl = document.getElementById("sort");
    const rowsEl = document.getElementById("rows");
    const countEl = document.getElementById("result-count");
    const loadMoreWrap = document.getElementById("load-more-wrap");
    const loadMoreBtn = document.getElementById("load-more");

    document.querySelectorAll("#source-tabs .seg-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        document.querySelectorAll("#source-tabs .seg-btn").forEach((b) => b.classList.remove("active"));
        btn.classList.add("active");
        activeSource = btn.dataset.source;
        showLimit = 150;
        render();
      });
    });

    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && document.activeElement !== qEl) {
        e.preventDefault();
        qEl.focus();
      }
    });

    loadMoreBtn.addEventListener("click", () => {
      showLimit = Infinity;
      render();
    });

    rowsEl.addEventListener("click", async (e) => {
      const btn = e.target.closest(".expr-btn");
      if (!btn) return;
      await navigator.clipboard.writeText(btn.dataset.expr);
      showToast("Expression copied: " + btn.dataset.id);
    });

    const dateKey = (d) => (!d ? "" : d.length === 7 ? d + "-00" : d);

    function render() {
      const q = qEl.value.trim().toLowerCase();
      const prov = provEl.value;
      const sortMode = sortEl.value;
      const filtered = allModels.filter((m) => {
        if (prov && m.provider !== prov) return false;
        if (activeSource && m.source !== activeSource) return false;
        if (q && !m.id.toLowerCase().includes(q) && !m.provider.toLowerCase().includes(q)) return false;
        return true;
      });

      filtered.sort((a, b) => {
        if (sortMode === "name-asc") return a.id.localeCompare(b.id);
        if (sortMode === "price-asc" || sortMode === "price-desc") {
          const pa = typeof a.cost?.input === "number" ? a.cost.input : Infinity;
          const pb = typeof b.cost?.input === "number" ? b.cost.input : Infinity;
          if (pa !== pb) {
            if (pa === Infinity) return 1;
            if (pb === Infinity) return -1;
            return sortMode === "price-asc" ? pa - pb : pb - pa;
          }
          return a.id.localeCompare(b.id);
        }
        const ka = dateKey(a.releaseDate);
        const kb = dateKey(b.releaseDate);
        if (ka !== kb) {
          if (!ka) return 1;
          if (!kb) return -1;
          return sortMode === "date-asc" ? ka.localeCompare(kb) : kb.localeCompare(ka);
        }
        return a.id.localeCompare(b.id);
      });

      countEl.textContent = "Showing " + Math.min(filtered.length, showLimit) + " of " + filtered.length + " models";

      if (!filtered.length) {
        rowsEl.innerHTML = '<tr><td colspan="8" class="empty">No matching models.</td></tr>';
        loadMoreWrap.style.display = "none";
        return;
      }

      const slice = filtered.slice(0, showLimit);
      rowsEl.innerHTML = slice.map((m) => {
        const c = m.cost || {};
        const cacheStr = (c.cache_read !== undefined || c.cache_write !== undefined)
          ? fmt(c.cache_read) + " / " + fmt(c.cache_write)
          : "—";
        const enriched = m.enrichedBy ? " +" + m.enrichedBy.join(",") : "";
        return "<tr>" +
          '<td class="model-id">' + esc(m.id) + "</td>" +
          '<td class="num">' + esc(m.releaseDate || "—") + "</td>" +
          '<td class="provider-cell">' + esc(m.provider) + "</td>" +
          '<td><span class="badge ' + badgeClass(m.source) + '">' + esc(m.source + enriched) + "</span></td>" +
          '<td class="num">' + fmt(c.input) + "</td>" +
          '<td class="num">' + fmt(c.output) + "</td>" +
          '<td class="num">' + cacheStr + "</td>" +
          '<td class="expr-cell"><button type="button" class="expr-btn" data-id="' + esc(m.id) + '" data-expr="' + esc(m.billingExpr) + '" title="Click to copy">' + esc(m.billingExpr) + "</button></td>" +
        "</tr>";
      }).join("");

      if (filtered.length > showLimit) {
        loadMoreWrap.style.display = "block";
        loadMoreBtn.textContent = "Show all " + filtered.length + " models";
      } else {
        loadMoreWrap.style.display = "none";
      }
    }

    fetch("./api/prices.json")
      .then((r) => r.json())
      .then((data) => {
        allModels = data.models || [];
        const providers = [...new Set(allModels.map((m) => m.provider))].sort();
        for (const p of providers) {
          const opt = document.createElement("option");
          opt.value = p;
          opt.textContent = p;
          provEl.appendChild(opt);
        }
        render();
      })
      .catch((err) => {
        rowsEl.innerHTML = '<tr><td colspan="7" class="empty">Failed to load prices: ' + esc(err) + "</td></tr>";
      });

    qEl.addEventListener("input", () => { showLimit = 150; render(); });
    provEl.addEventListener("change", () => { showLimit = 150; render(); });
    sortEl.addEventListener("change", () => { showLimit = 150; render(); });
  </script>
</body>
</html>
`;
}
