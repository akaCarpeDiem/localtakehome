/** Page start-up: menu, embed mode, and whichever calculator the page carries. */

function initMenu() {
  const button = document.querySelector("[data-menu]");
  const nav = document.querySelector("#site-nav");
  if (button && nav) {
    button.addEventListener("click", () => {
      const open = nav.classList.toggle("is-open");
      button.setAttribute("aria-expanded", open ? "true" : "false");
    });
  }
  // Close the tools list when clicking elsewhere or pressing Escape.
  const tools = document.querySelector(".tools-menu");
  if (tools) {
    document.addEventListener("click", (event) => {
      if (tools.open && !tools.contains(event.target)) tools.open = false;
    });
    document.addEventListener("keydown", (event) => {
      if (event.key === "Escape" && tools.open) {
        tools.open = false;
        tools.querySelector("summary").focus();
      }
    });
  }
}

function initShortcuts() {
  document.addEventListener("keydown", (event) => {
    if (event.key !== "/" || event.metaKey || event.ctrlKey || event.altKey) return;
    const el = document.activeElement;
    if (el && (el.tagName === "INPUT" || el.tagName === "TEXTAREA" || el.tagName === "SELECT" || el.isContentEditable)) return;
    const field = document.querySelector("#pay-field:not([hidden])") || document.querySelector(".tool-form input");
    if (!field || field.closest("[hidden]")) return;
    event.preventDefault();
    field.focus();
    field.select?.();
  });
}

function initCopyButtons() {
  document.querySelectorAll("[data-copy]").forEach((button) => {
    button.addEventListener("click", async () => {
      const target = document.querySelector(button.dataset.copy);
      if (!target) return;
      try {
        await navigator.clipboard.writeText(target.textContent);
        const label = button.textContent;
        button.textContent = "Copied";
        setTimeout(() => (button.textContent = label), 1600);
      } catch {
        /* the text is visible and can be selected by hand */
      }
    });
  });
}

const STATE_CODES = { al: "AL", ak: "AK", az: "AZ", ar: "AR", ca: "CA", co: "CO", ct: "CT", de: "DE", dc: "DC", fl: "FL", ga: "GA", hi: "HI", id: "ID", il: "IL", in: "IN", ia: "IA", ks: "KS", ky: "KY", la: "LA", me: "ME", md: "MD", ma: "MA", mi: "MI", mn: "MN", ms: "MS", mo: "MO", mt: "MT", ne: "NE", nv: "NV", nh: "NH", nj: "NJ", nm: "NM", ny: "NY", nc: "NC", nd: "ND", oh: "OH", ok: "OK", or: "OR", pa: "PA", ri: "RI", sc: "SC", sd: "SD", tn: "TN", tx: "TX", ut: "UT", vt: "VT", va: "VA", wa: "WA", wv: "WV", wi: "WI", wy: "WY" };

function escHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
}

