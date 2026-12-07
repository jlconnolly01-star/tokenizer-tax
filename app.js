import { loadAll } from "./tokenizer.js?v=3";

/* ============================================================
   The Tokenizer Tax
   Data: data/langs.json  one row per measured language
     i   ISO 639-3 code        n   display name      sc  script
     t   Article 1 of the UDHR  dir text direction
     k4 / ll / k4o  token counts under GPT-4, Llama 3, GPT-4o
     lat / lon  location       w   has its own Wikipedia (1/0)
     p   speakers, millions (CLDR, rough)   f  one of the first draft's 26
     g   Glottolog code of the living language it belongs to (or null)
   data/gray.json  [name, lon, lat, endangerment] for every living
     language with no copy of the Declaration in the collection.
     Endangerment is Glottolog's AES: 1 not endangered, 2 threatened,
     3 shifting, 4 moribund, 5 nearly extinct, 0 unknown.
   Every number in the text below is computed from these files.
   ============================================================ */

const $ = id => document.getElementById(id);
const fetchJSON = p => fetch(p).then(r => { if (!r.ok) throw new Error(p + " " + r.status); return r.json(); });
const [L, GRAY, LAND] = await Promise.all([fetchJSON("data/langs.json"), fetchJSON("data/gray.json"), fetchJSON("data/land-50m.json")]);

const EN = L.find(d => d.i === "eng");
const BY = Object.fromEntries(L.map(d => [d.i, d]));
const FEAT = L.filter(d => d.f);
const KEYS = ["k4", "ll", "k4o"];
const NAME = { k4: "GPT-4", ll: "Llama 3", k4o: "GPT-4o" };
const REDUCED = matchMedia("(prefers-reduced-motion: reduce)").matches;

let tk = "k4o";
let TK = {};
const listeners = [];
const onTk = f => listeners.push(f);

