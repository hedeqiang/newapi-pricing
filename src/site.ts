import type { Manifest } from "./types.js";

export function renderIndexHtml(manifest: Manifest): string {
  const generatedIso = manifest.generatedAt;
  const totalModels = manifest.stats.totalModels;
  const totalProviders = manifest.stats.providers;

  return `<!doctype html>
<html lang="zh-CN">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>newapi-pricing — High-Frequency Multi-Source LLM Pricing Feed</title>
  <style>
    :root {
      --bg: #0b0d12;
      --surface: #131722;
      --surface-2: #1a2030;
      --border: #252d40;
      --text: #e6ebf5;
      --muted: #8e9bb5;
      --accent: #60a5fa;
      --green: #34d399;
      --amber: #fbbf24;
      --purple: #c084fc;
      --mono: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace;
    }
    @media (prefers-color-scheme: light) {
      :root {
        --bg: #f8fafc;
        --surface: #ffffff;
        --surface-2: #f1f5f9;
        --border: #e2e8f0;
        --text: #0f172a;
        --muted: #64748b;
        --accent: #2563eb;
        --green: #059669;
        --amber: #d97706;
        --purple: #7c3aed;
      }
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", sans-serif;
      background: var(--bg);
      color: var(--text);
      line-height: 1.5;
    }
    .wrap { max-width: 1200px; margin: 0 auto; padding: 28px 20px 64px; }
    header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 16px; margin-bottom: 24px; }
    h1 { margin: 0; font-size: 1.65rem; letter-spacing: -0.02em; }
    .subtitle { color: var(--muted); margin: 4px 0 0; font-size: 0.92rem; }
    .meta-pills { display: flex; flex-wrap: wrap; gap: 8px; }
    .pill {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 999px;
      padding: 5px 12px;
      font-size: 0.82rem;
      color: var(--muted);
    }
    .pill strong { color: var(--text); }
    .endpoints {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(290px, 1fr));
      gap: 12px;
      margin-bottom: 22px;
    }
    .card {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      padding: 14px 16px;
    }
    .card-title { font-size: 0.82rem; font-weight: 600; color: var(--muted); margin-bottom: 6px; display: flex; justify-content: space-between; align-items: center; }
    .url-row { display: flex; gap: 8px; align-items: center; }
    .url-code {
      flex: 1;
      font-family: var(--mono);
      font-size: 0.78rem;
      background: var(--surface-2);
      border: 1px solid var(--border);
      border-radius: 6px;
      padding: 7px 10px;
      overflow: hidden;
      text-overflow: ellipsis;
      white-space: nowrap;
      color: var(--text);
      text-decoration: none;
    }
    button.copy {
      background: var(--accent);
      color: #fff;
      border: none;
      border-radius: 6px;
      padding: 7px 12px;
      font-size: 0.78rem;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    button.copy:hover { opacity: 0.9; }
    .controls { display: flex; flex-wrap: wrap; gap: 10px; margin-bottom: 14px; }
    input, select {
      background: var(--surface);
      border: 1px solid var(--border);
      color: var(--text);
      border-radius: 8px;
      padding: 9px 12px;
      font-size: 0.9rem;
    }
    input[type="search"] { flex: 1; min-width: 240px; }
    .table-wrap {
      background: var(--surface);
      border: 1px solid var(--border);
      border-radius: 10px;
      overflow-x: auto;
    }
    table { width: 100%; border-collapse: collapse; font-size: 0.86rem; }
    th, td { text-align: left; padding: 10px 12px; border-bottom: 1px solid var(--border); vertical-align: top; }
    th { background: var(--surface-2); color: var(--muted); font-weight: 600; font-size: 0.78rem; text-transform: uppercase; letter-spacing: 0.03em; position: sticky; top: 0; }
    tr:last-child td { border-bottom: none; }
    .mono { font-family: var(--mono); font-size: 0.8rem; }
    .expr { max-width: 440px; word-break: break-word; color: var(--muted); }
    .badge {
      display: inline-block;
      padding: 2px 7px;
      border-radius: 5px;
      font-size: 0.72rem;
      font-weight: 600;
      font-family: var(--mono);
    }
    .b-models-dev { background: rgba(96, 165, 250, 0.16); color: var(--accent); }
    .b-openrouter { background: rgba(192, 132, 252, 0.16); color: var(--purple); }
    .b-litellm { background: rgba(251, 191, 36, 0.16); color: var(--amber); }
    .b-override { background: rgba(52, 211, 153, 0.16); color: var(--green); }
    .num { font-family: var(--mono); white-space: nowrap; }
    .empty { padding: 36px; text-align: center; color: var(--muted); }
  </style>
</head>
<body>
  <div class="wrap">
    <header>
      <div>
        <h1>newapi-pricing</h1>
        <p class="subtitle">Multi-source LLM pricing feed for NewAPI (overrides &gt; models.dev &gt; OpenRouter &gt; LiteLLM)</p>
      </div>
      <div class="meta-pills">
        <span class="pill">Models: <strong id="stat-models">${totalModels}</strong></span>
        <span class="pill">Providers: <strong id="stat-providers">${totalProviders}</strong></span>
        <span class="pill">Updated: <strong id="stat-time">${generatedIso}</strong></span>
      </div>
    </header>

    <section class="endpoints">
      <div class="card">
        <div class="card-title"><span>NewAPI Ratio Sync URL (v1)</span><span>Drop-in compatible</span></div>
        <div class="url-row">
          <a class="url-code" id="url-ratio" href="./api/newapi/ratio_config-v1-base.json" target="_blank">api/newapi/ratio_config-v1-base.json</a>
          <button class="copy" data-target="url-ratio">Copy URL</button>
        </div>
      </div>
      <div class="card">
        <div class="card-title"><span>Structured Prices JSON</span><span>USD / 1M tokens</span></div>
        <div class="url-row">
          <a class="url-code" id="url-prices" href="./api/prices.json" target="_blank">api/prices.json</a>
          <button class="copy" data-target="url-prices">Copy URL</button>
        </div>
      </div>
      <div class="card">
        <div class="card-title"><span>Build Manifest</span><span>Source stats &amp; warnings</span></div>
        <div class="url-row">
          <a class="url-code" id="url-manifest" href="./api/manifest.json" target="_blank">api/manifest.json</a>
          <button class="copy" data-target="url-manifest">Copy URL</button>
        </div>
      </div>
    </section>

    <div class="controls">
      <input id="q" type="search" placeholder="Search model ID, e.g. claude-opus-5-6, gpt-5.6, gemini..." />
      <select id="provider"><option value="">All Providers</option></select>
      <select id="source">
        <option value="">All Sources</option>
        <option value="override">override</option>
        <option value="models.dev">models.dev</option>
        <option value="openrouter">openrouter</option>
        <option value="litellm">litellm</option>
      </select>
    </div>

    <div class="table-wrap">
      <table>
        <thead>
          <tr>
            <th>Model ID</th>
            <th>Provider</th>
            <th>Source</th>
            <th>Input</th>
            <th>Output</th>
            <th>Cache R / W</th>
            <th>NewAPI billing_expr</th>
          </tr>
        </thead>
        <tbody id="rows"><tr><td colspan="7" class="empty">Loading api/prices.json...</td></tr></tbody>
      </table>
    </div>
  </div>

  <script>
    const base = new URL(".", window.location.href).href;
    for (const id of ["url-ratio", "url-prices", "url-manifest"]) {
      const el = document.getElementById(id);
      const abs = new URL(el.getAttribute("href"), base).href;
      el.textContent = abs;
      el.href = abs;
    }
    document.querySelectorAll("button.copy").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const text = document.getElementById(btn.dataset.target).textContent;
        await navigator.clipboard.writeText(text);
        const orig = btn.textContent;
        btn.textContent = "Copied!";
        setTimeout(() => (btn.textContent = orig), 1200);
      });
    });

    const fmt = (v) => (typeof v === "number" ? "$" + v : "—");
    const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
    const badgeClass = (s) => "b-" + s.replace(/[^a-z0-9]/gi, "-");

    let allModels = [];
    const qEl = document.getElementById("q");
    const provEl = document.getElementById("provider");
    const srcEl = document.getElementById("source");
    const rowsEl = document.getElementById("rows");

    function render() {
      const q = qEl.value.trim().toLowerCase();
      const prov = provEl.value;
      const src = srcEl.value;
      const filtered = allModels.filter((m) => {
        if (prov && m.provider !== prov) return false;
        if (src && m.source !== src) return false;
        if (q && !m.id.toLowerCase().includes(q) && !m.provider.toLowerCase().includes(q)) return false;
        return true;
      });
      if (!filtered.length) {
        rowsEl.innerHTML = '<tr><td colspan="7" class="empty">No matching models.</td></tr>';
        return;
      }
      rowsEl.innerHTML = filtered.slice(0, 500).map((m) => {
        const c = m.cost || {};
        const cacheStr = (c.cache_read !== undefined || c.cache_write !== undefined)
          ? fmt(c.cache_read) + " / " + fmt(c.cache_write)
          : "—";
        const enriched = m.enrichedBy ? " +" + m.enrichedBy.join(",") : "";
        return "<tr>" +
          '<td class="mono"><strong>' + esc(m.id) + "</strong></td>" +
          "<td>" + esc(m.provider) + "</td>" +
          '<td><span class="badge ' + badgeClass(m.source) + '">' + esc(m.source + enriched) + "</span></td>" +
          '<td class="num">' + fmt(c.input) + "</td>" +
          '<td class="num">' + fmt(c.output) + "</td>" +
          '<td class="num">' + cacheStr + "</td>" +
          '<td class="mono expr">' + esc(m.billingExpr) + "</td>" +
        "</tr>";
      }).join("");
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

    qEl.addEventListener("input", render);
    provEl.addEventListener("change", render);
    srcEl.addEventListener("change", render);
  </script>
</body>
</html>
`;
}