function initSearch() {
  const dialog = document.querySelector("#site-search");
  const input = document.querySelector("#search-input");
  const list = document.querySelector("#search-results");
  if (!dialog || !input || !list) return;
  let index = null;

  async function ensureIndex() {
    if (index) return index;
    try {
      const res = await fetch("/search-index.json");
      if (res.ok) index = await res.json();
    } catch {
      index = [];
    }
    return index || [];
  }

  function quickCalcMatches(raw) {
    const m = /^\$?([0-9][0-9,.]*)(k)?\s*(?:\/hr|hr|an hour)?\s*([a-zA-Z]{2})?$/i.exec(raw.trim());
    if (!m) return [];
    let amt = parseFloat(m[1].replace(/,/g, ""));
    if (!Number.isFinite(amt) || amt <= 0) return [];
    if (m[2]) amt *= 1000;
    const isHourly = /\/hr|\bhr\b|hour/i.test(raw) || amt <= 250;
    const st = m[3] ? STATE_CODES[m[3].toLowerCase()] : "";
    const out = [];
    if (isHourly) {
      const url = `/hourly-paycheck-calculator/?type=hourly&pay=${amt}${st ? `&state=${st}` : ""}`;
      out.push({ t: `Calculate $${amt}/hr${st ? ` in ${st}` : ""}`, u: url, k: "Instant", d: "Open the live hourly paycheck calculator pre-filled with this wage" });
    } else {
      const fmt = `$${Math.round(amt).toLocaleString("en-US")}`;
      const url = `/?pay=${Math.round(amt)}${st ? `&state=${st}` : ""}`;
      out.push({ t: `Calculate ${fmt}/yr${st ? ` in ${st}` : ""}`, u: url, k: "Instant", d: "Open the live paycheck calculator pre-filled with this salary" });
    }
    return out;
  }

  function render(items, raw) {
    const q = raw.trim().toLowerCase();
    const quick = q ? quickCalcMatches(raw) : [];
    const tokens = q.split(/\s+/).filter(Boolean);
    const stateMatch = tokens.map((tok) => STATE_CODES[tok]).find(Boolean);
    const hits = q
      ? items
          .map((item) => {
            const hay = `${item.t} ${item.k} ${item.u} ${item.d}`.toLowerCase();
            const fullMatch = tokens.every((tok) => hay.includes(tok));
            const stateBoost = stateMatch && quick.length && item.k === "State" && hay.includes(stateMatch.toLowerCase());
            if (!fullMatch && !stateBoost) return null;
            let score = fullMatch ? 2 : 0;
            if (item.t.toLowerCase().startsWith(q)) score += 4;
            else if (item.t.toLowerCase().includes(q)) score += 2;
            if (item.k === "Calculator" || item.k === "State") score += 1;
            return { item, score };
          })
          .filter(Boolean)
          .sort((a, b) => b.score - a.score)
          .slice(0, 10)
          .map((x) => x.item)
      : items.filter((item) => ["/", "/compare/", "/bonus-calculator/", "/401k-calculator/", "/quarterly-tax-calculator/", "/guides/federal-tax-brackets-2027/", "/california-paycheck-calculator/", "/new-york-city-paycheck-calculator/"].includes(item.u)).slice(0, 8);
    const all = [...quick, ...hits];
    if (!all.length) {
      list.innerHTML = `<p class="search-empty">No direct match. Try a state name, city, tool (like "401k" or "bonus"), or a salary like "85000 TX".</p>`;
      return;
    }
    list.innerHTML = all
      .map((item) => `<a class="search-item" href="${escHtml(item.u)}" role="option"><span class="search-kind">${escHtml(item.k)}</span><span class="search-main"><strong>${escHtml(item.t)}</strong><small>${escHtml(item.d)}</small></span></a>`)
      .join("");
  }

  async function open() {
    const items = await ensureIndex();
    if (!dialog.open) dialog.showModal();
    input.value = "";
    render(items, "");
    input.focus();
  }

  document.querySelectorAll("[data-search-open]").forEach((btn) => btn.addEventListener("click", open));
  document.querySelectorAll("[data-search-close]").forEach((btn) => btn.addEventListener("click", () => dialog.close()));
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  input.addEventListener("input", async () => render(await ensureIndex(), input.value));
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      e.preventDefault();
      dialog.close();
    }
  });
  document.addEventListener("keydown", (e) => {
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
      e.preventDefault();
      if (dialog.open) dialog.close();
      else open();
    }
  });
}

function initEmbedBuilder() {
  const form = document.querySelector("[data-embed-builder]");
  if (!form) return;
  const codeEl = document.querySelector("#embed-custom");
  const frameEl = document.querySelector("#embed-preview-frame");
  const linkEl = document.querySelector("#embed-preview-link");
  function update() {
    const path = form.elements.path.value || "/paycheck-calculator/";
    const pay = form.elements.pay.value.trim().replace(/[^0-9.]/g, "");
    const height = Math.max(800, Math.min(2600, parseInt(form.elements.height.value, 10) || 1650));
    const q = new URLSearchParams({ embed: "1" });
    if (pay) q.set("pay", pay);
    const src = `https://localtakehome.com${path}?${q.toString()}`;
    const label = form.elements.path.selectedOptions[0]?.textContent || "Paycheck calculator";
    const snippet = `<iframe title="${label} — LocalTakehome" src="${src}" width="100%" height="${height}" style="border:0;max-width:1100px" loading="lazy"></iframe>\n<p style="font-size:14px">Paycheck calculator by <a href="https://localtakehome.com${path}">LocalTakehome</a></p>`;
    if (codeEl) codeEl.textContent = snippet;
    if (linkEl) linkEl.href = `${path}?${q.toString()}`;
    if (frameEl && frameEl.dataset.loaded === "1") frameEl.src = `${path}?${q.toString()}`;
  }
  form.addEventListener("input", update);
  form.addEventListener("change", update);
  const toggle = document.querySelector("[data-embed-preview]");
  toggle?.addEventListener("click", () => {
    if (!frameEl) return;
    frameEl.hidden = false;
    frameEl.dataset.loaded = "1";
    update();
    toggle.remove();
  });
  update();
}

function parse(json) {
  try {
    return JSON.parse(json || "{}");
  } catch {
    return {};
  }
}

async function boot() {
  // Preferences from an older version of the site that no longer apply.
  try {
    localStorage.removeItem("lth-theme");
    localStorage.removeItem("tth-theme");
  } catch {
    /* ignore */
  }
  initMenu();
  initShortcuts();
  initCopyButtons();
  initSearch();
  initEmbedBuilder();
  if (new URLSearchParams(location.search).get("embed") === "1") document.body.classList.add("embed");

  const calculator = document.querySelector("#calculator");
  if (calculator) {
    const { mountCalculator } = await import("./calculator.mjs");
    mountCalculator(calculator, { preset: parse(calculator.dataset.preset), examples: calculator.dataset.examples !== "off" });
  }
  const tool = document.querySelector("#tool");
  if (tool) {
    const [{ mountTool }, { getTables }] = await Promise.all([import("./tools.mjs"), import("./data.mjs")]);
    mountTool(tool, getTables());
  }
}

boot();