const ratio = (d, k = tk) => d[k] / EN[k];
const fx = (r, dp = 1) => r.toFixed(dp) + "×";
const nf = n => n.toLocaleString("en-US");
const spk = p => p == null ? "\u2013" : p < 0.1 ? "<0.1" : nf(p >= 10 ? Math.round(p) : p);
const median = a => { const s = [...a].sort((x, y) => x - y), m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const WORDS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten"];
const listJoin = a => a.length < 3 ? a.join(" and ") : a.slice(0, -1).join(", ") + " and " + a.at(-1);

const ramp = d3.scaleLinear().domain([0, 1, 2, 3])
  .range(["#7fd6c8", "#f0d36e", "#f5974a", "#e9506b"]).interpolate(d3.interpolateHcl).clamp(true);
const color = r => ramp(Math.log2(Math.max(1, r)));

/* ---------------- header counts ---------------- */
const LIVING_COVERED = new Set(L.filter(d => d.g).map(d => d.g)).size;
const N_LIVING = LIVING_COVERED + GRAY.length;
$("n-living").textContent = nf(N_LIVING);
$("n-meas").textContent = nf(L.length);
$("n-gray").textContent = nf(GRAY.length);

/* ---------------- chips ---------------- */
function textNodes(t){
  const f = document.createDocumentFragment();
  for (const part of t.split(/(\s+)/)){
    if (!part) continue;
    if (/^\s+$/.test(part)){
      const s = document.createElement("span");
      s.className = "ws";
      s.textContent = part.replace(/ /g, "·").replace(/\n/g, "↵").replace(/\t/g, "→");
      f.append(s);
    } else f.append(part);
  }
  return f;
}
function renderChips(el, groups){
  const f = document.createDocumentFragment();
  groups.forEach(([s, n], i) => {
    const c = document.createElement("span");
    c.className = "chip" + (i % 2 ? " alt" : "") + (n > 1 ? " cut" : "");
    c.append(textNodes(s));
    if (n > 1){
      c.style.setProperty("--n", n);
      c.title = `One letter, built from ${n} tokens`;
      const b = document.createElement("sup");
      b.textContent = n;
      c.append(b);
    }
    f.append(c);
  });
  el.replaceChildren(f);
}
function chipsOrWait(el, text, k = tk){
  if (TK[k]) renderChips(el, TK[k].groups(text).groups);
  else el.innerHTML = '<span class="note">Loading the tokenizers&hellip;</span>';
}

/* ---------------- tokenizer bar ---------------- */
const segBtns = [...document.querySelectorAll(".seg button[data-tk]")];
for (const b of segBtns){
  b.addEventListener("click", () => {
    if (b.disabled || b.dataset.tk === tk) return;
    tk = b.dataset.tk;
    segBtns.forEach(x => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
    listeners.forEach(f => f());
  });
}
function setStatus(kind, msg){ $("status").className = "status " + kind; $("status-text").textContent = msg; }

/* ============================================================
   MAP
   ============================================================ */
const map = (() => {
  const canvas = $("map-canvas"), box = $("mapbox"), tip = $("tip");
  const ctx = canvas.getContext("2d");
  const land = topojson.feature(LAND, LAND.objects.land);
  const sphere = { type: "Sphere" };
  let W = 0, H = 0, dpr = 1, T = d3.zoomIdentity, proj, path;
  let gpts = [], mpts = [], gDel, mDel;
  let selected = BY.amh, hover = null;
  let intro = REDUCED ? 1 : 0, colorT = 1;

  // measured dots: draw the expensive ones last so they sit on top
  const M = [...L].sort((a, b) => ratio(a, "k4o") - ratio(b, "k4o"));
  for (const d of M){ d._c0 = d._c1 = color(ratio(d)); }

  function layout(){
    if (!box.clientWidth) return;   // the map tab is hidden; this runs again when it opens
    W = box.clientWidth;
    H = Math.round(W * (W < 600 ? 0.56 : 0.5));
    dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr;
    canvas.style.height = H + "px";
    proj = d3.geoEqualEarth().fitExtent([[2, 2], [W - 2, H - 2]], sphere);
    path = d3.geoPath(proj, ctx);
    gpts = GRAY.map(g => { const p = proj([g[1], g[2]]); return { x: p[0], y: p[1], g }; });
    mpts = M.map(d => { const p = proj([d.lon, d.lat]); return { x: p[0], y: p[1], d }; });
    gDel = d3.Delaunay.from(gpts, p => p.x, p => p.y);
    mDel = d3.Delaunay.from(mpts, p => p.x, p => p.y);
    zoom.extent([[0, 0], [W, H]]).translateExtent([[0, 0], [W, H]]);
    draw();
  }

  function draw(){
    const k = T.k;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, W, H);
    ctx.save();
    ctx.translate(T.x, T.y); ctx.scale(k, k);
    ctx.beginPath(); path(sphere); ctx.fillStyle = "#0f2540"; ctx.fill();
    ctx.beginPath(); path(land); ctx.fillStyle = "#16304f"; ctx.fill();
    ctx.lineWidth = 0.7 / k; ctx.strokeStyle = "#24456b"; ctx.stroke();
    ctx.restore();

    const sx = p => p.x * k + T.x, sy = p => p.y * k + T.y;
    const base = W < 600 ? 0.8 : 1;
    const rg = Math.min(3.4, (1.45 + 0.32 * (k - 1)) * base);
    const ga = Math.min(1, intro * 2.2);
    ctx.fillStyle = `rgba(132,152,184,${0.62 * ga})`;
    for (const p of gpts){
      const x = sx(p), y = sy(p);
      if (x < -4 || y < -4 || x > W + 4 || y > H + 4) continue;
      ctx.beginPath(); ctx.arc(x, y, rg, 0, 6.2832); ctx.fill();
    }

    const rm = Math.min(6.5, (2.7 + 0.45 * (k - 1)) * base);
    const ease = d3.easeCubicOut(colorT);
    for (const p of mpts){
      const d = p.d;
      // each dot lights up in a sweep from west to east
      const start = 0.25 + ((d.lon + 180) / 360) * 0.5;
      const a = Math.max(0, Math.min(1, (intro - start) / 0.25));
      if (a <= 0) continue;
      const x = sx(p), y = sy(p);
      if (x < -10 || y < -10 || x > W + 10 || y > H + 10) continue;
      const c = colorT >= 1 ? d._c1 : d3.interpolateRgb(d._c0, d._c1)(ease);
      ctx.globalAlpha = a;
      ctx.shadowColor = c; ctx.shadowBlur = 9 * a;
      ctx.beginPath(); ctx.arc(x, y, rm * (0.6 + 0.4 * a), 0, 6.2832);
      ctx.fillStyle = c; ctx.fill();
      ctx.shadowBlur = 0;
    }
    ctx.globalAlpha = 1;

    for (const [d, w] of [[hover && hover.d, 1.5], [selected, 2]]){
      if (!d) continue;
      const p = mpts.find(q => q.d === d); if (!p) continue;
      ctx.beginPath(); ctx.arc(sx(p), sy(p), rm + 4, 0, 6.2832);
      ctx.lineWidth = w; ctx.strokeStyle = "#e8eef7"; ctx.stroke();
    }
  }

  function nearest(mx, my){
    const bx = (mx - T.x) / T.k, by = (my - T.y) / T.k;
    const m = mpts[mDel.find(bx, by)];
    const dm = Math.hypot(m.x * T.k + T.x - mx, m.y * T.k + T.y - my);
    if (dm < 12) return m;
    const g = gpts[gDel.find(bx, by)];
    const dg = Math.hypot(g.x * T.k + T.x - mx, g.y * T.k + T.y - my);
    if (dg < 8) return g;
    return null;
  }

  const AES = ["", "Not endangered", "Threatened", "Shifting to another language", "Moribund", "Nearly extinct"];
  function showTip(p, mx, my){
    if (!p){ tip.style.opacity = 0; return; }
    if (p.d){
      const d = p.d, r = ratio(d);
      tip.innerHTML = `<b></b><span class="r" style="color:${color(r)}">${fx(r)}</span> English<br>${d[tk]} tokens under ${NAME[tk]}<br><span style="color:var(--mute)">Click to see the tokens</span>`;
      tip.querySelector("b").textContent = d.n;
    } else {
      const g = p.g;
      tip.innerHTML = `<b></b>No copy of the Declaration to measure${g[3] ? `<br><span style="color:var(--mute)">${AES[g[3]]}</span>` : ""}`;
      tip.querySelector("b").textContent = g[0];
    }
    tip.style.opacity = 1;
    const tw = tip.offsetWidth, th = tip.offsetHeight;
    let x = mx + 14, y = my + 14;
    if (x + tw > W) x = mx - tw - 14;
    if (y + th > H) y = my - th - 14;
    tip.style.left = Math.max(0, x) + "px"; tip.style.top = Math.max(0, y) + "px";
  }

  const coarse = matchMedia("(pointer: coarse)").matches;
  $("map-hint").textContent = coarse
    ? "Pinch with two fingers to zoom. Tap a colored dot."
    : "Hold Ctrl (or ⌘) and scroll to zoom. Drag to move. Click a colored dot.";

  const zoom = d3.zoom().scaleExtent([1, 14])
    .filter(e => {
      if (e.type === "wheel") return e.ctrlKey || e.metaKey;
      if (e.type === "touchstart") return e.touches.length > 1;
      return !e.button;
    })
    .on("zoom", e => { T = e.transform; draw(); });
  const sel = d3.select(canvas).call(zoom).on("dblclick.zoom", null);
  canvas.style.touchAction = "pan-y";

  canvas.addEventListener("mousemove", e => {
    const r = canvas.getBoundingClientRect();
    const p = nearest(e.clientX - r.left, e.clientY - r.top);
    hover = p && p.d ? p : null;
    canvas.style.cursor = hover ? "pointer" : "";
    showTip(p, e.clientX - r.left, e.clientY - r.top);
    draw();
  });
  canvas.addEventListener("mouseleave", () => { hover = null; showTip(null); draw(); });
  canvas.addEventListener("click", e => {
    const r = canvas.getBoundingClientRect();
    const p = nearest(e.clientX - r.left, e.clientY - r.top);
    if (p && p.d){ pick(p.d); if (coarse) showTip(p, e.clientX - r.left, e.clientY - r.top); }
    else if (coarse) showTip(p, e.clientX - r.left, e.clientY - r.top);
  });
  $("reset").addEventListener("click", () => sel.transition().duration(REDUCED ? 0 : 600).call(zoom.transform, d3.zoomIdentity));

  function pick(d){ selected = d; renderPick(); draw(); }

  function recolor(){
    for (const d of M){ d._c0 = colorT >= 1 ? d._c1 : d3.interpolateRgb(d._c0, d._c1)(d3.easeCubicOut(colorT)); d._c1 = color(ratio(d)); }
    if (REDUCED){ colorT = 1; draw(); return; }
    colorT = 0;
    const t0 = performance.now();
    const step = now => { colorT = Math.min(1, (now - t0) / 650); draw(); if (colorT < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }

  function renderPick(){
    const d = selected, r = ratio(d);
    $("pk-name").textContent = d.n;
    const bits = [`${d.sc} script`];
    if (d.p != null) bits.push(d.p < 0.1 ? "fewer than 100,000 speakers" : `about ${spk(d.p)} million speakers`);
    bits.push(d.w ? "has its own Wikipedia" : "no Wikipedia");
    $("pk-meta").textContent = bits.join(", ").replace(/^./, c => c.toUpperCase());
    $("pk-r").innerHTML = `<span style="color:${color(r)}">${fx(r, 2)}</span><small>the English cost under ${NAME[tk]}: ${d[tk]} tokens, where English takes ${EN[tk]}</small>`;
    $("pk-three").innerHTML = KEYS.map(k => `<span class="${k === tk ? "on" : ""}">${NAME[k]}</span><span class="${k === tk ? "on" : ""}">${fx(ratio(d, k))}</span>`).join("");
    const el = $("pk-chips");
    el.dir = d.dir === "rtl" ? "rtl" : "auto";
    chipsOrWait(el, d.t);
  }

  new ResizeObserver(() => { const w = box.clientWidth; if (w && w !== W) layout(); }).observe(box);
  layout();
  renderPick();
  if (!REDUCED){
    const t0 = performance.now();
    const step = now => { intro = Math.min(1, (now - t0) / 2600); draw(); if (intro < 1) requestAnimationFrame(step); };
    requestAnimationFrame(step);
  }
  onTk(() => { recolor(); renderPick(); });
  return { renderPick };
})();

/* ============================================================
   SAME SENTENCE
   ============================================================ */
function renderDuel(){
  const am = BY.amh;
  $("d-en-n").innerHTML = `${EN[tk]}<small>tokens</small>`;
  $("d-am-n").innerHTML = `${am[tk]}<small>tokens</small>`;
  chipsOrWait($("d-en"), EN.t);
  chipsOrWait($("d-am"), am.t);
  if (TK[tk]){
    const g = TK[tk].groups(am.t).groups;
    const letters = g.filter(([s]) => /\p{L}/u.test(s));
    const cut = letters.filter(([, n]) => n > 1).length;
    const per = letters.length ? letters.reduce((s, [, n]) => s + n, 0) / letters.length : 0;
    $("d-note").textContent = cut === letters.length
      ? `Under ${NAME[tk]}, not one Amharic letter has a token of its own. All ${letters.length} letters are built out of pieces, about ${per.toFixed(1)} tokens each. That's ${fx(ratio(am), 1)} the English count for the same meaning.`
      : `Under ${NAME[tk]}, ${cut} of ${letters.length} Amharic letters are built out of pieces. That's ${fx(ratio(am), 1)} the English count for the same meaning.`;
  }
}
onTk(renderDuel);
renderDuel();

/* ============================================================
   TRY IT
   ============================================================ */
const lab = (() => {
  const box = $("box");
  let preset = "eng";
  box.value = EN.t;
  const order = [...FEAT].sort((a, b) => ratio(a, "k4") - ratio(b, "k4"));
  const pills = [];
  for (const d of order){
    const b = document.createElement("button");
    b.type = "button"; b.className = "pill"; b.textContent = d.n;
    b.setAttribute("aria-pressed", d.i === preset ? "true" : "false");
    b.addEventListener("click", () => { preset = d.i; box.value = d.t; box.dir = d.dir === "rtl" ? "rtl" : "auto"; sync(); render(); });
    pills.push([b, d]); $("presets").append(b);
  }
  const sync = () => pills.forEach(([b, d]) => b.setAttribute("aria-pressed", d.i === preset ? "true" : "false"));
  function render(){
    const text = box.value;
    $("st-chr").textContent = nf([...text].length);
    if (!TK[tk]){ $("lab-chips").innerHTML = '<span class="note">Loading the tokenizers&hellip;</span>'; return; }
    const { count, groups } = TK[tk].groups(text);
    renderChips($("lab-chips"), groups);
    $("st-tok").textContent = nf(count);
    $("st-cut").textContent = nf(groups.filter(([s, n]) => n > 1 && /\p{L}/u.test(s)).length);
    const match = L.find(d => d.t === text);
    if (match){ $("st-x").textContent = fx(ratio(match)); $("st-x-lbl").textContent = match.i === "eng" ? "vs English (this is English)" : `vs English, for ${match.n}`; }
    else { $("st-x").textContent = "–"; $("st-x-lbl").textContent = "vs English (load a sentence below)"; }
  }
  box.addEventListener("input", () => { preset = null; sync(); render(); });
  onTk(render);
  render();
  return { render, unlock(){ box.readOnly = false; } };
})();

/* ============================================================
   TABLE
   ============================================================ */
const table = (() => {
  const tbody = $("tbody");
  let sortKey = "r", sortDir = -1, filter = "all", q = "", showAll = false;
  const open = new Set();
  const val = (d, key) => key === "r" || key === "tok" ? d[tk] : key === "p" ? (d.p ?? -1) : key === "w" ? d.w : d[key];

  function rows(){
    let a = L.filter(d => filter === "all" || (filter === "feat" && d.f) || (filter === "w1" && d.w) || (filter === "w0" && !d.w));
    if (q) a = a.filter(d => d.n.toLowerCase().includes(q) || d.sc.toLowerCase().includes(q) || d.i === q);
    a.sort((x, y) => {
      const vx = val(x, sortKey), vy = val(y, sortKey);
      if (typeof vx === "string") return sortDir * vx.localeCompare(vy);
      return sortDir * (vx - vy) || x.n.localeCompare(y.n);
    });
    return a;
  }

  function render(){
    const a = rows();
    const limit = showAll || q || filter === "feat" ? a.length : 30;
    const shown = a.slice(0, limit);
    const MAX = Math.min(16, Math.max(4, ...a.map(d => ratio(d))));
    const f = document.createDocumentFragment();
    for (const d of shown){
      const r = ratio(d);
      const tr = document.createElement("tr");
      tr.className = "row" + (open.has(d.i) ? " open" : "");
      tr.tabIndex = 0;
      tr.setAttribute("aria-expanded", open.has(d.i));
      tr.innerHTML = `<td class="lang"></td><td class="sc"></td><td class="n sp num"></td><td class="wk"></td><td class="n tok num"></td>
        <td class="barcell"><div class="bw"><div class="track"><i class="one" style="left:${100 / MAX}%"></i><i class="fill" style="width:${Math.min(100, r / MAX * 100)}%;background:${color(r)}"></i></div><span class="ratio">${fx(r)}</span></div></td>`;
      tr.querySelector(".lang").textContent = d.n;
      if (d.i === "eng"){ const s = document.createElement("span"); s.className = "en"; s.textContent = "baseline"; tr.querySelector(".lang").append(s); }
      tr.querySelector(".sc").textContent = d.sc;
      tr.querySelector(".sp").textContent = d.p == null ? "–" : nf(d.p >= 10 ? Math.round(d.p) : d.p);
      tr.querySelector(".wk").textContent = d.w ? "Yes" : "No";
      tr.querySelector(".tok").textContent = d[tk];
      const toggle = () => { open.has(d.i) ? open.delete(d.i) : open.add(d.i); render(); };
      tr.addEventListener("click", toggle);
      tr.addEventListener("keydown", e => { if (e.key === "Enter" || e.key === " "){ e.preventDefault(); toggle(); } });
      f.append(tr);
      if (open.has(d.i)){
        const dt = document.createElement("tr"); dt.className = "detail";
        dt.innerHTML = `<td colspan="6"><div class="dmeta"></div><div class="chips small"></div></td>`;
        dt.querySelector(".dmeta").textContent = `${d[tk]} tokens under ${NAME[tk]}. GPT-4 ${fx(ratio(d, "k4"))}, Llama 3 ${fx(ratio(d, "ll"))}, GPT-4o ${fx(ratio(d, "k4o"))}.`;
        const ch = dt.querySelector(".chips"); ch.dir = d.dir === "rtl" ? "rtl" : "auto";
        chipsOrWait(ch, d.t);
        f.append(dt);
      }
    }
    tbody.replaceChildren(f);
    document.querySelectorAll("#tbl thead th").forEach(th => {
      if (th.dataset.key === sortKey) th.setAttribute("aria-sort", sortDir > 0 ? "ascending" : "descending");
      else th.removeAttribute("aria-sort");
      th.querySelector(".arr").innerHTML = th.dataset.key === sortKey && sortDir > 0 ? "&#9650;" : "&#9660;";
    });
    const more = $("more");
    more.hidden = limit >= a.length;
    more.textContent = `Show all ${nf(a.length)} languages`;

    const others = a.filter(d => d.i !== "eng");
    if (!others.length){ $("summary").textContent = "No languages match that search."; return; }
    const med = median(others.map(d => ratio(d)));
    const two = others.filter(d => ratio(d) >= 2).length;
    $("summary").innerHTML = `Under ${NAME[tk]}, the middle language in this list costs <b>${fx(med, 2)}</b> English. <b>${nf(two)}</b> of ${nf(others.length)} cost at least twice as much.`;
  }

  document.querySelectorAll("#tbl thead th").forEach(th => th.querySelector("button").addEventListener("click", () => {
    const k = th.dataset.key;
    if (k === sortKey) sortDir = -sortDir; else { sortKey = k; sortDir = k === "n" || k === "sc" ? 1 : -1; }
    render();
  }));
  $("filters").addEventListener("click", e => {
    const b = e.target.closest("button[data-f]"); if (!b) return;
    filter = b.dataset.f;
    $("filters").querySelectorAll("button").forEach(x => x.setAttribute("aria-pressed", x === b ? "true" : "false"));
    render();
  });
  $("q").addEventListener("input", e => { q = e.target.value.trim().toLowerCase(); render(); });
  $("more").addEventListener("click", () => { showAll = true; render(); });
  onTk(render);
  render();
  return { render };
})();

/* ============================================================
   THE BILL
   ============================================================ */
(() => {
  const sel = $("c-lang");
  for (const d of [...L].filter(d => d.i !== "eng").sort((a, b) => a.n.localeCompare(b.n))){
    const o = document.createElement("option"); o.value = d.i; o.textContent = d.n; sel.append(o);
  }
  sel.value = "amh";
  const money = v => "$" + v.toFixed(2);
  function render(){
    const d = BY[sel.value], r = ratio(d);
    const rate = Math.max(0, parseFloat($("c-rate").value) || 0);
    const win = +$("c-win").value;
    document.querySelectorAll(".c-name").forEach(e => e.textContent = d.n);
    $("c-en").textContent = money(rate);
    $("c-cost").textContent = money(rate * r);
    $("c-win-out").textContent = nf(win);
    $("c-a").textContent = /^(8|11|18)/.test(String(win)) ? "An" : "A";
    const fit = win / r;
    $("c-fit").textContent = nf(fit >= 10000 ? Math.round(fit / 100) * 100 : Math.round(fit));

    const rows = [...FEAT].sort((a, b) => ratio(b) - ratio(a));
    const max = Math.max(...rows.map(x => ratio(x)));
    const host = $("cost-list");
    if (!host.children.length){
      for (const x of rows){
        const row = document.createElement("div");
        row.className = "crow" + (x.i === "eng" ? " en" : "");
        row.dataset.i = x.i;
        row.innerHTML = `<span class="cl"></span><div class="ctrack"><i class="cfill"></i></div><span class="cv"></span>`;
        row.querySelector(".cl").textContent = x.n;
        host.append(row);
      }
    }
    const byI = Object.fromEntries([...host.children].map(r => [r.dataset.i, r]));
    rows.forEach(x => host.append(byI[x.i]));   // re-order to the current tokenizer
    for (const x of rows){
      const row = byI[x.i], rr = ratio(x);
      const fill = row.querySelector(".cfill");
      fill.style.width = (rr / max * 100) + "%"; fill.style.background = color(rr);
      row.querySelector(".cv").textContent = money(rate * rr);
    }
  }
  ["c-lang", "c-rate", "c-win"].forEach(id => $(id).addEventListener("input", render));
  onTk(render);
  render();
})();

/* ============================================================
   WHY: it isn't the alphabet (strip chart of every language)
   ============================================================ */
function responsive(host, build){
  let last = 0;
  const run = () => { const w = Math.round(host.clientWidth); if (!w || w === last) return; last = w; host.replaceChildren(); build(Math.max(300, w)); };
  new ResizeObserver(run).observe(host);
  run();
}

(() => {
  const host = $("strip");
  const lanes = [
    { key: "Latin", label: "Latin alphabet, like English", f: d => d.sc === "Latin" },
    { key: "Other", label: "Every other writing system", f: d => d.sc !== "Latin" },
  ];
  const LABELS = ["vie", "yor", "cmn", "rus", "amh"];
  const LAB_POS = { vie: "up2", yor: "up1", rus: "up1", amh: "up1", cmn: "down" };
  let render = () => {};
  responsive(host, w => {
    const h = w < 460 ? 300 : 270, m = { l: 6, r: 10, t: 34, b: 30 };
    const svg = d3.select(host).append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("role", "img")
      .attr("aria-label", "Cost versus English for every measured language, split into Latin-alphabet languages and all other writing systems.");
    const laneH = (h - m.t - m.b) / 2;
    const x = d3.scaleLog().range([m.l + 6, w - m.r]);
    const ax = svg.append("g").attr("transform", `translate(0,${h - m.b + 6})`);
    const lg = lanes.map((ln, i) => {
      const g = svg.append("g").attr("transform", `translate(0,${m.t + i * laneH})`);
      g.append("text").attr("x", m.l).attr("y", -10).attr("fill", "#b9c6d8").attr("font-size", 13)
        .text(`${ln.label} (${L.filter(ln.f).length})`);
      g.append("line").attr("x1", m.l).attr("x2", w - m.r).attr("y1", laneH / 2 - 8).attr("y2", laneH / 2 - 8).attr("stroke", "#21395a");
      return g;
    });
    // fixed jitter per language so dots don't move up and down when you switch tokenizers
    const band = laneH - 64;
    const mid = laneH / 2 - 8, top = mid - band / 2, bot = mid + band / 2;
    const labY = d => ({ up2: top - 20, up1: top - 6, down: bot + 15 })[LAB_POS[d.i]];
    const jit = d => { let s = 0; for (const c of d.i) s = (s * 31 + c.charCodeAt(0)) % 1000; return (s / 1000 - 0.5) * band; };
    render = first => {
      const vals = L.map(d => ratio(d));
      x.domain([Math.min(0.8, d3.min(vals)), Math.max(16, d3.max(vals))]).nice();
      const ticks = [1, 2, 4, 8, 16].filter(t => t >= x.domain()[0] && t <= x.domain()[1]);
      ax.selectAll("text").data(ticks).join("text").attr("x", t => x(t)).attr("text-anchor", "middle").attr("fill", "#8193ad").attr("font-size", 12).attr("y", 12).text(t => t + "×");
      lanes.forEach((ln, i) => {
        const g = lg[i];
        const data = L.filter(ln.f);
        g.selectAll("line.tick").data(ticks).join("line").attr("class", "tick").attr("x1", t => x(t)).attr("x2", t => x(t))
          .attr("y1", 0).attr("y2", laneH - 18).attr("stroke", t => t === 1 ? "#5b6e8a" : "#1a3150").attr("stroke-dasharray", t => t === 1 ? null : "2 3");
        g.selectAll("circle").data(data, d => d.i).join("circle")
          .attr("cy", d => laneH / 2 - 8 + jit(d)).attr("r", d => LABELS.includes(d.i) ? 4.5 : (w < 460 ? 2.4 : 3))
          .attr("stroke", d => LABELS.includes(d.i) ? "#e8eef7" : "none").attr("stroke-width", 1.2)
          .attr("fill-opacity", .85)
          .transition().duration(first || REDUCED ? 0 : 700)
          .attr("cx", d => x(ratio(d))).attr("fill", d => color(ratio(d)));
        g.selectAll("circle").filter(d => LABELS.includes(d.i)).raise();
        g.selectAll("line.ld").data(data.filter(d => LABELS.includes(d.i)), d => d.i).join("line").attr("class", "ld")
          .attr("stroke", "#e8eef7").attr("stroke-width", 1).attr("opacity", .6)
          .attr("y1", d => LAB_POS[d.i] === "down" ? labY(d) - 12 : labY(d) + 4)
          .attr("y2", d => mid + jit(d) + (LAB_POS[d.i] === "down" ? 5 : -5))
          .transition().duration(first || REDUCED ? 0 : 700)
          .attr("x1", d => x(ratio(d))).attr("x2", d => x(ratio(d)));
        g.selectAll("text.lb").data(data.filter(d => LABELS.includes(d.i)), d => d.i).join("text").attr("class", "lb")
          .attr("font-size", 12.5).attr("fill", "#e8eef7").attr("text-anchor", "middle")
          .attr("y", labY).text(d => d.n)
          .transition().duration(first || REDUCED ? 0 : 700).attr("x", d => Math.max(30, Math.min(w - 36, x(ratio(d)))));
      });
    };
    render(true);
  });
  function text(){
    const lat = L.filter(d => d.sc === "Latin" && d.i !== "eng").map(d => ratio(d));
    const oth = L.filter(d => d.sc !== "Latin").map(d => ratio(d));
    $("strip-cap").textContent = `Each dot is one language under ${NAME[tk]}. The middle Latin-alphabet language costs ${fx(median(lat), 2)} English. The middle language in another script costs ${fx(median(oth), 2)}.`;
    const vi = BY.vie, yo = BY.yor, zh = BY.cmn, ru = BY.rus;
    $("w-alpha").textContent = `Vietnamese and Yoruba use the same Latin letters as English, and under ${NAME[tk]} they still cost ${fx(ratio(vi))} and ${fx(ratio(yo))}. Mandarin uses a completely different writing system and costs ${fx(ratio(zh))}. Russian, in Cyrillic, costs ${fx(ratio(ru))}.`;
  }
  onTk(() => { render(false); text(); });
  text();
})();

/* ============================================================
   WHY: what the tokenizer practiced on
   ============================================================ */
function renderWords(){
  const host = $("wordcmp");
  if (!TK.k4 || !TK.ll || !TK.k4o){ host.innerHTML = '<p class="note">Loading the tokenizers&hellip;</p>'; return; }
  const rows = [["English", " human", "k4o"], ["Amharic", "ሰው", "k4"], ["Amharic", "ሰው", "ll"], ["Amharic", "ሰው", "k4o"]];
  host.replaceChildren();
  for (const [lang, word, k] of rows){
    const { count, groups } = TK[k].groups(word);
    const row = document.createElement("div");
    row.className = "wc-row";
    row.innerHTML = `<span class="wc-lang"></span><span class="chips small" dir="auto"></span><span class="wc-n">${count}<small>${count === 1 ? "token" : "tokens"}</small></span>`;
    row.querySelector(".wc-lang").textContent = `${lang}, ${NAME[k]}`;
    renderChips(row.querySelector(".chips"), groups.map(([s, n]) => [s.trim() || s, n]));
    host.append(row);
  }
  const cap = document.createElement("p");
  cap.className = "fig-cap";
  cap.textContent = "Both words mean “human.” English gets one token. Amharic's two letters get split into byte fragments under every tokenizer here.";
  host.append(cap);

  const hy = BY.hye;
  const bytes = new TextEncoder().encode(hy.t).length;
  $("bytes").innerHTML = `Under GPT-4, Article 1 in Armenian is <b>${nf(bytes)} bytes</b> of computer text and became <b>${hy.k4} tokens</b>${hy.k4 === bytes ? ", exactly one token for every byte" : `, about ${(hy.k4 / bytes).toFixed(2)} tokens per byte`}. GPT-4 wasn't reading Armenian words, or even Armenian letters. It was reading raw computer bytes. GPT-4o needs only ${hy.k4o}.`;
}
renderWords();

/* ============================================================
   WHY: the fix went where the text already was
   ============================================================ */
(() => {
  const hw = L.filter(d => d.w), nw = L.filter(d => !d.w);
  const med = (g, k) => median(g.map(d => ratio(d, k)));
  const saved = g => median(g.map(d => 1 - d.k4o / d.k4)) * 100;
  $("w-wiki").innerHTML = `Under GPT-4, the ${nf(hw.length)} measured languages with their own Wikipedia and the ${nf(nw.length)} without one paid about the same: <b>${fx(med(hw, "k4"), 2)}</b> and <b>${fx(med(nw, "k4"), 2)}</b> English for the middle language in each group. GPT-4o's bigger vocabulary cut the Wikipedia group to <b>${fx(med(hw, "k4o"), 2)}</b> and the rest only to <b>${fx(med(nw, "k4o"), 2)}</b>. The typical language with a Wikipedia got ${saved(hw).toFixed(0)}% cheaper. The typical one without got ${saved(nw).toFixed(0)}% cheaper.`;
  $("wiki-cap").innerHTML = `Middle language in each group. <span style="color:#7fd6c8">Teal</span>: has its own Wikipedia (${nf(hw.length)} languages). <span style="color:#e9506b">Red</span>: no Wikipedia (${nf(nw.length)}). The bars start at 1&times;, the same price as English.`;
  responsive($("wikichart"), w => {
    const rowH = 58, m = { l: 70, r: 50, t: 26, b: 18 };
    const h = m.t + m.b + rowH * 3;
    const svg = d3.select("#wikichart").append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("role", "img")
      .attr("aria-label", "Median cost versus English for languages with and without their own Wikipedia, under each tokenizer.");
    const all = KEYS.flatMap(k => [med(hw, k), med(nw, k)]);
    const x = d3.scaleLinear().domain([1, Math.ceil(d3.max(all) * 2) / 2]).range([m.l, w - m.r]);
    const ticks = x.ticks(w < 460 ? 3 : 4);
    svg.append("g").selectAll("text").data(ticks).join("text").attr("x", t => x(t)).attr("y", m.t - 10)
      .attr("text-anchor", "middle").attr("fill", "#8193ad").attr("font-size", 12).text(t => t + "×");
    svg.append("g").selectAll("line").data(ticks).join("line").attr("x1", t => x(t)).attr("x2", t => x(t))
      .attr("y1", m.t - 4).attr("y2", h - m.b).attr("stroke", "#1a3150");
    KEYS.forEach((k, i) => {
      const y0 = m.t + i * rowH + 6;
      svg.append("text").attr("x", 0).attr("y", y0 + 20).attr("fill", "#e8eef7").attr("font-size", 14).attr("font-weight", 600).text(NAME[k]);
      [[hw, "#7fd6c8"], [nw, "#e9506b"]].forEach(([g, c], j) => {
        const v = med(g, k), y = y0 + j * 20;
        svg.append("rect").attr("x", x(1)).attr("y", y).attr("height", 14).attr("width", x(v) - x(1)).attr("fill", c).attr("rx", 2);
        svg.append("text").attr("x", x(v) + 6).attr("y", y + 11.5).attr("fill", "#e8eef7").attr("font-size", 12.5).text(fx(v, 2));
      });
    });
  });
})();

/* ============================================================
   WHY: newer doesn't mean fairer (slope chart)
   ============================================================ */
(() => {
  const ord = ["k4", "ll", "k4o"];
  const same = FEAT.filter(d => d.ll === d.k4 && ratio(d, "k4") >= 3).sort((a, b) => ratio(b, "k4") - ratio(a, "k4"));
  const gains = FEAT.filter(d => d.i !== "eng" && ratio(d, "ll") < ratio(d, "k4") * 0.6).sort((a, b) => ratio(b, "k4") / ratio(b, "ll") - ratio(a, "k4") / ratio(a, "ll"));
  const g2 = gains.slice(0, 2);
  $("w-llama").textContent = `Meta released Llama 3 in April 2024, a month before GPT-4o. Its tokenizer keeps GPT-4's first 100,000 tokens exactly and adds 28,000 more. Those extra tokens helped some languages a lot. ${g2[0].n} went from ${fx(ratio(g2[0], "k4"))} English to ${fx(ratio(g2[0], "ll"))}, and ${g2[1].n} from ${fx(ratio(g2[1], "k4"))} to ${fx(ratio(g2[1], "ll"))}.`;
  $("w-llama2").textContent = `Other languages got nothing. ${listJoin(same.map(d => d.n))} take exactly as many tokens under Llama 3 as they did under GPT-4. ${BY.amh.n} still costs ${fx(ratio(BY.amh, "ll"))} English there, the same as before. A newer model is only fairer if someone decides to spend the new vocabulary on the languages that need it.`;

  responsive($("slope"), w => {
    const h = 420, m = { l: 18, r: w < 460 ? 96 : 116, t: 30, b: 16 };
    const svg = d3.select("#slope").append("svg").attr("viewBox", `0 0 ${w} ${h}`).attr("role", "img")
      .attr("aria-label", "Cost versus English for 26 languages under GPT-4, Llama 3 and GPT-4o.");
    const xs = d3.scalePoint().domain(ord).range([m.l + 34, w - m.r]);
    const all = FEAT.flatMap(d => ord.map(k => ratio(d, k)));
    const y = d3.scaleLog().domain([0.95, d3.max(all) * 1.05]).range([h - m.b, m.t]);
    const ticks = [1, 2, 4, 8, 16].filter(t => t <= y.domain()[1]);
    svg.append("g").selectAll("line").data(ticks).join("line").attr("x1", m.l + 22).attr("x2", w - m.r + 6).attr("y1", y).attr("y2", y).attr("stroke", "#1a3150");
    svg.append("g").selectAll("text").data(ticks).join("text").attr("x", m.l - 14).attr("y", t => y(t) + 4).attr("fill", "#8193ad").attr("font-size", 12).text(t => t + "×");
    svg.append("g").selectAll("text").data(ord).join("text").attr("x", k => xs(k)).attr("y", m.t - 14).attr("text-anchor", "middle").attr("fill", "#e8eef7").attr("font-size", 13.5).attr("font-weight", 600).text(k => NAME[k]);
    const line = d3.line().x(([k]) => xs(k)).y(([, v]) => y(v));
    const KEEP = new Set(["amh", "mya", "tam", "kat", "hin", "hye", "eng", "khm", "vie"]);
    const lines = svg.append("g").selectAll("g").data(FEAT.filter(d => d.i !== "eng").concat([EN])).join("g").attr("class", "sl");
    lines.append("path").attr("d", d => line(ord.map(k => [k, ratio(d, k)]))).attr("fill", "none")
      .attr("stroke", d => d.i === "eng" ? "#e8eef7" : color(ratio(d, "k4o"))).attr("stroke-width", d => KEEP.has(d.i) ? 2 : 1.2).attr("opacity", d => KEEP.has(d.i) ? .95 : .4);
    lines.selectAll("circle").data(d => ord.map(k => [k, ratio(d, k), d])).join("circle").attr("cx", ([k]) => xs(k)).attr("cy", ([, v]) => y(v)).attr("r", 2.6)
      .attr("fill", ([, , d]) => d.i === "eng" ? "#e8eef7" : color(ratio(d, "k4o")));
    // labels at the GPT-4o end, nudged apart so they don't overlap
    const lab = FEAT.filter(d => KEEP.has(d.i)).map(d => ({ d, y: y(ratio(d, "k4o")) })).sort((a, b) => a.y - b.y);
    for (let i = 1; i < lab.length; i++) if (lab[i].y - lab[i - 1].y < 14) lab[i].y = lab[i - 1].y + 14;
    svg.append("g").selectAll("text").data(lab).join("text").attr("x", w - m.r + 10).attr("y", l => l.y + 4)
      .attr("fill", l => l.d.i === "eng" ? "#e8eef7" : color(ratio(l.d, "k4o"))).attr("font-size", 12.5).text(l => `${l.d.n} ${fx(ratio(l.d, "k4o"))}`);
    const hl = d => { lines.attr("opacity", x => !d || x === d ? 1 : .15); };
    lines.style("cursor", "pointer").on("mouseenter", (e, d) => hl(d)).on("mouseleave", () => hl(null)).on("click", (e, d) => hl(d));
    lines.append("title").text(d => `${d.n}: GPT-4 ${fx(ratio(d, "k4"))}, Llama 3 ${fx(ratio(d, "ll"))}, GPT-4o ${fx(ratio(d, "k4o"))}`);
  });
})();

/* ============================================================
   THE GRAY DOTS (one square per living language)
   ============================================================ */
const tail = (() => {
  const canvas = $("waffle"), ctx = canvas.getContext("2d");
  const firstByGlot = new Map();
  for (const d of L) if (d.g && !firstByGlot.has(d.g)) firstByGlot.set(d.g, d);
  const meas = [...firstByGlot.values()];
  const safe = GRAY.filter(g => g[3] === 1).length;
  const danger = GRAY.filter(g => g[3] >= 2).length;
  const unknown = GRAY.filter(g => g[3] === 0).length;
  const known = safe + danger;
  const COL = { safe: "#5b6e8a", danger: "#34475f", unknown: "#24364e" };

  $("t-1").innerHTML = `Glottolog, a catalog of the world's languages kept by linguists, lists <b>${nf(N_LIVING)}</b> living spoken languages with a known location. Only <b>${nf(meas.length)}</b> of them have a complete copy of the Declaration in the collection this page uses. That leaves <b>${nf(GRAY.length)}</b> gray dots.`;
  $("t-2").innerHTML = `Many of them are in trouble. Of the gray dots with a known status, <b>${nf(danger)}</b> of ${nf(known)} are endangered. If a language doesn't even have one page of the most translated document in the world in digital form, it's unlikely to show up much in the text a tokenizer learns from. These languages aren't paying a higher price. They aren't on the bill at all.`;
  $("wkey").innerHTML = `<span><i style="background:linear-gradient(90deg,#7fd6c8,#f0d36e,#f5974a,#e9506b)"></i>Measured, colored by cost (${nf(meas.length)})</span>
    <span><i style="background:${COL.safe}"></i>Not measured, not endangered (${nf(safe)})</span>
    <span><i style="background:${COL.danger}"></i>Not measured, endangered (${nf(danger)})</span>
    <span><i style="background:${COL.unknown};outline:1px solid #34475f"></i>Not measured, status unknown (${nf(unknown)})</span>`;
  $("closer").textContent = "The tokenizer tax got cheaper for the languages that were already online. For most of the world's languages, there isn't even a bill yet, because there's nothing to read.";

  function draw(){
    const W = canvas.clientWidth || canvas.parentElement.clientWidth;
    if (!W) return;   // the tab is hidden; this runs again when it opens
    const cell = W < 500 ? 3 : W < 800 ? 5 : 7, gap = W < 500 ? 1 : 2, step = cell + gap;
    const cols = Math.floor((W + gap) / step);
    const n = N_LIVING, rows = Math.ceil(n / cols);
    const H = rows * step - gap;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    canvas.width = W * dpr; canvas.height = H * dpr; canvas.style.height = H + "px";
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const cells = [...meas.sort((a, b) => ratio(a) - ratio(b)).map(d => color(ratio(d))),
      ...Array(safe).fill(COL.safe), ...Array(danger).fill(COL.danger), ...Array(unknown).fill(COL.unknown)];
    cells.forEach((c, i) => { ctx.fillStyle = c; ctx.fillRect((i % cols) * step, Math.floor(i / cols) * step, cell, cell); });
  }
  new ResizeObserver(draw).observe(canvas.parentElement);
  onTk(draw);
  return { draw };
})();

/* ============================================================
   TABS: one section at a time. The address bar keeps the open tab
   (#map, #why, ...) so links and the back button work.
   ============================================================ */
(() => {
  const btns = [...document.querySelectorAll("#tabs [role=tab]")];
  const ids = btns.map(b => b.dataset.tab);
  const tbar = $("tbar");
  function show(id, { focus = false, push = true, scroll = true } = {}){
    if (!ids.includes(id)) id = "map";
    for (const b of btns){
      const on = b.dataset.tab === id;
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
      $(b.dataset.tab).hidden = !on;
      if (on){ if (focus) b.focus(); b.scrollIntoView({ block: "nearest", inline: "nearest" }); }
    }
    if (push && location.hash.slice(1) !== id) history.pushState(null, "", "#" + id);
    if (scroll){
      // put the top of the new tab right under the sticky bar, so it starts at the top of the screen
      const top = $(id).getBoundingClientRect().top + scrollY - tbar.offsetHeight;
      window.scrollTo({ top: Math.max(0, top), behavior: "instant" });
    }
  }
  btns.forEach((b, i) => {
    b.addEventListener("click", () => show(b.dataset.tab));
    b.addEventListener("keydown", e => {
      const k = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
      if (k){ e.preventDefault(); show(ids[(i + k + ids.length) % ids.length], { focus: true }); }
      if (e.key === "Home"){ e.preventDefault(); show(ids[0], { focus: true }); }
      if (e.key === "End"){ e.preventDefault(); show(ids.at(-1), { focus: true }); }
    });
  });
  document.querySelectorAll(".next").forEach(b => b.addEventListener("click", () => show(b.dataset.go)));
  addEventListener("popstate", () => show(location.hash.slice(1), { push: false }));
  show(location.hash.slice(1) || "map", { push: false, scroll: false });
  if (location.hash) requestAnimationFrame(() => window.scrollTo(0, 0));
})();

/* ============================================================
   Load the tokenizers, then check them against the stored counts.
   ============================================================ */
(async () => {
  if (typeof DecompressionStream === "undefined"){
    setStatus("bad", "This browser is too old to run the tokenizers. The stored counts still work.");
    return;
  }
  try {
    TK = await loadAll(async name => (await fetch("data/" + name)).arrayBuffer(), (key) => {
      if (key === "k4o"){ lab.unlock(); }
      if (key === tk || key === "k4o"){ listeners.forEach(f => f()); }
      setStatus("", `Loaded ${NAME[key]}`);
    });
  } catch (e){
    console.warn("[tokenizer-tax] tokenizer failed to start:", e);
    setStatus("bad", "The tokenizers couldn't start. The stored counts still work.");
    return;
  }
  renderWords();
  listeners.forEach(f => f());
  let bad = [], checked = 0;
  for (const d of L) for (const k of KEYS){ checked++; if (TK[k].encode(d.t).length !== d[k]) bad.push(`${d.n} (${NAME[k]})`); }
  if (bad.length){
    setStatus("bad", `The live tokenizer disagrees with ${bad.length} of ${nf(checked)} stored counts`);
    console.warn("[tokenizer-tax] mismatches:", bad);
  } else setStatus("live", `Live, matches all ${nf(checked)} stored counts`);
})();
