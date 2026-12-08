/* FACEIT maç odasına Premade Radar panelini ekler. lib/analyze.js bu dosyadan önce yüklenir. */
(() => {
  "use strict";

  const A = PremadeAnalyze;
  const ROOM_RE = /\/cs2\/room\/([0-9a-z-]+)/i;

  const STYLE = `
    :host { all: initial; }
    * { box-sizing: border-box; }
    ::selection { background: rgba(255, 85, 0, .35); color: #fff; }
    .panel {
      --bg: #1b1b1e; --bg2: #232327; --bg3: #2c2c32; --line: #313137;
      --text: #ececef; --muted: #a3a3ad; --faint: #6f6f79;
      --accent: #ff5500; --accent-strong: #c94300; --accent-tint: rgba(255, 85, 0, .10);
      --win: #3fbf6b; --loss: #e5484d; --mid: #c9a227;
      position: fixed; top: 76px; right: 16px; z-index: 2147483000;
      width: 360px; max-height: calc(100vh - 96px); display: flex; flex-direction: column;
      background: var(--bg); color: var(--text); border: 1px solid var(--line); border-radius: 10px;
      box-shadow: 0 12px 32px rgba(0,0,0,.45);
      font: 13px/1.4 Inter, "Segoe UI", system-ui, -apple-system, sans-serif;
      font-variant-numeric: tabular-nums;
    }
    .panel.collapsed { width: auto; }
    .panel.collapsed .body { display: none; }
    button { font: inherit; }
    header { display: flex; align-items: center; gap: 4px; padding: 9px 8px 9px 12px; border-bottom: 1px solid var(--line); }
    .panel.collapsed header { border-bottom: 0; }
    .title { flex: 1; font-weight: 700; white-space: nowrap; }
    .title b { color: var(--accent); }
    .title small { color: var(--muted); font-weight: 500; font-size: 11px; margin-left: 6px; }
    .ib { all: unset; width: 26px; height: 26px; border-radius: 6px; display: grid; place-items: center; color: var(--muted); cursor: pointer; }
    .ib:hover { background: var(--bg2); color: var(--text); }
    .ib:focus-visible { outline: 2px solid var(--accent); }
    .ib svg { width: 15px; height: 15px; }
    .body { overflow-y: auto; padding: 12px; scrollbar-width: thin; scrollbar-color: var(--bg3) transparent; }
    .state { padding: 16px 0; color: var(--muted); text-align: center; }
    .state.err { color: #ffb4a8; }
    .btn { all: unset; cursor: pointer; display: inline-block; margin-top: 10px; padding: 6px 12px; border-radius: 6px; background: var(--accent-strong); color: #fff; font-weight: 600; }
    .btn:focus-visible { outline: 2px solid #fff; }
    .spin { width: 18px; height: 18px; border: 2px solid var(--line); border-top-color: var(--accent); border-radius: 50%; animation: s .8s linear infinite; margin: 0 auto 8px; }
    @keyframes s { to { transform: rotate(360deg); } }

    .seg { display: grid; grid-auto-flow: column; grid-auto-columns: 1fr; background: var(--bg2); border: 1px solid var(--line); border-radius: 7px; padding: 2px; margin-bottom: 10px; }
    .seg button { all: unset; text-align: center; padding: 5px 0; border-radius: 5px; font-size: 12px; font-weight: 600; color: var(--muted); cursor: pointer; }
    .seg button:hover { color: var(--text); }
    .seg button[aria-pressed="true"] { background: var(--bg3); color: var(--text); box-shadow: 0 1px 2px rgba(0,0,0,.4); }
    .seg button:focus-visible { outline: 2px solid var(--accent); }

    section + section { border-top: 1px solid var(--line); margin-top: 14px; padding-top: 12px; }
    .team-h { display: flex; align-items: center; gap: 8px; margin-bottom: 10px; }
    .role { font-size: 10px; font-weight: 800; letter-spacing: .08em; text-transform: uppercase; padding: 2px 6px; border-radius: 4px; background: var(--accent-strong); color: #fff; }
    .role.own { background: #3a3a42; }
    .team-h .nm { font-weight: 600; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .team-h .meta { color: var(--muted); font-size: 11.5px; white-space: nowrap; }
    .sh { font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); margin: 14px 0 6px; }
    .muted { color: var(--muted); font-size: 12px; }
    .warn { color: #ffcf8a; font-size: 11px; margin-top: 6px; }
    .good { color: var(--win); } .bad { color: var(--loss); } .mid { color: var(--mid); } .dim { color: var(--muted); }

    .grp { border: 1px solid rgba(255, 85, 0, .45); background: var(--accent-tint); border-radius: 8px; padding: 7px 9px; margin-bottom: 6px; }
    .grp-h { display: flex; align-items: center; gap: 6px; }
    .grp-h .gn { font-weight: 700; flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .tag { font-size: 9.5px; font-weight: 800; letter-spacing: .06em; padding: 1px 5px; border-radius: 4px; border: 1px solid var(--accent); color: var(--accent); white-space: nowrap; }
    .tag.full { background: var(--accent-strong); border-color: var(--accent-strong); color: #fff; }
    .grp-m { color: var(--muted); font-size: 12px; margin-top: 2px; }
    .grp-m b { color: var(--text); font-weight: 600; }
    details summary { cursor: pointer; font-size: 11px; font-weight: 700; letter-spacing: .06em; text-transform: uppercase; color: var(--muted); margin: 10px 0 4px; }
    details summary:focus-visible { outline: 2px solid var(--accent); }
    .row { display: flex; justify-content: space-between; gap: 8px; font-size: 12px; padding: 2px 0; }
    .row span:first-child { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }

    /* Veto görünümü */
    .vrow { border: 1px solid var(--line); border-radius: 8px; margin-bottom: 6px; background: var(--bg2); }
    .vrow-top { all: unset; box-sizing: border-box; width: 100%; display: grid; grid-template-columns: 64px 1fr 48px; gap: 10px; align-items: center; padding: 8px 10px; cursor: pointer; border-radius: 8px; }
    .vrow-top:hover { background: var(--bg3); }
    .vrow-top:focus-visible { outline: 2px solid var(--accent); }
    .vrow.cur { border-color: rgba(255,85,0,.6); }
    .vmap { font-weight: 700; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .vrow.cur .vmap { color: var(--accent); }
    .bars { display: grid; gap: 3px; }
    .bar { display: grid; grid-template-columns: 34px 1fr 52px; align-items: center; gap: 6px; font-size: 10.5px; color: var(--muted); }
    .bar .tr { height: 6px; background: var(--bg3); border-radius: 3px; overflow: hidden; }
    .bar .tr i { display: block; height: 100%; border-radius: 3px; }
    .bar b { text-align: right; font-weight: 600; color: var(--text); white-space: nowrap; }
    .bar b small { color: var(--faint); font-weight: 500; font-size: 10px; margin-left: 3px; }
    .verdict { font-size: 10px; font-weight: 800; letter-spacing: .05em; text-align: center; padding: 3px 0; border-radius: 4px; color: var(--muted); border: 1px solid var(--line); white-space: nowrap; }
    .verdict.ban { background: rgba(229,72,77,.18); color: #ff8a8d; border-color: rgba(229,72,77,.5); }
    .verdict.pick { background: rgba(63,191,107,.16); color: #6fdc93; border-color: rgba(63,191,107,.45); }
    .verdict.few { color: var(--faint); border-style: dashed; }
    .vdetail { display: none; padding: 0 10px 10px; }
    .vrow.open .vdetail { display: block; }
    .pl { display: grid; grid-template-columns: 1fr 54px 64px 40px; gap: 6px; font-size: 12px; padding: 4px 0; border-bottom: 1px solid rgba(255,255,255,.05); align-items: center; }
    .pl.h { font-size: 10px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); }
    .pl span:not(:first-child) { text-align: right; }
    .pl .nm { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .gline { margin-top: 8px; font-size: 12px; background: var(--accent-tint); border: 1px solid rgba(255,85,0,.4); border-radius: 6px; padding: 6px 8px; }

    /* Matris görünümü */
    .mx { width: 100%; border-collapse: separate; border-spacing: 2px; table-layout: fixed; margin: 0 -2px; }
    .mx th { font-size: 9.5px; font-weight: 800; letter-spacing: .04em; color: var(--muted); padding: 2px 0 4px; }
    .mx th.cur { color: var(--accent); }
    .mx th.name { width: 84px; }
    .mx td { height: 26px; border-radius: 4px; text-align: center; font-size: 10.5px; font-weight: 600; white-space: nowrap; letter-spacing: -.02em; padding: 0 1px; }
    .mx td.name { text-align: left; font-size: 12px; letter-spacing: 0; padding-left: 4px; overflow: hidden; text-overflow: ellipsis; border-radius: 0; }
    .mx td.cur { box-shadow: inset 0 0 0 1.5px var(--accent); }
    .mx tr.gh td { height: 22px; font-size: 10px; font-weight: 800; letter-spacing: .06em; color: var(--muted); text-align: left; padding: 6px 0 0 4px; }
    .mx tr.gh.acc td { color: var(--accent); }
    .mx tr.gagg td.name { color: var(--accent); }
    .mx tr.gagg td:not(.name) { font-weight: 800; }
    .legend { display: flex; align-items: center; gap: 6px; margin-top: 10px; font-size: 11px; color: var(--muted); }
    .legend span.sc { display: flex; gap: 2px; }
    .legend span.sc i { width: 16px; height: 10px; border-radius: 2px; display: block; }
    .note { font-size: 11.5px; color: var(--muted); margin-top: 8px; }

    /* Kadro ve rol etiketleri */
    .kd-h, .kd { display: grid; grid-template-columns: 22px minmax(0, 1fr) 44px 36px; gap: 8px; align-items: center; }
    .kd-h { font-size: 10px; font-weight: 700; letter-spacing: .05em; text-transform: uppercase; color: var(--muted); padding-bottom: 4px; }
    .kd-h span:nth-child(n+3), .kd > span:nth-child(n+3) { text-align: right; }
    .kd { padding: 6px 0; border-top: 1px solid rgba(255,255,255,.05); font-size: 12px; }
    .lvl { width: 22px; height: 22px; border-radius: 50%; border: 1.5px solid var(--faint); display: grid; place-items: center; font-size: 10.5px; font-weight: 800; color: var(--muted); }
    .lvl.hi { border-color: var(--accent); color: var(--text); }
    .kd .who { min-width: 0; }
    .kd .nmr { display: flex; align-items: baseline; gap: 6px; }
    .kd .nmr b { font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    .kd .nmr small { color: var(--faint); font-size: 10.5px; white-space: nowrap; }
    .chips { display: flex; flex-wrap: wrap; gap: 3px; margin-top: 3px; }
    .chip { font-size: 10px; font-weight: 700; padding: 1px 5px; border-radius: 4px; background: rgba(255,255,255,.07); color: var(--text); white-space: nowrap; }
    .chip small { color: var(--muted); font-weight: 600; margin-left: 3px; font-size: 10px; }
    .chip.awp { background: rgba(120,140,255,.16); color: #c3cbff; }
    .chip.rifler { background: transparent; border: 1px solid var(--line); color: var(--muted); }
    .chip.new { background: rgba(255,207,138,.13); color: #ffcf8a; }
    .chip.smurf { background: rgba(229,72,77,.18); color: #ff9a9c; }
    .tag.fr { border-color: #6f8cff; color: #b7c3ff; }
    .pl .chips { margin-top: 2px; }
    .pl .nm { white-space: normal; }
    .pl .nm .t { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  `;

  const ICON_PATHS = {
    refresh: ["M13.5 8a5.5 5.5 0 1 1-1.6-3.9", "M13.5 2.5v3h-3"],
    gear: ["M8 1.8v1.6M8 12.6v1.6M14.2 8h-1.6M3.4 8H1.8M12.4 3.6l-1.1 1.1M4.7 11.3l-1.1 1.1M12.4 12.4l-1.1-1.1M4.7 4.7 3.6 3.6"],
    min: ["M3.5 8h9"],
    plus: ["M3.5 8h9", "M8 3.5v9"],
  };
  const ABBR = { Dust2: "DUS", Anubis: "ANU", Mirage: "MIR", Inferno: "INF", Ancient: "ANC", Nuke: "NUK", Cache: "CAC", Vertigo: "VER", Train: "TRN", Overpass: "OVP" };
  const VERDICT = { pick: "SEÇ", ban: "BAN", even: "DENK", few: "AZ VERİ", none: "" };

  let currentId = null;
  let runToken = 0;
  let host = null;
  let ui = null;
  const view = { mode: "veto", matrix: "all", openMap: undefined };

  /* ---------- Yardımcılar ---------- */

  function h(tag, props, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v);
    }
    for (const kid of kids.flat(Infinity)) {
      if (kid == null || kid === false) continue;
      el.append(kid instanceof Node ? kid : String(kid));
    }
    return el;
  }

  const SVG_NS = "http://www.w3.org/2000/svg";
  function icon(name) {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("fill", "none");
    svg.setAttribute("stroke", "currentColor");
    svg.setAttribute("stroke-width", "1.6");
    svg.setAttribute("stroke-linecap", "round");
    svg.setAttribute("stroke-linejoin", "round");
    svg.setAttribute("aria-hidden", "true");
    if (name === "gear") {
      const c = document.createElementNS(SVG_NS, "circle");
      c.setAttribute("cx", "8");
      c.setAttribute("cy", "8");
      c.setAttribute("r", "2.2");
      svg.append(c);
    }
    for (const d of ICON_PATHS[name]) {
      const p = document.createElementNS(SVG_NS, "path");
      p.setAttribute("d", d);
      svg.append(p);
    }
    return svg;
  }

  const pct = (r) => (r && r.n ? Math.round((100 * r.w) / r.n) : null);
  const wl = (r) => (r && r.n ? `${r.w}-${r.l}` : "–");
  const tone = (r) => {
    const p = pct(r);
    return !r || r.n < 2 || p == null ? "dim" : p >= 60 ? "good" : p <= 40 ? "bad" : "mid";
  };
  function tint(r) {
    if (!r || !r.n) return "background:rgba(255,255,255,.025);color:var(--faint)";
    if (r.n < 2) return "background:rgba(255,255,255,.06);color:var(--muted)";
    const p = r.w / r.n;
    if (p >= 0.6) return `background:rgba(63,191,107,${(0.16 + (0.42 * (p - 0.6)) / 0.4).toFixed(2)})`;
    if (p <= 0.4) return `background:rgba(229,72,77,${(0.16 + (0.42 * (0.4 - p)) / 0.4).toFixed(2)})`;
    return "background:rgba(201,162,39,.16)";
  }
  const sizeLabel = (k) => (k >= 5 ? "FULL 5" : k === 4 ? "4'LÜ" : k === 3 ? "TRIO" : "DUO");
  const avgLevel = (t) => {
    const lv = t.players.map((p) => p.level).filter((x) => x != null);
    return lv.length ? (lv.reduce((a, b) => a + b, 0) / lv.length).toFixed(1) : "?";
  };

  function ago(sec) {
    if (!sec) return "";
    const days = Math.floor((Date.now() / 1000 - sec) / 86400);
    if (days <= 0) return "bugün";
    if (days === 1) return "dün";
    if (days < 30) return `${days} gün önce`;
    return `${Math.floor(days / 30)} ay önce`;
  }

  function chip(t) {
    return h("span", { class: `chip ${t.key}` }, t.label, t.value ? h("small", null, t.value) : null);
  }
  function roleChips(team, id, map) {
    const prof = team.profiles && team.profiles[id];
    const r = A.roleTags(prof, map);
    const flag = A.accountFlag(prof);
    if (!r.tags.length && !flag) return null;
    const title = r.scope
      ? `Rol: ${r.scope === "genel" ? "tüm zamanlar" : r.scope} istatistiğinden (${r.n} maç)${flag ? ` · ${flag.reasons.join(", ")}` : ""}`
      : flag ? flag.reasons.join(", ") : "";
    return h("span", { class: "chips", title }, flag ? chip({ key: flag.key, label: flag.label }) : null, r.tags.map(chip));
  }
  const isFriendGroup = (team, ids) =>
    (team.friendPairs || []).some((f) => ids.includes(f.ids[0]) && ids.includes(f.ids[1]));
  const wlText = (r) => `${r.w}G ${r.l}M`;

  // Premade kümeleri: en çok birlikte oynayan gruptan başlayarak her oyuncu tek kümeye girer.
  function clusters(team, minMatches = 3) {
    const used = new Set();
    const out = [];
    for (const g of [...team.groups].sort((a, b) => b.n - a.n)) {
      if (g.n < minMatches || g.ids.some((id) => used.has(id))) continue;
      g.ids.forEach((id) => used.add(id));
      out.push(g);
    }
    return { groups: out, inGroup: (id) => used.has(id) };
  }

  /* ---------- Panel kabuğu ---------- */

  async function ensurePanel() {
    if (host && host.isConnected) return;
    host = h("div", { id: "premade-radar-host" });
    const root = host.attachShadow({ mode: "closed" });
    const style = h("style");
    style.textContent = STYLE;
    const sub = h("small");
    const body = h("div", { class: "body" });
    const minBtn = h("button", { class: "ib", title: "Küçült", "aria-label": "Küçült", onclick: toggleCollapsed }, icon("min"));
    const panel = h(
      "div",
      { class: "panel", role: "complementary", "aria-label": "Premade Radar" },
      h(
        "header",
        null,
        h("div", { class: "title" }, h("b", null, "Premade"), " Radar", sub),
        h("button", { class: "ib", title: "Yenile (önbelleği atla)", "aria-label": "Yenile", onclick: () => currentId && run(currentId, true) }, icon("refresh")),
        h("button", { class: "ib", title: "Ayarlar", "aria-label": "Ayarlar", onclick: openOptions }, icon("gear")),
        minBtn
      ),
      body
    );
    root.append(style, panel);
    document.documentElement.append(host);
    ui = { panel, body, sub, minBtn };
    try {
      const { uiCollapsed, uiView, uiMatrix } = await browser.storage.local.get(["uiCollapsed", "uiView", "uiMatrix"]);
      setCollapsed(!!uiCollapsed);
      if (uiView === "veto" || uiView === "matrix") view.mode = uiView;
      if (["all", "solo", "together"].includes(uiMatrix)) view.matrix = uiMatrix;
    } catch (_) {}
  }

  const openOptions = () => browser.runtime.sendMessage({ type: "openOptions" });

  function setCollapsed(c) {
    ui.panel.classList.toggle("collapsed", c);
    ui.minBtn.replaceChildren(icon(c ? "plus" : "min"));
    ui.minBtn.title = c ? "Büyüt" : "Küçült";
    ui.minBtn.setAttribute("aria-label", ui.minBtn.title);
  }

  function toggleCollapsed() {
    const c = !ui.panel.classList.contains("collapsed");
    setCollapsed(c);
    browser.storage.local.set({ uiCollapsed: c }).catch(() => {});
  }

  function removePanel() {
    if (host) host.remove();
    host = null;
    ui = null;
  }

  const setBody = (...nodes) => ui.body.replaceChildren(...nodes.flat());

  /* ---------- Durumlar ---------- */

  function renderLoading() {
    ui.sub.textContent = "";
    setBody(h("div", { class: "state", role: "status" }, h("div", { class: "spin" }), "Oyuncu geçmişleri taranıyor…"));
  }

  function renderError(err) {
    const needsSettings = ["NO_KEY", "AUTH", "NETWORK"].includes(err.code);
    setBody(
      h(
        "div",
        { class: "state err", role: "alert" },
        err.message,
        needsSettings ? h("div", null, h("button", { class: "btn", onclick: openOptions }, "Ayarları aç")) : null
      )
    );
  }

  /* ---------- Ortak parçalar ---------- */

  function teamHead(team, label, own) {
    return h(
      "div",
      { class: "team-h" },
      h("span", { class: `role ${own ? "own" : ""}` }, label),
      h("span", { class: "nm", title: team.name }, team.name),
      h("span", { class: "meta" }, `ort. seviye ${avgLevel(team)}`)
    );
  }

  function groupCards(team, res) {
    const nodes = [];
    if (!team.groups.length) {
      nodes.push(h("div", { class: "muted" }, `Son ${res.matchCount} maçta bu takımdan kimse birlikte oynamamış. Muhtemelen hepsi solo.`));
      nodes.push(...friendHints(team, res));
      return nodes;
    }
    for (const g of team.groups.slice(0, 4)) {
      nodes.push(
        h(
          "div",
          { class: "grp" },
          h(
            "div",
            { class: "grp-h" },
            h("span", { class: "gn", title: g.names.join(" + ") }, g.names.join(" + ")),
            isFriendGroup(team, g.ids) ? h("span", { class: "tag fr", title: "Bu oyunculardan en az ikisi FACEIT'te arkadaş" }, "ARKADAŞ") : null,
            h("span", { class: `tag ${g.ids.length >= 5 ? "full" : ""}` }, sizeLabel(g.ids.length))
          ),
          h(
            "div",
            { class: "grp-m" },
            h("b", null, `${g.n} maç`),
            " tam bu kadroyla · ",
            h("span", { class: tone(g), title: `${g.w} galibiyet, ${g.l} mağlubiyet` }, `${wlText(g)} (%${pct(g)})`),
            g.lastAt ? ` · son: ${ago(g.lastAt)}` : ""
          )
        )
      );
    }
    if (team.groups.length > 4) nodes.push(h("div", { class: "muted" }, `+${team.groups.length - 4} grup daha`));
    nodes.push(...friendHints(team, res));

    if (team.pairs.length && team.groups.some((g) => g.ids.length >= 3)) {
      nodes.push(
        h(
          "details",
          null,
          h("summary", null, `İkililer (${team.pairs.length})`),
          team.pairs.map((p) => h("div", { class: "row" }, h("span", null, p.names.join(" + ")), h("span", { class: tone(p) }, `${p.n} maç · ${wlText(p)}`)))
        )
      );
    }
    if (team.against.length) {
      nodes.push(
        h(
          "details",
          null,
          h("summary", null, `Birbirine karşı oynamışlar (${team.against.length})`),
          team.against.map((p) => h("div", { class: "row" }, h("span", null, p.names.join(" vs ")), h("span", null, `${p.n} maç`)))
        )
      );
    }
    return nodes;
  }

  // FACEIT arkadaşı olup son N maçta hiç birlikte oynamamış ikililer: ilk kez birlikte giriyor olabilirler.
  function friendHints(team, res) {
    const played = new Set(team.pairs.map((p) => p.ids.join("|")));
    const order = team.players.map((p) => p.id);
    const fresh = (team.friendPairs || []).filter((f) => !played.has([...f.ids].sort((a, b) => order.indexOf(a) - order.indexOf(b)).join("|")));
    if (!fresh.length) return [];
    return [
      h(
        "div",
        { class: "note", style: "margin-top:4px" },
        `FACEIT'te arkadaş ama son ${res.matchCount} maçta birlikte oynamamışlar: `,
        fresh.map((f, i) => [i ? ", " : "", h("b", { style: "color:var(--text)" }, f.names.join(" + "))])
      ),
    ];
  }

  /* ---------- Kadro ---------- */

  function kadroView(team, res) {
    const map = res.currentMap && res.currentMap !== "?" ? res.currentMap : null;
    const rows = team.stats.map((p) => {
      const prof = (team.profiles && team.profiles[p.id]) || {};
      const level = prof.level ?? p.level;
      const r = map ? A.playerMap(p, map, "all") : p.overall;
      return h(
        "div",
        { class: "kd" },
        h("span", { class: `lvl ${level >= 9 ? "hi" : ""}`, title: `Seviye ${level ?? "?"}` }, level ?? "?"),
        h(
          "div",
          { class: "who" },
          h("div", { class: "nmr" }, h("b", { title: p.nickname }, p.nickname), prof.elo ? h("small", null, `${prof.elo} Elo`) : null),
          roleChips(team, p.id, map)
        ),
        h("span", { class: tone(r), title: r.n ? `${r.w} galibiyet, ${r.l} mağlubiyet` : "" }, wl(r)),
        h("span", { class: "dim" }, r.kd ?? "–")
      );
    });
    return [
      h("div", { class: "sh" }, `Kadro · ${map || "genel"}`),
      h("div", { class: "kd-h" }, h("span"), h("span", null, "Oyuncu · rol"), h("span", { title: `Son ${res.matchCount} maçta ${map || "tüm maplerde"}` }, map ? "Mapte" : "Son N"), h("span", null, "K/D")),
      rows,
    ];
  }

  /* ---------- Veto görünümü ---------- */

  function vetoView(res, subject, reference, labels) {
    if (view.openMap === undefined) view.openMap = res.pool.includes(res.currentMap) ? res.currentMap : null;
    const bar = (label, r, color) =>
      h(
        "div",
        { class: "bar" },
        h("span", null, label),
        h("span", { class: "tr" }, h("i", { style: `width:${pct(r) ?? 0}%;background:${color}` })),
        h("b", null, pct(r) == null ? "–" : `%${pct(r)}`, h("small", null, r.n ? `${r.n}` : ""))
      );

    const rows = res.veto.map((v) => {
      const open = view.openMap === v.map;
      const groupLines = subject.groups
        .map((g) => ({ g, m: g.maps.find((x) => x.map === v.map) }))
        .filter((x) => x.m)
        .slice(0, 2)
        .map(({ g, m }) =>
          h(
            "div",
            { class: "gline" },
            h("b", null, g.names.join(" + ")),
            h("br"),
            `Bu ${g.ids.length} oyuncu birlikte ${v.map} oynadığı ${m.n} maçta: `,
            h("b", { class: tone(m) }, `${m.w} galibiyet, ${m.l} mağlubiyet`)
          )
        );
      const players = subject.stats.map((p) => {
        const s = A.playerMap(p, v.map, "solo");
        const t = A.playerMap(p, v.map, "together");
        const all = A.playerMap(p, v.map, "all");
        return h(
          "div",
          { class: "pl" },
          h("span", { class: "nm" }, h("span", { class: "t", title: p.nickname }, p.nickname), roleChips(subject, p.id, v.map)),
          h("span", { class: tone(s) }, wl(s)),
          h("span", { class: tone(t) }, wl(t)),
          h("span", { class: "dim" }, all.kd ?? "–")
        );
      });
      return h(
        "div",
        { class: `vrow ${v.map === res.currentMap ? "cur" : ""} ${open ? "open" : ""}` },
        h(
          "button",
          {
            class: "vrow-top",
            "aria-expanded": String(open),
            onclick: () => {
              view.openMap = open ? null : v.map;
              renderResult(res);
            },
          },
          h("span", { class: "vmap", title: v.map }, v.map),
          h("span", { class: "bars" }, bar(labels.them, v.them, "var(--loss)"), v.us ? bar(labels.us, v.us, "var(--win)") : null),
          VERDICT[v.verdict] ? h("span", { class: `verdict ${v.verdict}` }, VERDICT[v.verdict]) : h("span")
        ),
        h(
          "div",
          { class: "vdetail" },
          h("div", { class: "pl h" }, h("span", null, `${labels.them} oyuncu`), h("span", null, "Solo"), h("span", null, "Birlikte"), h("span", null, "K/D")),
          players,
          groupLines
        )
      );
    });

    return [
      h("div", { class: "sh" }, reference ? `Mapler · ${labels.us === "Biz" ? "senin" : "A takımının"} lehine olandan aleyhine` : "Mapler"),
      rows,
      h(
        "div",
        { class: "note" },
        `Oranlar 5 oyuncunun son ${res.matchCount} maçının toplamı; çubuğun yanındaki küçük sayı oyuncu-maç adedi. Fark 10 puanı geçerse öneri çıkar.`
      ),
    ];
  }

  /* ---------- Matris görünümü ---------- */

  function matrixView(res, subject, reference, labels) {
    const pool = res.pool;
    const mode = view.matrix;
    const cell = (r, m) =>
      h("td", { class: m === res.currentMap ? "cur" : "", style: tint(r), title: `${m}: ${wl(r)}${r && r.kd ? ` · K/D ${r.kd}` : ""}` }, wl(r));
    const prow = (p) => h("tr", null, h("td", { class: "name", title: p.nickname }, p.nickname), pool.map((m) => cell(A.playerMap(p, m, mode), m)));
    const gh = (text, acc) => h("tr", { class: `gh ${acc ? "acc" : ""}` }, h("td", { colspan: String(pool.length + 1) }, text));

    const cl = clusters(subject);
    const byId = new Map(subject.stats.map((p) => [p.id, p]));
    const rows = [];
    for (const g of cl.groups) {
      rows.push(gh(`${sizeLabel(g.ids.length)} · ${g.n} maç birlikte`, true));
      g.ids.forEach((id) => byId.has(id) && rows.push(prow(byId.get(id))));
      if (mode !== "solo") {
        rows.push(
          h("tr", { class: "gagg" }, h("td", { class: "name" }, "Birlikte"), pool.map((m) => cell(g.maps.find((x) => x.map === m) || { w: 0, l: 0, n: 0 }, m)))
        );
      }
    }
    const solo = subject.stats.filter((p) => !cl.inGroup(p.id));
    if (solo.length) {
      rows.push(gh(cl.groups.length ? "SOLO" : "OYUNCULAR"));
      solo.forEach((p) => rows.push(prow(p)));
    }
    rows.push(gh("TOPLAM"));
    rows.push(h("tr", null, h("td", { class: "name" }, labels.them), pool.map((m) => cell(A.teamMap(subject.stats, m, mode), m))));
    if (reference) rows.push(h("tr", null, h("td", { class: "name" }, labels.us), pool.map((m) => cell(A.teamMap(reference.stats, m, mode), m))));

    const seg = [
      ["all", "Tümü"],
      ["solo", "Solo"],
      ["together", "Birlikte"],
    ].map(([k, l]) =>
      h(
        "button",
        {
          "aria-pressed": String(mode === k),
          onclick: () => {
            view.matrix = k;
            browser.storage.local.set({ uiMatrix: k }).catch(() => {});
            renderResult(res);
          },
        },
        l
      )
    );

    const notes = {
      all: `Tümü: oyuncunun son ${res.matchCount} maçı.`,
      solo: "Solo: şu anki takım arkadaşlarından hiçbiri yanında değilken oynadığı maçlar.",
      together: "Birlikte: şu anki takım arkadaşlarından en az biriyle aynı tarafta oynadığı maçlar.",
    };

    return [
      h("div", { class: "seg", role: "group", "aria-label": "Maç türü" }, seg),
      h(
        "table",
        { class: "mx" },
        h("thead", null, h("tr", null, h("th", { class: "name" }), pool.map((m) => h("th", { class: m === res.currentMap ? "cur" : "", title: m }, ABBR[m] || m.slice(0, 3).toUpperCase())))),
        h("tbody", null, rows)
      ),
      h(
        "div",
        { class: "legend" },
        "Kötü",
        h("span", { class: "sc" }, [0.1, 0.3, 0.5, 0.7, 0.9].map((p) => h("i", { style: tint({ w: p * 10, l: 10 - p * 10, n: 10 }) }))),
        "İyi · hücre: G-M"
      ),
      h("div", { class: "note" }, notes[mode]),
    ];
  }

  /* ---------- Sonuç ---------- */

  function renderResult(res) {
    ui.sub.textContent = `son ${res.matchCount} maç${res.currentMap ? ` · ${res.currentMap}` : ""}`;
    const subject = res.teams.find((t) => t.faction === res.subjectFaction) || res.teams[0];
    const reference = res.teams.find((t) => t.faction === res.referenceFaction) || null;
    const labels = res.inMatch ? { them: "Rakip", us: "Biz" } : { them: "B", us: "A" };

    const viewSeg = h(
      "div",
      { class: "seg", role: "group", "aria-label": "Görünüm" },
      [
        ["veto", "Veto"],
        ["matrix", "Matris"],
      ].map(([k, l]) =>
        h(
          "button",
          {
            "aria-pressed": String(view.mode === k),
            onclick: () => {
              view.mode = k;
              browser.storage.local.set({ uiView: k }).catch(() => {});
              renderResult(res);
            },
          },
          l
        )
      )
    );

    const nodes = [viewSeg];
    if (!res.inMatch && reference) {
      nodes.push(h("div", { class: "note", style: "margin:0 0 10px" }, `Bu maçta değilsin. A = ${reference.name}, B = ${subject.name}.`));
    }

    nodes.push(
      h(
        "section",
        null,
        teamHead(subject, res.inMatch ? "Rakip" : "Takım B", false),
        groupCards(subject, res),
        kadroView(subject, res),
        view.mode === "matrix" ? matrixView(res, subject, reference, labels) : vetoView(res, subject, reference, labels),
        subject.warnings.map((w) => h("div", { class: "warn" }, w))
      )
    );

    if (reference && (res.showOwnTeam || !res.inMatch)) {
      nodes.push(
        h(
          "section",
          null,
          teamHead(reference, res.inMatch ? "Senin takımın" : "Takım A", true),
          groupCards(reference, res),
          kadroView(reference, res),
          reference.warnings.map((w) => h("div", { class: "warn" }, w))
        )
      );
    }

    const scroll = ui.body.scrollTop;
    setBody(nodes);
    ui.body.scrollTop = scroll;
  }

  /* ---------- Akış ---------- */

  async function run(matchId, force = false) {
    const token = ++runToken;
    await ensurePanel();
    renderLoading();
    let res;
    try {
      res = await browser.runtime.sendMessage({ type: "analyze", matchId, force });
    } catch (e) {
      res = { error: { code: "UNKNOWN", message: String((e && e.message) || e) } };
    }
    if (token !== runToken || !ui) return;
    if (!res || res.error) renderError((res && res.error) || { message: "Bilinmeyen hata" });
    else renderResult(res);
  }

  function check() {
    const m = location.pathname.match(ROOM_RE);
    const id = m ? m[1] : null;
    if (id === currentId) {
      if (id && host && !host.isConnected) document.documentElement.append(host);
      return;
    }
    currentId = id;
    view.openMap = undefined;
    if (!id) {
      runToken++;
      removePanel();
      return;
    }
    run(id);
  }

  // FACEIT tek sayfalık uygulama: URL değişikliklerini yakalamak için periyodik kontrol.
  setInterval(check, 1000);
  check();
})();
