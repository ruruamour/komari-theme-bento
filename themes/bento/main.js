import "./style.css";
import { startApp, pref, on as isOn } from "../../core/app.js";
import { refs, setText, setHTML, setStyle, setAttr, toggle, reorder, esc, debounce } from "../../core/dom.js";
import * as F from "../../core/format.js";
import { t, extend, getLang } from "../../core/i18n.js";
import { flagSrc } from "../../core/meta.js";
import { TimeChart, spark, ring, setRing } from "../../core/chart.js";
import { SORTS, matches } from "../../core/store.js";
import { createSeries, availableRanges } from "../../core/detail.js";
import { icon as coreIcon } from "../../core/icons.js";

extend({
  zh: {
    health: "健康度",
    liveTraffic: "实时流量",
    lastHour: "近 1 小时",
    nRegions: "{n} 个地区",
    fleetSum: "{n} 台服务器 · {m} 个地区",
    lastReport: "最后上报 {t}",
    specs: "配置",
    toggleMode: "切换浅色 / 深色",
    more: "+{n}",
    memShort: "内存",
    switchNode: "切换节点",
    since: "已运行",
    statsLoad: "负载 1 / 5 / 15",
    peak: "峰值",
    tcpUdp: "TCP / UDP",
    retry: "重试",
    group: "分组",
    coresAll: "{n} 核",
    filterRegion: "点击地区筛选",
    regionFiltered: "已筛选：{r}",
    clearFilter: "清除",
    temp: "温度",
    vram: "显存",
    cycleReset: "周期重置",
  },
  en: {
    health: "Fleet health",
    liveTraffic: "Live traffic",
    lastHour: "Last hour",
    nRegions: "{n} regions",
    fleetSum: "{n} servers · {m} regions",
    lastReport: "Last seen {t}",
    specs: "Specs",
    toggleMode: "Toggle light / dark",
    more: "+{n}",
    memShort: "RAM",
    switchNode: "Switch node",
    since: "Up for",
    statsLoad: "Load 1 / 5 / 15",
    peak: "Peak",
    tcpUdp: "TCP / UDP",
    retry: "Retry",
    group: "Group",
    coresAll: "{n} cores",
    filterRegion: "Click region to filter",
    regionFiltered: "Filtered: {r}",
    clearFilter: "Clear",
    temp: "Temp",
    vram: "VRAM",
    cycleReset: "Cycle resets",
  },
});

/* ------------------------------------------------------------ helpers */
const LOCAL_ICONS = {
  check: '<path d="m5 12.5 4.2 4.2L19 7"/>',
  heart: '<path d="M12 20s-7.5-4.4-7.5-10.1A4.4 4.4 0 0 1 12 7.3a4.4 4.4 0 0 1 7.5 2.6C19.5 15.6 12 20 12 20z"/>',
  alert: '<path d="M12 8v5M12 16.5h.01"/><circle cx="12" cy="12" r="9"/>',
};
const icon = (name, cls = "") =>
  LOCAL_ICONS[name]
    ? `<svg class="i ${cls}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${LOCAL_ICONS[name]}</svg>`
    : coreIcon(name, cls);

const badge = (k, ic) => `<span class="badge k-${k}">${icon(ic)}</span>`;
const flagImg = (cc, cls = "") => `<img class="${cls}" src="${flagSrc(cc)}" alt="${esc(cc)}" decoding="async">`;
const pctTxt = (p) => (p >= 99.95 ? "100" : p >= 10 ? p.toFixed(0) : p.toFixed(1));
const pair = (used, total) => {
  const tp = F.bytesParts(total);
  const div = 1024 ** ["B", "KB", "MB", "GB", "TB", "PB"].indexOf(tp.unit);
  const u = used / div;
  return `${u.toFixed(u >= 100 ? 0 : 1)} / ${tp.value} ${tp.unit}`;
};
const pairCompact = (used, total) => {
  const tp = F.bytesParts(total, total >= 10 * 1024 ** 3 ? 0 : 1);
  const div = 1024 ** ["B", "KB", "MB", "GB", "TB", "PB"].indexOf(tp.unit);
  const u = used / div;
  const unit = tp.unit === "B" ? "B" : tp.unit[0];
  return `${u.toFixed(u >= 100 ? 0 : 1)}/${tp.value}${unit}`;
};
const shortDate = (ms) => {
  if (!ms) return "";
  const d = new Date(ms);
  return `${d.getMonth() + 1}/${d.getDate()}`;
};
const coresTxt = (n) => (getLang() === "en" && n === 1 ? "1 core" : t("coresN", { n }));
const intAxis = (fmt) => (x) => (Math.abs(x - Math.round(x)) < 1e-6 ? fmt(Math.round(x)) : "");
const crit = (p) => (p >= 90 ? "crit" : p >= 80 ? "warn" : "ok");
const osLabel = (v) => v.os.name + (v.os.version ? " " + v.os.version.replace(/ LTS$/, "") : "");
const PALETTE = ["var(--cpu)", "var(--mem)", "var(--up)", "var(--disk)", "var(--down)", "var(--ok)", "var(--lilac)", "var(--sky)"];

/* --------------------------------------------------------- colour mode */
const MODE_KEY = "kt-bento-mode";
const DEF_KEY = "kt-bento-mode-default";
const mq = typeof matchMedia === "function" ? matchMedia("(prefers-color-scheme: dark)") : { matches: false, addEventListener() {} };
const modeListeners = new Set();
const safeGet = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const safeSet = (k, v) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* storage disabled */
  }
};
let adminMode = safeGet(DEF_KEY) || "auto";

function resolvedMode() {
  const o = safeGet(MODE_KEY);
  if (o === "light" || o === "dark") return o;
  if (adminMode === "light" || adminMode === "dark") return adminMode;
  return mq.matches ? "dark" : "light";
}
function applyMode(animate = false) {
  const root = document.documentElement;
  const m = resolvedMode();
  if (animate) {
    root.classList.add("mode-anim");
    clearTimeout(applyMode.timer);
    applyMode.timer = setTimeout(() => root.classList.remove("mode-anim"), 450);
  }
  root.dataset.theme = m;
  root.style.colorScheme = m;
  document.querySelector('meta[name="theme-color"]')?.setAttribute("content", m === "dark" ? "#0f0d1a" : "#f4f2fb");
  for (const fn of modeListeners) fn(m);
}
applyMode();
mq.addEventListener?.("change", () => applyMode(true));

