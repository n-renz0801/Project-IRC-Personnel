(function () {
  const box = document.getElementById("irc7-charts");
  if (!box) return;

  const el = (tag, cls, text) => {
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined) n.textContent = text;
    return n;
  };

  const style = el("style", "", `
    .ch{--ce:rgb(180,83,9);--cs:rgb(4,120,87);--cols:minmax(120px,200px) minmax(80px,1fr) 90px 90px 70px;background:#f2f2f7;color:#1c1c1e;border-radius:24px;padding:20px;font-variant-numeric:tabular-nums}
    .ch.ch-off{--ce:#25489F;--cs:#25489F;--cols:minmax(120px,200px) minmax(80px,1fr) 70px}
    .ch [hidden],.ch.ch-off .ch-lvl{display:none}
    .ch-head{display:flex;flex-wrap:wrap;gap:10px;align-items:center}
    .ch-head h3{margin:0 auto 0 0;font-size:28px;font-weight:700;letter-spacing:-.5px;color:#1c1c1e}
    .ch button{font:inherit;font-size:13px;font-weight:600;border:0;border-radius:11px;min-height:40px;padding:0 16px;background:#fff;color:#1c1c1e;cursor:pointer}
    .ch button:focus-visible{outline:2px solid #25489F;outline-offset:2px}
    .ch-seg{display:flex;background:#e3e3e8;border-radius:13px;padding:3px}
    .ch .ch-seg button{background:transparent;color:#3a3a3c;min-height:34px}
    .ch .ch-seg button[aria-pressed="true"]{background:#fff;box-shadow:0 1px 4px rgba(0,0,0,.12)}
    .ch-body{display:flex;flex-direction:column;gap:16px;margin-top:16px}
    .ch-cards{display:flex;flex-wrap:wrap;gap:16px}
    .ch-card{box-sizing:border-box;min-width:0;background:#fff;border-radius:22px;padding:20px 24px;box-shadow:0 1px 2px rgba(0,0,0,.04);overflow-wrap:anywhere}
    .ch-cards>.ch-card{flex:1 1 260px}
    .ch-name{font-size:13px;font-weight:600;color:#636366}
    .ch-big{margin:4px 0 14px;font-size:42px;font-weight:700;line-height:1.15;letter-spacing:-1px}
    .ch-big small{font-size:14px;font-weight:500;letter-spacing:0;color:#6e6e73;margin-left:8px}
    .ch-track{display:flex;gap:2px;height:9px;border-radius:9px;overflow:hidden;background:#ececf0}
    .ch-off .ch-track{gap:0}
    .ch-track i{display:block;height:100%;background:var(--ce)}
    .ch-track i.ch-s{background:var(--cs)}
    .ch-foot{display:flex;justify-content:space-between;gap:10px;margin-top:10px;font-size:13px;font-weight:600}
    .ch-e-text{color:var(--ce)}
    .ch-s-text{color:var(--cs)}
    .ch-row{display:grid;grid-template-columns:var(--cols);column-gap:16px;align-items:center}
    .ch-row>div{min-width:0}
    .ch-row+.ch-row{border-top:1px solid #e5e5ea;padding:12px 0}
    .ch-title{padding-bottom:10px;font-size:12px;color:#636366}
    .ch-title>div:first-child{grid-column:span 2}
    .ch-title h4{margin:0;font-size:17px;font-weight:700;color:#1c1c1e}
    .ch-r{text-align:right}
    .ch-dot{display:inline-block;width:8px;height:8px;border-radius:4px;margin-right:6px}
    .ch-label{font-size:15px;font-weight:500}
    .ch-note{font-size:12px;color:#6e6e73}
    .ch-val{text-align:right;font-size:16px;font-weight:600}
    .ch-total{text-align:right;font-size:22px;font-weight:700}
    @media (max-width:640px){
      .ch{padding:12px;--cols:minmax(0,1fr) 56px 56px 52px}
      .ch.ch-off{--cols:minmax(0,1fr) 60px}
      .ch-card{padding:16px}
      .ch-row .ch-track{display:none}
      .ch-title>div:first-child{grid-column:auto}
    }
  `);

  const card = el("div", "ch");
  const head = el("div", "ch-head");
  const seg = el("div", "ch-seg");
  seg.setAttribute("role", "group");
  seg.setAttribute("aria-label", "Chart view");
  const combinedBtn = el("button", "", "Combined");
  const levelBtn = el("button", "", "By level");
  combinedBtn.type = levelBtn.type = "button";
  seg.append(combinedBtn, levelBtn);
  seg.hidden = true;
  const toggle = el("button", "", "Show charts");
  toggle.type = "button";
  toggle.setAttribute("aria-expanded", "false");
  head.append(el("h3", "", "Charts"), seg, toggle);
  const body = el("div", "ch-body");
  body.hidden = true;
  card.append(head, body);
  box.replaceChildren(style, card);

  let open = false, timer, latest = 0;
  const pct = (n, total) => (total ? Math.round((n / total) * 100) : 0);
  const fmt = (n) => n.toLocaleString("en-US", { maximumFractionDigits: 2 });
  const isBox = (c) => c.type === "checkbox";

  // Elementary offering -> "E"; Secondary and "JHS with SHS" -> "S".
  const levelOf = (r) => {
    const o = String(r.curricularOffering ?? r.curricular_offering ?? "").trim().toLowerCase();
    if (!o) return null;
    return o === "elementary" ? "E" : "S";
  };

  // Totals for one column: overall, per level, and how many entries count.
  function stats(col, data) {
    const t = { all: 0, E: 0, S: 0, count: 0 };
    data.rows.forEach((r) => {
      const raw = String(data.values[`${r.id}:${col.id}`] ?? "").trim();
      const n = isBox(col) ? (raw === "1" || raw === "true" ? 1 : 0) : Number(raw);
      if (raw === "" || !Number.isFinite(n) || (isBox(col) && !n)) return;
      const level = levelOf(r);
      t.all += n;
      t.count += 1;
      if (level) t[level] += n;
    });
    return t;
  }

  // A bar with an elementary and a secondary segment, out of `whole`.
  function track(t, whole) {
    const bar = el("div", "ch-track");
    const rest = t.all - t.E - t.S; // schools with no curricular offering
    [["", t.E], ["ch-s", t.S], ["", rest]].forEach(([cls, n], index) => {
      if (n <= 0 || whole <= 0) return;
      const seg = el("i", cls);
      seg.style.width = (n / whole) * 100 + "%";
      if (index === 2) seg.style.background = "#8e8e93";
      bar.appendChild(seg);
    });
    return bar;
  }

  // Big card for a standalone column.
  function summary(col, data) {
    const t = stats(col, data);
    const total = data.rows.length;
    const c = el("div", "ch-card");
    const big = el("div", "ch-big", isBox(col) ? pct(t.all, total) + "%" : t.count ? fmt(t.all) : "\u2014");
    big.appendChild(el("small", "", isBox(col)
      ? `${t.all} of ${total} ticked`
      : t.count ? `from ${t.count} ${t.count === 1 ? "entry" : "entries"}` : "no values yet"));
    const foot = el("div", "ch-foot ch-lvl");
    foot.append(
      el("span", "ch-e-text", `Elementary ${fmt(t.E)}`),
      el("span", "ch-s-text", `Secondary ${fmt(t.S)}`),
    );
    c.append(el("div", "ch-name", col.name), big, track(t, isBox(col) ? total : t.all), foot);
    return c;
  }

  // Aligned table for a column group. The column headings act as the legend.
  function groupCard(name, cols, data) {
    const total = data.rows.length;
    const list = cols.map((col) => ({ col, t: stats(col, data) }));
    const max = Math.max(0, ...list.filter((x) => !isBox(x.col)).map((x) => x.t.all));
    const c = el("div", "ch-card");

    const title = el("div", "ch-row ch-title");
    const heading = el("div");
    heading.appendChild(el("h4", "", name));
    if (cols.every(isBox)) heading.appendChild(el("div", "", `Out of ${total} entries`));
    const level = (color, text) => {
      const d = el("div", "ch-r ch-lvl");
      const dot = el("span", "ch-dot");
      dot.style.background = `var(${color})`;
      d.append(dot, text);
      return d;
    };
    title.append(heading, level("--ce", "Elem."), level("--cs", "Sec."), el("div", "ch-r", "Total"));
    c.appendChild(title);

    list.forEach(({ col, t }) => {
      const row = el("div", "ch-row");
      const label = el("div");
      label.append(
        el("div", "ch-label", col.name),
        el("div", "ch-note", isBox(col)
          ? `${pct(t.all, total)}% ticked`
          : `${t.count} ${t.count === 1 ? "entry" : "entries"}`),
      );
      const value = (n, cls) => el("div", `ch-val ch-lvl ${n ? cls : "ch-note"}`, n ? fmt(n) : "\u2013");
      row.append(
        label,
        track(t, isBox(col) ? total : max),
        value(t.E, "ch-e-text"),
        value(t.S, "ch-s-text"),
        el("div", "ch-total", fmt(t.all)),
      );
      c.appendChild(row);
    });
    return c;
  }

  function draw(data) {
    body.replaceChildren();
    const cols = data.columns.filter((c) => isBox(c) || c.type === "number");
    if (!cols.length) {
      body.appendChild(el("div", "ch-card", "Add a checkbox or number column to see charts."));
      return;
    }

    const alone = cols.filter((c) => !c.groupName);
    if (alone.length) {
      const cards = el("div", "ch-cards");
      cards.append(...alone.map((c) => summary(c, data)));
      body.appendChild(cards);
    }

    const groups = new Map();
    cols.forEach((c) => {
      if (!c.groupName) return;
      if (!groups.has(c.groupName)) groups.set(c.groupName, []);
      groups.get(c.groupName).push(c);
    });
    groups.forEach((list, name) => body.appendChild(groupCard(name, list, data)));
  }

  async function render() {
    if (!open) return;
    const ticket = ++latest;
    try {
      const res = await fetch(`/irc/irc7/data?year=${new Date().getFullYear()}`);
      if (!res.ok) throw new Error(res.status);
      const data = await res.json();
      if (ticket === latest) draw(data);
    } catch (err) {
      console.error("IRC7 charts:", err);
      body.replaceChildren(el("div", "ch-card", "Could not load the charts. Hide and show them to try again."));
    }
  }

  function setView(byLevel) {
    card.classList.toggle("ch-off", !byLevel);
    levelBtn.setAttribute("aria-pressed", String(byLevel));
    combinedBtn.setAttribute("aria-pressed", String(!byLevel));
  }
  combinedBtn.onclick = () => setView(false);
  levelBtn.onclick = () => setView(true);
  setView(true);

  toggle.onclick = () => {
    open = !open;
    body.hidden = !open;
    seg.hidden = !open;
    toggle.textContent = open ? "Hide charts" : "Show charts";
    toggle.setAttribute("aria-expanded", String(open));
    render();
  };

  // Redraw after any successful IRC7 save, edit or delete.
  const original = window.fetch;
  window.fetch = async (...args) => {
    const res = await original(...args);
    const method = (args[1] && args[1].method) || "GET";
    if (String(args[0]).startsWith("/irc/irc7/") && method !== "GET") {
      clearTimeout(timer);
      timer = setTimeout(render, 300);
    }
    return res;
  };
})();