/* --------------------------------------------------------------- shell */
const shell = {
  mount(root, ctx) {
    this.ctx = ctx;
    const zh = getLang() === "zh";
    root.innerHTML = `
      <svg class="defs" aria-hidden="true"><defs>
        ${["cpu", "mem", "disk", "ok"]
          .map((k) => `<linearGradient id="bt-${k}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" style="stop-color:var(--${k})"/><stop offset="1" style="stop-color:var(--${k}-2)"/></linearGradient>`)
          .join("")}
      </defs></svg>
      <div class="bg" aria-hidden="true"><i class="blob b1"></i><i class="blob b2"></i><i class="blob b3"></i><i class="blob b4"></i></div>
      <header class="top">
        <div class="top-l">
          <p class="hello" data-r="hello"><span data-r="greet"></span><span class="wave">👋</span><span class="hello-date" data-r="date"></span></p>
          <a class="site" href="/" data-nav data-r="site">Komari</a>
          <p class="desc" data-r="desc"></p>
        </div>
        <div class="dock">
          <span class="live" data-r="live" data-state="connecting"><i></i><span data-r="liveText">${t("connecting")}</span></span>
          <button class="lang" type="button" data-r="lang" title="${t("language")}" aria-label="${t("language")}"><span${zh ? ' class="on"' : ""}>中</span><span${zh ? "" : ' class="on"'}>EN</span></button>
          <button class="ibtn" type="button" data-r="mode" title="${t("toggleMode")}" aria-label="${t("toggleMode")}"><span class="mode-i sun">${icon("sun")}</span><span class="mode-i moon">${icon("moon")}</span></button>
          <a class="ibtn" href="/admin" title="${t("admin")}" aria-label="${t("admin")}">${icon("login")}</a>
        </div>
      </header>
      <main class="main" data-r="main"></main>
      <footer class="foot"><span data-r="foot">${t("poweredBy")}</span><i></i><span>Bento</span></footer>`;
    this.r = refs(root);
    this.r.lang.addEventListener("click", () => ctx.setLang(getLang() === "zh" ? "en" : "zh"));
    this.r.mode.addEventListener("click", () => {
      safeSet(MODE_KEY, resolvedMode() === "dark" ? "light" : "dark");
      applyMode(true);
    });
    const tick = () => {
      setText(this.r.greet, F.greeting());
      setText(this.r.date, F.dateLong());
    };
    tick();
    setInterval(tick, 60000);
    return this.r.main;
  },
  info() {
    const { info } = this.ctx.store.state;
    const s = this.ctx.settings;
    setText(this.r.site, info?.sitename || "Komari");
    setText(this.r.desc, info?.description || "");
    toggle(this.r.desc, "empty", !info?.description);
    this.ctx.title();
    const cm = String(s.colorMode || "auto").toLowerCase();
    adminMode = ["light", "dark"].includes(cm) ? cm : "auto";
    safeSet(DEF_KEY, adminMode);
    applyMode();
    this.r.hello.hidden = !isOn(s.greeting ?? true);
  },
  update(type) {
    const st = this.ctx.store.state;
    if (type === "status" || type === "ready" || type === "conn") {
      setAttr(this.r.live, "data-state", st.conn);
      setText(this.r.liveText, st.conn === "live" ? t("live") : st.conn === "stale" ? t("reconnecting") : t("connecting"));
    }
    if (type === "version" && st.version?.version) setText(this.r.foot, `${t("poweredBy")} ${st.version.version}`);
    if ((type === "private" || type === "error") && !st.ready) {
      renderBlocked(this.r.main, st);
      document.documentElement.dataset.ready = "1";
    }
  },
};

function blockedCard({ ic, tone, title, text, action }) {
  return `<section class="tile blocked"><span class="blocked-i k-${tone}">${icon(ic)}</span><h1>${title}</h1><p>${text}</p>${action}</section>`;
}

function renderBlocked(main, st) {
  const priv = st.private;
  main.innerHTML = blockedCard({
    ic: priv ? "login" : "wifi",
    tone: priv ? "cpu" : "bad",
    title: priv ? t("privateSite") : t("stale"),
    text: priv ? t("privateHint") : esc(st.error?.message || ""),
    action: priv
      ? `<a class="btn" href="/admin">${icon("login")}${t("login")}</a>`
      : `<button class="btn" type="button" onclick="location.reload()">${icon("activity")}${t("retry")}</button>`,
  });
}

/* ----------------------------------------------------------------- home */
function HomeView(outlet, ctx) {
  const { store } = ctx;
  const prefs = { group: pref("bento-group", "all"), sort: pref("bento-sort", "default"), view: pref("bento-view", "") };
  const S = { group: prefs.group.get(), sort: prefs.sort.get(), view: prefs.view.get(), q: "", region: "" };
  const cards = new Map();
  let r = null;
  let chart = null;
  let built = false;
  let groupsKey = "";
  let regionsKey = "";

  outlet.innerHTML = `<div class="skel-grid">${["a", "b", "c", "d", "d", "d", "d", "d"].map((k) => `<div class="skel s-${k}"></div>`).join("")}</div>`;

  const small = (k, ic, label, body, i) => `<article class="tile sm t-${k}" style="--i:${i}">
      <header class="tile-h">${badge(k, ic)}<span class="tile-t">${label}</span></header>
      ${body}
    </article>`;
  const bigNum = (k, unit = "") => `<p class="num"><b data-r="${k}V">–</b><em data-r="${k}U">${unit}</em></p>`;

  function build() {
    S.view = S.view || (ctx.settings.defaultView === "list" ? "list" : "grid");
    outlet.innerHTML = `
      <section class="bento">
        <article class="tile t-health" style="--i:0">
          <header class="tile-h">${badge("ok", "heart")}<span class="tile-t">${t("health")}</span></header>
          <div class="health-ring">
            ${ring(0, { size: 148, stroke: 15 })}
            <div class="ring-c"><b><span data-r="onN">0</span><small>/<span data-r="totN">0</span></small></b><em>${t("online")}</em></div>
          </div>
          <div class="health-s" data-r="healthS"></div>
          <div class="mini-stats health-f"><span><em>${t("servers")}</em><b data-r="hfS">–</b></span><span><em>${t("regions")}</em><b data-r="hfR">–</b></span><span><em>${t("cores")}</em><b data-r="hfC">–</b></span></div>
        </article>
        <article class="tile t-traffic" style="--i:1">
          <header class="tile-h">${badge("up", "activity")}<span class="tile-t">${t("liveTraffic")}</span><span class="pill-chip">${t("lastHour")}</span></header>
          <div class="tr-nums">
            <div class="tr-n up"><span class="tr-l"><i>${icon("up")}</i>${t("upload")}</span><p class="num"><b data-r="upV">0</b><em data-r="upU">B/s</em></p></div>
            <div class="tr-n down"><span class="tr-l"><i>${icon("down")}</i>${t("download")}</span><p class="num"><b data-r="downV">0</b><em data-r="downU">B/s</em></p></div>
            <div class="tr-peak"><span>${t("peak")}</span><b><i class="u">↑</i><span data-r="pkUp">–</span></b><b><i class="d">↓</i><span data-r="pkDown">–</span></b></div>
          </div>
          <div class="tr-chart" data-r="chart"></div>
        </article>
        <article class="tile t-region" style="--i:2">
          <header class="tile-h">${badge("sky", "globe")}<span class="tile-t">${t("regions")}</span><span class="tile-n" data-r="rgN"></span></header>
          <div class="regions" data-r="regions"></div>
          <div class="rg-foot"><span data-r="rgHint">${t("filterRegion")}</span><button class="rg-clear" type="button" data-r="rgClear" hidden>${t("clearFilter")}</button></div>
        </article>
        ${small(
          "cpu",
          "cpu",
          t("avgCpu"),
          `${bigNum("cpu", "%")}<div class="mini-ring k-cpu">${ring(0, { size: 52, stroke: 7 })}</div><small data-r="cpuS"></small>`,
          3,
        )}
        ${small("mem", "memory", t("memory"), `${bigNum("mem", "%")}<div class="pill k-mem"><i data-r="memBar"></i></div><small data-r="memS"></small>`, 4)}
        ${small("disk", "disk", t("disk"), `${bigNum("disk", "%")}<div class="pill k-disk"><i data-r="diskBar"></i></div><small data-r="diskS"></small>`, 5)}
        ${small(
          "down",
          "swap",
          t("totalTraffic"),
          `${bigNum("tot")}<div class="split"><i class="su" data-r="totUpBar"></i><i class="sd" data-r="totDownBar"></i></div><small class="duo"><span><i class="u">↑</i><span data-r="totUp"></span></span><span><i class="d">↓</i><span data-r="totDown"></span></span></small>`,
          6,
        )}
        ${small(
          "lilac",
          "wifi",
          t("connections"),
          `${bigNum("conn")}<div class="mini-stats"><span><em>TCP</em><b data-r="tcp">–</b></span><span><em>UDP</em><b data-r="udp">–</b></span><span><em>${t("processes")}</em><b data-r="proc">–</b></span></div>`,
          7,
        )}
      </section>
      <section class="controls">
        <div class="groups" data-r="tabs" role="tablist"></div>
        <div class="ctl-r">
          <label class="search">${icon("search")}<input data-r="q" type="search" placeholder="${t("search")}" autocomplete="off" spellcheck="false" aria-label="${t("search")}"></label>
          <label class="sel">${icon("layers")}<select data-r="sort" aria-label="${t("sortBy")}">
            ${["default", "name", "cpu", "mem", "traffic", "region"].map((k) => `<option value="${k}">${t("sort" + k[0].toUpperCase() + k.slice(1))}</option>`).join("")}
          </select>${icon("chevron", "caret")}</label>
          <div class="vt" data-r="view" role="group">
            <button type="button" data-v="grid" title="${t("viewGrid")}" aria-label="${t("viewGrid")}">${icon("grid")}</button>
            <button type="button" data-v="list" title="${t("viewList")}" aria-label="${t("viewList")}">${icon("list")}</button>
          </div>
        </div>
      </section>
      <div class="nodes-wrap" data-r="wrap">
        <div class="list-head"><span>${t("servers")}</span><span>CPU</span><span>${t("memory")}</span><span>${t("disk")}</span><span>${t("network")}</span><span>${t("uptime")}</span><span>${t("traffic")}</span></div>
        <section class="nodes" data-r="nodes"></section>
      </div>
      <div class="empty tile" data-r="empty" hidden><span class="blocked-i k-cpu">${icon("search")}</span><p data-r="emptyT">${t("noMatch")}</p></div>`;
    r = refs(outlet);
    r.sort.value = SORTS[S.sort] ? S.sort : "default";
    r.q.addEventListener(
      "input",
      debounce(() => {
        S.q = r.q.value;
        apply();
      }, 80),
    );
    r.sort.addEventListener("change", () => {
      S.sort = r.sort.value;
      prefs.sort.set(S.sort);
      apply();
    });
    r.view.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-v]");
      if (!b) return;
      S.view = b.dataset.v;
      prefs.view.set(S.view);
      syncView();
    });
    r.tabs.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-g]");
      if (!b) return;
      S.group = b.dataset.g;
      prefs.group.set(S.group);
      renderTabs(true);
      apply();
    });
    r.regions.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-cc]");
      if (!b) return;
      S.region = S.region === b.dataset.cc ? "" : b.dataset.cc;
      regionsKey = "";
      updateHero();
      apply();
    });
    r.rgClear.addEventListener("click", () => {
      S.region = "";
      regionsKey = "";
      updateHero();
      apply();
    });
    document.addEventListener("keydown", onKey);
    chart = new TimeChart(r.chart, {
      height: "auto",
      pad: [10, 2, 22, 2],
      bytes: true,
      xTicks: 4,
      yTicks: 3,
      fillOpacity: 0.3,
      fmt: (v) => F.rate(v),
      axisFmt: () => "",
      series: [
        { key: "down", label: t("download"), color: "var(--down)", width: 2.2 },
        { key: "up", label: t("upload"), color: "var(--up)", width: 2.2 },
      ],
    });
    syncView();
    built = true;
  }

  function onKey(e) {
    if (e.key === "/" && document.activeElement !== r?.q && !/input|textarea|select/i.test(document.activeElement?.tagName)) {
      e.preventDefault();
      r.q.focus();
    }
    if (e.key === "Escape" && document.activeElement === r?.q) {
      r.q.value = "";
      S.q = "";
      apply();
      r.q.blur();
    }
  }

  function syncView() {
    for (const b of r.view.querySelectorAll("button")) setAttr(b, "aria-pressed", String(b.dataset.v === S.view));
    r.wrap.dataset.view = S.view;
  }

  function renderTabs(force) {
    const f = store.fleet;
    const groups = f.groups;
    if (!groups.length) {
      r.tabs.hidden = true;
      S.group = "all";
      return;
    }
    r.tabs.hidden = false;
    const key = groups.join("|");
    if (key !== groupsKey || force) {
      groupsKey = key;
      if (S.group !== "all" && !groups.includes(S.group)) S.group = "all";
      r.tabs.innerHTML = ["all", ...groups]
        .map(
          (g) =>
            `<button type="button" role="tab" data-g="${esc(g)}" aria-selected="${g === S.group}"><span>${esc(g === "all" ? t("all") : g)}</span><em data-count="${esc(g)}"></em></button>`,
        )
        .join("");
    }
    for (const em of r.tabs.querySelectorAll("[data-count]")) {
      const g = em.dataset.count;
      setText(em, String(g === "all" ? f.total : store.views.filter((v) => v.group === g).length));
    }
  }

  const bar = (k, label) => `<div class="bar bcell k-${k}" data-r="${k}Bar">
      <div class="bar-top"><span class="bar-l"><i></i>${label}</span><b class="bar-v" data-r="${k}V">–</b></div>
      <div class="pill" role="progressbar" aria-label="${label}" aria-valuemin="0" aria-valuemax="100" data-r="${k}P"><i data-r="${k}F"></i></div>
      <span class="bar-s" data-r="${k}S"></span>
    </div>`;

  function createCard(v) {
    const a = document.createElement("a");
    a.className = "card";
    a.href = `/instance/${encodeURIComponent(v.uuid)}`;
    a.dataset.nav = "";
    a.innerHTML = `
      <header class="c-h">
        <span class="ava">${flagImg(v.cc)}<i class="ava-dot"></i></span>
        <div class="c-t"><b data-r="name"></b><span class="c-sub"><span class="os"><img data-r="osLogo" alt="" width="14" height="14"><span data-r="os"></span></span><span class="c-spec" data-r="spec"></span></span></div>
        <span class="c-go">${icon("right")}</span>
      </header>
      <div class="c-bars">${bar("cpu", "CPU")}${bar("mem", t("memShort"))}${bar("disk", t("disk"))}</div>
      <div class="c-net">
        <div class="c-rates">
          <span class="rt up"><i>${icon("up")}</i><b data-r="up"></b></span>
          <span class="rt down"><i>${icon("down")}</i><b data-r="down"></b></span>
        </div>
        <div class="c-spark" data-r="spark"></div>
        <div class="c-off">${icon("power")}<span data-r="seen"></span></div>
      </div>
      <div class="c-chips">
        <span class="chip ch-up" title="${t("uptime")}">${icon("clock")}<b data-r="uptime"></b></span>
        <span class="chip ch-tr" title="${t("totalTraffic")}">${icon("swap")}<b data-r="traffic"></b></span>
        <span class="chip ch-ld" title="${t("load")}">${icon("gauge")}<b data-r="load"></b></span>
        <span class="chip ch-gpu" data-r="gpuChip" title="GPU" hidden>${icon("zap")}<b data-r="gpuText"></b></span>
      </div>
      <div class="c-extra" data-r="extra"></div>`;
    const card = { el: a, r: refs(a), sparkKey: "" };
    cards.set(v.uuid, card);
    return card;
  }

  function updateCard(card, v) {
    const c = card.r;
    const on = v.online;
    toggle(card.el, "off", !on);
    setText(c.name, v.name);
    setAttr(c.osLogo, "src", v.os.logo);
    setText(c.os, osLabel(v));
    setText(c.spec, [v.cores ? `${v.cores}C` : "", v.memTotal ? F.bytes(v.memTotal, 0).replace(" ", "") : ""].filter(Boolean).join(" · "));
    for (const [k, p, sub] of [
      ["cpu", v.cpu, v.cores ? coresTxt(v.cores) : ""],
      ["mem", v.memPct, pairCompact(v.mem, v.memTotal)],
      ["disk", v.diskPct, pairCompact(v.disk, v.diskTotal)],
    ]) {
      setText(c[k + "V"], on ? `${pctTxt(p)}%` : "–");
      setText(c[k + "S"], on ? sub : "");
      setStyle(c[k + "F"], "width", `${on ? Math.max(0, Math.min(100, p)) : 0}%`);
      setAttr(c[k + "P"], "aria-valuenow", on ? p.toFixed(0) : 0);
      setAttr(c[k + "Bar"], "data-l", on ? crit(p) : "off");
    }
    setText(c.up, on ? F.rate(v.up) : "–");
    setText(c.down, on ? F.rate(v.down) : "–");
    setText(c.seen, t("lastReport", { t: F.ago(v.time) }));
    setText(c.uptime, on ? F.uptime(v.uptime, 2) : "–");
    setText(c.traffic, `↑${F.bytesShort(v.totalUp)} ↓${F.bytesShort(v.totalDown)}`);
    setText(c.load, on ? v.load1.toFixed(2) : "–");
    const hasGpu = on && (v.gpus.length > 0 || v.gpu != null);
    c.gpuChip.hidden = !hasGpu;
    if (hasGpu) {
      const topTemp = v.gpus.reduce((m, g) => (g.temp != null && g.temp > m ? g.temp : m), 0);
      setText(c.gpuText, `GPU ${v.gpu != null ? pctTxt(v.gpu) + "%" : ""}${topTemp > 0 ? ` · ${topTemp.toFixed(1)}°C` : ""}`.trim());
    }

    if (on) {
      const tr = store.trend(v.uuid);
      const live = store.live(v.uuid);
      const down = tr ? tr.down : live.map((x) => x.down);
      const up = tr ? tr.up : live.map((x) => x.up);
      const key = `${down.length}:${down[down.length - 1]}:${up[up.length - 1]}`;
      if (key !== card.sparkKey) {
        card.sparkKey = key;
        let hi = 0;
        for (const x of down) if (x > hi) hi = x;
        for (const x of up) if (x > hi) hi = x;
        hi = hi * 1.18 || 1;
        setHTML(c.spark, spark(down, { cls: "s-down", max: hi, w: 160, h: 40, pad: 3 }) + spark(up, { cls: "s-up", max: hi, w: 160, h: 40, pad: 3, area: false }));
      }
    }

    const extra = [];
    if (isOn(ctx.settings.showPrice ?? true)) {
      if (v.billing) extra.push(`<span class="tag t-price">${icon("tag")}${esc(v.billing)}</span>`);
      if (v.expiry) extra.push(`<span class="tag t-exp" data-l="${v.expiry.level}">${icon("calendar")}${esc(v.expiry.label)}</span>`);
    }
    for (const tg of v.tags) extra.push(`<span class="tag" data-c="${tg.color || ""}">${esc(tg.text)}</span>`);
    if (v.traffic)
      extra.push(
        `<span class="quota" title="${t("trafficLimit")}"><span class="q-t"><span>${t("trafficLimit")}</span><b>${F.bytesShort(v.traffic.used)} / ${F.bytesShort(v.traffic.limit)}</b></span><span class="q-b" data-l="${crit(v.traffic.pct)}"><i style="width:${v.traffic.pct.toFixed(1)}%"></i></span></span>`,
      );
    setHTML(c.extra, extra.join(""));
    toggle(c.extra, "empty", !extra.length);
  }

  function apply() {
    if (!r) return;
    const list = store.views
      .filter((v) => (S.group === "all" || v.group === S.group) && (!S.region || v.cc === S.region) && matches(v, S.q))
      .sort(SORTS[S.sort] || SORTS.default);
    const shown = new Set(list.map((v) => v.uuid));
    const order = list.map((v) => cards.get(v.uuid)?.el).filter(Boolean);
    for (const [id, c] of cards) {
      c.el.hidden = !shown.has(id);
      if (!shown.has(id)) order.push(c.el);
    }
    reorder(r.nodes, order);
    r.empty.hidden = list.length > 0;
    setText(r.emptyT, store.views.length ? t("noMatch") : t("noNodes"));
    r.wrap.hidden = list.length === 0;
  }

  function syncCards() {
    for (const v of store.views) if (!cards.has(v.uuid)) r.nodes.append(createCard(v).el);
    for (const [id, c] of cards)
      if (!store.view(id)) {
        c.el.remove();
        cards.delete(id);
      }
  }

  function updateHero() {
    const f = store.fleet;
    // health
    setText(r.onN, String(f.online));
    setText(r.totN, String(f.total));
    setRing(r.onN.closest(".t-health").querySelector(".kr"), f.total ? (f.online / f.total) * 100 : 0);
    const off = store.views.filter((v) => !v.online);
    const nRegions = f.regions.size;
    setHTML(
      r.healthS,
      off.length
        ? `<span class="hs bad"><i></i>${t("nOffline", { n: off.length })}</span><span class="hs-names">${off
            .slice(0, 3)
            .map((v) => `<a class="hs-name" href="/instance/${encodeURIComponent(v.uuid)}" data-nav>${flagImg(v.cc)}${esc(v.name)}</a>`)
            .join("")}${off.length > 3 ? `<span class="hs-name more">${t("more", { n: off.length - 3 })}</span>` : ""}</span>`
        : `<span class="hs ok">${icon("check")}${t("healthy")}</span>`,
    );
    setText(r.hfS, String(f.total));
    setText(r.hfR, String(nRegions));
    setText(r.hfC, String(f.cores));

    // traffic
    const upP = F.rateParts(f.up);
    const downP = F.rateParts(f.down);
    setText(r.upV, upP.value);
    setText(r.upU, upP.unit);
    setText(r.downV, downP.value);
    setText(r.downU, downP.unit);
    const fs = store.fleetSeries();
    const T = fs.t;
    const U = fs.up;
    const D = fs.down;
    chart.setData(T, { up: U, down: D });
    let pu = 0;
    let pd = 0;
    for (const x of U) if (x > pu) pu = x;
    for (const x of D) if (x > pd) pd = x;
    setText(r.pkUp, F.rate(pu));
    setText(r.pkDown, F.rate(pd));

    // regions
    const by = new Map();
    for (const v of store.views) {
      let g = by.get(v.cc);
      if (!g) by.set(v.cc, (g = { cc: v.cc, name: v.country, n: 0, on: 0 }));
      g.n++;
      if (v.online) g.on++;
    }
    const regions = [...by.values()].sort((a, b) => b.n - a.n || a.cc.localeCompare(b.cc));
    if (S.region && !by.has(S.region)) S.region = "";
    setText(r.rgN, t("nRegions", { n: regions.length }));
    const LIMIT = 10;
    const zh = getLang() === "zh";
    const rKey = `${S.region}|${regions.map((g) => `${g.cc}:${g.on}/${g.n}`).join(",")}`;
    if (rKey !== regionsKey) {
      regionsKey = rKey;
      setHTML(
        r.regions,
        regions
          .slice(0, regions.length > LIMIT ? LIMIT - 1 : LIMIT)
          .map(
            (g) =>
              `<button type="button" class="rg${g.on < g.n ? " warn" : ""}${S.region === g.cc ? " on" : ""}" data-cc="${esc(g.cc)}" aria-pressed="${S.region === g.cc}" title="${esc(g.name)} · ${g.on}/${g.n} ${t("online")}">${flagImg(g.cc, "rg-f")}<span class="rg-t">${esc(zh ? g.name : g.cc)}</span><b>${g.n}</b></button>`,
          )
          .join("") + (regions.length > LIMIT ? `<span class="rg more">${t("more", { n: regions.length - LIMIT + 1 })}</span>` : ""),
      );
      const sel = S.region ? by.get(S.region) : null;
      setText(r.rgHint, sel ? t("regionFiltered", { r: zh ? sel.name : sel.cc }) : t("filterRegion"));
      r.rgClear.hidden = !sel;
    }

    // small tiles
    setText(r.cpuV, f.avgCpu.toFixed(1));
    setText(r.cpuS, t("coresAll", { n: f.cores }));
    setRing(r.cpuV.closest(".tile").querySelector(".kr"), f.avgCpu);
    setText(r.memV, f.memPct.toFixed(1));
    setStyle(r.memBar, "width", `${Math.min(100, f.memPct)}%`);
    setText(r.memS, pair(f.memUsed, f.memTotal));
    setText(r.diskV, f.diskPct.toFixed(1));
    setStyle(r.diskBar, "width", `${Math.min(100, f.diskPct)}%`);
    setText(r.diskS, pair(f.diskUsed, f.diskTotal));
    const tot = f.totalUp + f.totalDown;
    const tp = F.bytesParts(tot);
    setText(r.totV, tp.value);
    setText(r.totU, tp.unit);
    const upShare = tot ? (f.totalUp / tot) * 100 : 50;
    setStyle(r.totUpBar, "width", `${upShare}%`);
    setStyle(r.totDownBar, "width", `${100 - upShare}%`);
    setText(r.totUp, F.bytes(f.totalUp));
    setText(r.totDown, F.bytes(f.totalDown));
    let tcp = 0;
    let udp = 0;
    for (const v of store.views) if (v.online) (tcp += v.tcp), (udp += v.udp);
    setText(r.connV, F.num(f.conns));
    setText(r.tcp, F.num(tcp));
    setText(r.udp, F.num(udp));
    setText(r.proc, F.num(f.procs));
  }

  function update(type) {
    if (!store.state.ready) return;
    if (!built) build();
    if (type === "ready" || type === "nodes" || cards.size !== store.views.length) {
      syncCards();
      renderTabs();
    }
    for (const v of store.views) {
      const c = cards.get(v.uuid);
      if (c) updateCard(c, v);
    }
    updateHero();
    apply();
    document.documentElement.dataset.ready = "1";
  }

  return {
    update,
    destroy() {
      document.removeEventListener("keydown", onKey);
      chart?.destroy();
    },
  };
}

/* ------------------------------------------------------------- instance */
function InstanceView(outlet, ctx, uuid) {
  const { store } = ctx;
  let built = false;
  let r = null;
  let series = null;
  const charts = {};
  let pingChart = null;
  let pillsKey = "";
  let sparkKey = "";
  let missing = false;
  outlet.innerHTML = `<div class="skel-grid detail-skel">${["p", "a", "b", "d", "d", "d", "c"].map((k) => `<div class="skel s-${k}"></div>`).join("")}</div>`;

  const gauge = (k, ic, label, i) => `<article class="tile d-g k-${k}" style="--i:${i}" data-r="${k}G">
      <header class="tile-h">${badge(k, ic)}<span class="tile-t">${label}</span><span class="pill-chip" data-r="${k}Chip"></span></header>
      <div class="d-ring">
        ${ring(0, { size: 136, stroke: 13 })}
        <div class="ring-c"><b><span data-r="${k}V">–</span><small>%</small></b></div>
      </div>
      <p class="d-g-s" data-r="${k}S"></p>
    </article>`;

  const chartCard = (k, title, ic, tone) => `<article class="tile c-card" data-k="${k}">
      <header class="tile-h">${badge(tone, ic)}<span class="tile-t">${title}</span><span class="legend" data-r="${k}Legend"></span><b class="now" data-r="${k}Now"></b></header>
      <div class="chart" data-r="${k}Chart"></div>
    </article>`;

  function build(v) {
    const ranges = availableRanges(store.state.info);
    outlet.innerHTML = `
      <div class="detail">
        <nav class="d-nav" aria-label="${t("switchNode")}">
          <a class="d-back" href="/" data-nav title="${t("back")}" aria-label="${t("back")}">${icon("left")}</a>
          <div class="d-pills" data-r="pills"></div>
        </nav>
        <section class="d-bento">
          <article class="tile d-title" style="--i:0">
            <div class="d-id">
              <span class="ava xl" data-r="ava">${flagImg(v.cc)}<i class="ava-dot"></i></span>
              <div class="d-id-t">
                <span class="status" data-r="status"><i></i><span data-r="statusT"></span></span>
                <h1 data-r="name"></h1>
                <div class="d-chips" data-r="chips"></div>
              </div>
            </div>
            <div class="d-up">
              <small data-r="upL">${t("uptime")}</small>
              <b data-r="uptime"></b>
              <span data-r="seen"></span>
            </div>
          </article>
          <article class="tile d-spec" style="--i:1">
            <header class="tile-h">${badge("sky", "server")}<span class="tile-t">${t("specs")}</span></header>
            <div class="d-cpu" data-r="cpuName"></div>
            <dl class="spec" data-r="spec"></dl>
          </article>
          ${gauge("cpu", "cpu", "CPU", 2)}${gauge("mem", "memory", t("memory"), 3)}${gauge("disk", "disk", t("disk"), 4)}
          <article class="tile d-net" style="--i:5">
            <header class="tile-h">${badge("up", "activity")}<span class="tile-t">${t("network")}</span><span class="pill-chip">${t("lastHour")}</span></header>
            <div class="dn-body">
              <div class="dn-rate up"><span class="tr-l"><i>${icon("up")}</i>${t("upload")}</span><p class="num"><b data-r="upV"></b><em data-r="upU"></em></p><small data-r="upT"></small></div>
              <div class="dn-rate down"><span class="tr-l"><i>${icon("down")}</i>${t("download")}</span><p class="num"><b data-r="downV"></b><em data-r="downU"></em></p><small data-r="downT"></small></div>
              <div class="dn-spark" data-r="spark"></div>
              <div class="dn-stats">
                <div><em>${t("tcpUdp")}</em><b data-r="conn"></b></div>
                <div><em>${t("statsLoad")}</em><b data-r="load"></b></div>
                <div><em>${t("processes")}</em><b data-r="proc"></b></div>
              </div>
            </div>
          </article>
        </section>
        <section class="tile d-gpu" data-r="gpuPanel" hidden>
          <header class="tile-h">${badge("lilac", "zap")}<span class="tile-t">${t("gpu")}</span><span class="pill-chip" data-r="gpuSummary"></span></header>
          <div class="gpu-grid" data-r="gpuGrid"></div>
        </section>
        <section class="d-hist">
          <header class="sec-h">
            <h2>${t("history")}</h2>
            <div class="rng" data-r="ranges" role="group">${ranges.map((x) => `<button type="button" data-k="${x.key}">${t(x.label)}</button>`).join("")}</div>
          </header>
          <div class="charts" data-r="charts">
            ${chartCard("cpu", "CPU", "cpu", "cpu")}${chartCard("mem", t("memory"), "memory", "mem")}${chartCard("net", t("network"), "activity", "up")}
            ${chartCard("disk", t("disk"), "disk", "disk")}${chartCard("conn", t("connections"), "wifi", "lilac")}${chartCard("load", t("load"), "gauge", "sky")}
          </div>
        </section>
        <section class="tile d-ping">
          <header class="sec-h in">
            <h2>${badge("down", "zap")}${t("pingTasks")}</h2>
            <span class="pill-chip" data-r="pingRange"></span>
          </header>
          <div class="ping-stats" data-r="pingStats"></div>
          <div class="chart ping-chart" data-r="pingChart"></div>
        </section>
      </div>`;
    r = refs(outlet);

    const mk = (k, opt) => (charts[k] = new TimeChart(r[k + "Chart"], { height: 184, pad: [12, 6, 24, 48], fillOpacity: 0.3, emptyText: t("noData"), ...opt }));
    mk("cpu", { yMax: 100, fmt: (x) => F.pct(x), axisFmt: (x) => `${x}%`, series: [{ key: "cpu", label: "CPU", color: "var(--cpu)", width: 2 }] });
    mk("mem", {
      bytes: true,
      fmt: (x) => F.bytes(x),
      axisFmt: (x) => F.bytesShort(x),
      series: [
        { key: "mem", label: t("memory"), color: "var(--mem)", width: 2 },
        ...(v.swapTotal ? [{ key: "swap", label: t("swap"), color: "var(--disk)", area: false, dash: "4 4", width: 1.8 }] : []),
      ],
    });
    mk("net", {
      bytes: true,
      fmt: (x) => F.rate(x),
      axisFmt: (x) => F.bytesShort(x),
      series: [
        { key: "down", label: t("download"), color: "var(--down)", width: 2 },
        { key: "up", label: t("upload"), color: "var(--up)", width: 2 },
      ],
    });
    mk("disk", { bytes: true, fmt: (x) => F.bytes(x), axisFmt: (x) => F.bytesShort(x), series: [{ key: "disk", label: t("disk"), color: "var(--disk)", width: 2 }] });
    mk("conn", {
      fmt: (x) => F.num(x),
      axisFmt: intAxis((x) => F.num(x)),
      series: [
        { key: "tcp", label: "TCP", color: "var(--lilac)", width: 2 },
        { key: "udp", label: "UDP", color: "var(--mem)", area: false, width: 1.8 },
      ],
    });
    mk("load", { fmt: (x) => x.toFixed(2), axisFmt: (x) => (x >= 10 ? x.toFixed(0) : x >= 1 ? x.toFixed(1) : x.toFixed(2)), series: [{ key: "load", label: t("load"), color: "var(--sky)", width: 2 }] });
    for (const [k, c] of Object.entries(charts))
      setHTML(r[k + "Legend"], c.o.series.length > 1 ? c.o.series.map((s) => `<span><i style="background:${s.color}"></i>${esc(s.label)}</span>`).join("") : "");
    pingChart = new TimeChart(r.pingChart, { height: 240, pad: [12, 6, 24, 48], area: false, emptyText: t("noData"), fmt: (x) => F.ms(x), axisFmt: intAxis((x) => `${x}ms`), series: [] });

    r.ranges.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-k]");
      if (b) series.setRange(b.dataset.k);
    });
    series = createSeries(ctx, uuid, onSeries);
    built = true;
  }

  function onSeries(type) {
    const S = series.state;
    for (const b of r.ranges.querySelectorAll("button")) setAttr(b, "aria-pressed", String(b.dataset.k === S.range));
    toggle(r.charts, "loading", S.loading);
    if (type === "data" || type === "range") {
      const d = { cpu: S.cpu, mem: S.mem, swap: S.swap, down: S.down, up: S.up, disk: S.disk, tcp: S.tcp, udp: S.udp, load: S.load };
      for (const c of Object.values(charts)) c.setData(S.t, d);
    }
    if (type === "ping" && S.ping) {
      const P = S.ping;
      const ranges = availableRanges(store.state.info);
      setText(r.pingRange, S.range === "live" ? t("range1h") : t(ranges.find((x) => x.key === S.range)?.label || "range1h"));
      const tasks = P.tasks.map((x, i) => ({ ...x, color: PALETTE[i % PALETTE.length] }));
      pingChart.setSeries(tasks.map((x) => ({ key: x.key, label: x.name, color: x.color, width: 1.8 })));
      pingChart.setData(P.t, Object.fromEntries(tasks.map((x) => [x.key, x.values])));
      const ms = (x) => (x == null ? "–" : Math.round(x));
      setHTML(
        r.pingStats,
        tasks.length
          ? tasks
              .map((x) => {
                const loss = x.loss ?? 0;
                return `<div class="ps" style="--pc:${x.color}">
                  <span class="ps-n"><i></i><span>${esc(x.name)}</span></span>
                  <p class="num"><b>${ms(x.avg)}</b>${x.avg == null ? "" : "<em>ms</em>"}</p>
                  <div class="ps-m"><span><em>P50</em><b>${ms(x.p50)}</b></span><span><em>P99</em><b>${ms(x.p99)}</b></span><span class="ps-l" data-l="${loss > 2 ? "crit" : loss > 0.5 ? "warn" : "ok"}"><em>${t("loss")}</em><b>${loss.toFixed(1)}%</b></span></div>
                </div>`;
              })
              .join("")
          : `<p class="muted">${t("noPing")}</p>`,
      );
      toggle(r.pingChart, "hide", !tasks.length);
    }
  }

  function renderPills() {
    const list = store.views.slice().sort(SORTS.default);
    const key = list.map((x) => `${x.uuid}:${x.online ? 1 : 0}:${x.name}`).join("|");
    if (key === pillsKey) return;
    const first = !pillsKey;
    pillsKey = key;
    setHTML(
      r.pills,
      list
        .map(
          (x) =>
            `<a href="/instance/${encodeURIComponent(x.uuid)}" data-nav class="np${x.uuid === uuid ? " on" : ""}${x.online ? "" : " off"}"${x.uuid === uuid ? ' aria-current="page"' : ""}>${flagImg(x.cc)}<span>${esc(x.name)}</span><i></i></a>`,
        )
        .join(""),
    );
    if (first) {
      const on = r.pills.querySelector(".np.on");
      if (on) r.pills.scrollLeft = Math.max(0, on.offsetLeft - r.pills.clientWidth / 2 + on.offsetWidth / 2);
    }
  }

  function patch(v) {
    const on = v.online;
    toggle(outlet.querySelector(".detail"), "is-off", !on);
    setText(r.name, v.name);
    setAttr(r.status, "data-on", on ? "1" : "0");
    setText(r.statusT, on ? t("online") : t("offline"));
    setHTML(
      r.chips,
      [
        `<span class="dc"><img src="${v.os.logo}" alt="" width="16" height="16">${esc(osLabel(v))}</span>`,
        `<span class="dc">${flagImg(v.cc, "dc-f")}${esc(v.country)}</span>`,
        v.arch ? `<span class="dc">${icon("cpu")}${esc(v.arch)}</span>` : "",
        `<span class="dc">${icon("box")}${esc(v.virt)}</span>`,
        v.group ? `<span class="dc">${icon("layers")}${esc(v.group)}</span>` : "",
      ].join(""),
    );
    setText(r.upL, on ? t("uptime") : t("lastSeen"));
    setText(r.uptime, on ? F.uptime(v.uptime, 3) : F.ago(v.time));
    setText(r.seen, on ? `${t("updated")} ${F.ago(v.time)}` : t("offline"));
    ctx.title(v.name);

    // specs
    setHTML(r.cpuName, `<small>${t("cpuModel")}</small><b title="${esc(v.cpuName)}">${esc(v.cpuShort || v.cpuName || "–")}</b>`);
    const rows = [
      ["server", t("os"), osLabel(v)],
      ["cpu", t("arch"), v.arch || "–"],
      ["box", t("virtualization"), v.virt || "–"],
      ["cpu", t("cores"), v.cores ? coresTxt(v.cores) : "–"],
      ["memory", t("totalMemory"), v.memTotal ? F.bytes(v.memTotal) : "–"],
      ["swap", t("swap"), v.swapTotal ? F.bytes(v.swapTotal) : "–"],
      ["disk", t("totalDisk"), v.diskTotal ? F.bytes(v.diskTotal) : "–"],
      ["terminal", t("kernel"), v.kernel || "–"],
    ];
    if (v.gpuName) rows.push(["box", t("gpu"), v.gpuName]);
    if (on && v.temp != null) rows.push(["gauge", t("temp"), `${v.temp.toFixed(1)}°C`]);
    if (isOn(ctx.settings.showPrice ?? true)) {
      if (v.billing) rows.push(["tag", t("price"), v.billing]);
      if (v.expiry) rows.push(["calendar", t("expiry"), v.expiry.label, v.expiry.level]);
    }
    let specHtml = rows
      .map(([ic, k, val, l]) => `<div class="sp"${l ? ` data-l="${l}"` : ""}><dt>${icon(ic)}${esc(k)}</dt><dd title="${esc(val)}">${esc(val)}</dd></div>`)
      .join("");
    if (v.traffic) {
      const cycleNote = v.trafficCycle?.end ? ` · ${t("cycleReset")} ${shortDate(v.trafficCycle.end)}` : "";
      specHtml += `<div class="sp sp-q"><dt>${icon("activity")}${t("trafficLimit")}</dt><dd>${F.bytesShort(v.traffic.used)} / ${F.bytesShort(v.traffic.limit)}${esc(cycleNote)}</dd><span class="q-b" data-l="${crit(v.traffic.pct)}"><i style="width:${v.traffic.pct.toFixed(1)}%"></i></span></div>`;
    }
    setHTML(r.spec, specHtml);

    // GPU bento panel (Komari 1.6.2+ multi-GPU & fractional temp)
    const showGpu = on && (v.gpus.length > 0 || v.gpu != null);
    r.gpuPanel.hidden = !showGpu;
    if (showGpu) {
      const list = v.gpus.length
        ? v.gpus
        : [{ name: v.gpuName || "GPU", usage: v.gpu ?? 0, memUsed: 0, memTotal: 0, memPct: 0, temp: null }];
      setText(r.gpuSummary, `${list.length}× · ${v.gpu != null ? F.pct(v.gpu) : ""}`);
      setHTML(
        r.gpuGrid,
        list
          .map(
            (g, i) => `<div class="gpu-card">
              <div class="gpu-top"><b>#${i} ${esc(g.name)}</b>${g.temp != null ? `<span class="pill-chip">${g.temp.toFixed(1)}°C</span>` : ""}</div>
              <div class="gpu-row"><span>${t("gpu")}</span><b>${F.pct(g.usage)}</b></div>
              <div class="pill k-lilac"><i style="width:${g.usage.toFixed(1)}%"></i></div>
              ${g.memTotal ? `<div class="gpu-row"><span>${t("vram")}</span><b>${pair(g.memUsed, g.memTotal)}</b></div><div class="pill k-sky"><i style="width:${g.memPct.toFixed(1)}%"></i></div>` : ""}
            </div>`,
          )
          .join(""),
      );
    }

    // gauges
    for (const [k, p, s, chip] of [
      ["cpu", v.cpu, `${t("load")} ${v.load1.toFixed(2)} · ${v.load5.toFixed(2)} · ${v.load15.toFixed(2)}`, v.cores ? coresTxt(v.cores) : ""],
      ["mem", v.memPct, `${pair(v.mem, v.memTotal)}${v.swapTotal ? ` · ${t("swap")} ${F.pct(v.swapPct, 0)}` : ""}`, v.memTotal ? F.bytes(v.memTotal, 0) : ""],
      ["disk", v.diskPct, pair(v.disk, v.diskTotal), v.diskTotal ? F.bytes(v.diskTotal, 0) : ""],
    ]) {
      setRing(r[k + "G"].querySelector(".kr"), on ? p : 0);
      setAttr(r[k + "G"], "data-l", on ? crit(p) : "off");
      setText(r[k + "V"], on ? pctTxt(p) : "–");
      setText(r[k + "S"], on ? s : t("offline"));
      setText(r[k + "Chip"], chip);
    }

    // network
    const upP = F.rateParts(v.up);
    const downP = F.rateParts(v.down);
    setText(r.upV, on ? upP.value : "–");
    setText(r.upU, on ? upP.unit : "");
    setText(r.downV, on ? downP.value : "–");
    setText(r.downU, on ? downP.unit : "");
    setText(r.upT, `${t("total")} ${F.bytes(v.totalUp)}`);
    setText(r.downT, `${t("total")} ${F.bytes(v.totalDown)}`);
    setText(r.conn, on ? `${F.num(v.tcp)} / ${F.num(v.udp)}` : "–");
    setText(r.load, on ? `${v.load1.toFixed(2)} / ${v.load5.toFixed(2)} / ${v.load15.toFixed(2)}` : "–");
    setText(r.proc, on ? F.num(v.proc) : "–");
    const tr = store.trend(uuid);
    const live = store.live(uuid);
    const down = tr ? tr.down : live.map((x) => x.down);
    const up = tr ? tr.up : live.map((x) => x.up);
    const sKey = `${down.length}:${down[down.length - 1]}:${up[up.length - 1]}`;
    if (sKey !== sparkKey) {
      sparkKey = sKey;
      let hi = 0;
      for (const x of down) if (x > hi) hi = x;
      for (const x of up) if (x > hi) hi = x;
      hi = hi * 1.18 || 1;
      setHTML(r.spark, spark(down, { cls: "s-down", max: hi, w: 300, h: 72, pad: 4 }) + spark(up, { cls: "s-up", max: hi, w: 300, h: 72, pad: 4, area: false }));
    }

    setText(r.cpuNow, on ? F.pct(v.cpu) : "–");
    setText(r.memNow, on ? F.bytes(v.mem) : "–");
    setText(r.netNow, on ? `↑ ${F.rate(v.up)}  ↓ ${F.rate(v.down)}` : "–");
    setText(r.diskNow, on ? F.bytes(v.disk) : "–");
    setText(r.connNow, on ? F.num(v.tcp + v.udp) : "–");
    setText(r.loadNow, on ? v.load1.toFixed(2) : "–");
    renderPills();
  }

  function update() {
    if (!store.state.ready) return;
    const v = store.view(uuid);
    if (!v) {
      if (missing) return;
      missing = true;
      if (built) {
        series?.destroy();
        for (const c of Object.values(charts)) c.destroy();
        pingChart?.destroy();
        built = false;
      }
      outlet.innerHTML = blockedCard({
        ic: "search",
        tone: "mem",
        title: t("nodeNotFound"),
        text: esc(uuid),
        action: `<a class="btn" href="/" data-nav>${icon("left")}${t("goHome")}</a>`,
      });
      document.documentElement.dataset.ready = "1";
      return;
    }
    missing = false;
    if (!built) build(v);
    patch(v);
    document.documentElement.dataset.ready = "1";
  }

  return {
    update,
    destroy() {
      series?.destroy();
      for (const c of Object.values(charts)) c.destroy();
      pingChart?.destroy();
    },
  };
}

extend({ zh: { price: "价格", expiry: "到期" }, en: { price: "Price", expiry: "Expiry" } });

startApp({
  shell,
  defaults: { colorMode: "auto", defaultView: "grid", showPrice: true, greeting: true },
  routes: [
    { name: "instance", path: /^\/instance\/([^/]+)\/?$/, view: InstanceView },
    { name: "home", path: /^\/?$/, view: HomeView, fallback: true },
  ],
});
