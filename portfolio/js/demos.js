/* Interactive demos. Each one is a function that receives an empty element, fills it,
   and may return { start, stop } so it only runs while its project is open.
   To use one, put its name in a project's "demo" field in content.json. */
(function () {
  const NS = "http://www.w3.org/2000/svg";
  const calm = () => matchMedia("(prefers-reduced-motion: reduce)").matches;

  function el(tag, props, ...kids) {
    const n = document.createElement(tag);
    for (const [k, v] of Object.entries(props || {})) {
      if (v == null || v === false) continue;
      if (k === "class") n.className = v;
      else if (k.startsWith("on")) n.addEventListener(k.slice(2), v);
      else n.setAttribute(k, v === true ? "" : v);
    }
    for (const c of kids.flat()) if (c != null && c !== "" && c !== false) n.append(c);
    return n;
  }
  function svg(tag, attrs, ...kids) {
    const n = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attrs || {})) n.setAttribute(k, v);
    n.append(...kids.flat());
    return n;
  }
  const INK = "#0B2A33", YEL = "#FFC61A", PET = "#0E4653", PAPER = "#fff";
  const line = (w = 3) => ({ fill: "none", stroke: INK, "stroke-width": w, "stroke-linecap": "round", "stroke-linejoin": "round" });

  /* ---------- The rolling machine: shell turns, insides stay level ---------- */
  function machine(R) {
    const shell = svg("g"), wheels = [];
    shell.append(
      svg("circle", { r: 98.5, fill: "rgba(255,255,255,.92)", stroke: INK, "stroke-width": 3 }),
      svg("circle", { r: 91, ...line(2) }));
    for (let i = 0; i < 24; i++) {
      const a = (i * Math.PI) / 12, major = i % 4 === 0, c = Math.cos(a), s = Math.sin(a);
      shell.append(svg("line", { x1: c * 91, y1: s * 91, x2: c * 98, y2: s * 98, ...line(major ? 7 : 2), "stroke-linecap": "butt" }));
    }
    const wheel = (x, y, r) => {
      const spokes = svg("g");
      for (let i = 0; i < 3; i++) spokes.append(svg("line", { x1: 3 - r, x2: r - 3, y1: 0, y2: 0, ...line(2), transform: `rotate(${i * 60})` }));
      wheels.push({ n: spokes, r });
      return svg("g", { transform: `translate(${x} ${y})` }, svg("circle", { r, fill: INK }), svg("circle", { r: r - (r > 10 ? 4 : 2), fill: YEL }), spokes);
    };
    const box = (x, y, width, height, fill) => svg("rect", { x, y, width, height, fill, stroke: INK, "stroke-width": 2.5 });
    const core = svg("g", {},
      box(-5, -66, 10, 76, PAPER), box(-15, -50, 30, 16, PET),
      svg("path", { d: "M-36 -70 Q0 -86 36 -70 L33 -61 Q0 -76 -33 -61Z", fill: YEL, stroke: INK, "stroke-width": 2.5, "stroke-linejoin": "round" }),
      [-24, 0, 24].map(x => svg("rect", { x: x - 6, y: -86 + Math.abs(x) * .2, width: 12, height: 7, fill: INK, transform: `rotate(${x * .6} ${x} -78)` })),
      box(-80, 10, 160, 8, YEL), box(22, -7, 38, 17, PET),
      [28, 34, 40, 46, 52].map(x => svg("line", { x1: x, x2: x, y1: -8, y2: -12, ...line(2) })),
      box(-62, -10, 34, 20, PAPER),
      svg("path", { d: "M46 -12 C46 -34 26 -42 15 -42", ...line(2) }),
      svg("path", { d: "M-28 0 C-16 0 -18 24 -10 34", ...line(2) }),
      svg("path", { d: "M-34 18 V62 M34 18 V62 M-34 44 H34", ...line(4) }), box(-17, 34, 34, 20, PET),
      wheel(-34, 65.5, 17), wheel(34, 65.5, 17), wheel(-83, 14, 6.5), wheel(83, 14, 6.5));
    return {
      node: svg("g", { transform: `scale(${R / 100})` }, shell, core),
      set(turn, tilt) {          // turn in radians, tilt in degrees
        const d = (turn * 180) / Math.PI;
        shell.setAttribute("transform", `rotate(${d})`);
        core.setAttribute("transform", `rotate(${tilt})`);
        for (const w of wheels) w.n.setAttribute("transform", `rotate(${((d * 91) / w.r) % 360})`);
      }
    };
  }

  function hero(stage, hint) {
    const s = svg("svg", { "aria-hidden": "true" }), holder = svg("g"), shadow = svg("ellipse", { fill: INK, opacity: .16 });
    s.append(shadow, holder); stage.prepend(s);
    const still = calm();
    let W = 0, H, R, m, x, v = 0, target, tilt = 0, last = 0, raf = 0, seen = true;
    function size() {
      const old = W;
      W = stage.clientWidth; H = stage.clientHeight; R = Math.min(H * .48, W * .34, 270);
      s.setAttribute("viewBox", `0 0 ${W} ${H}`); s.style.height = H + "px";
      m = machine(R); holder.replaceChildren(m.node);
      if (!old) { target = Math.min(W - R - 10, W * .76); x = still ? target : W + R * 1.5; }
      else { x = x / old * W; target = Math.min(W - R, Math.max(R, target / old * W)); if (still) x = target; }
      draw(); wake();
    }
    function draw() {
      holder.setAttribute("transform", `translate(${x} ${H - R})`);
      for (const [k, val] of Object.entries({ cx: x, cy: H - 3, rx: R * .55, ry: 5 })) shadow.setAttribute(k, val);
      m.set(x / R, tilt);
    }
    function step(t) {
      raf = 0;
      const dt = Math.min(.032, Math.max(.001, (t - last) / 1000)); last = t;
      const a = Math.max(-2600, Math.min(2600, (target - x) * 7 - v * 3.4));
      v += a * dt; x += v * dt;
      tilt += (Math.max(-22, Math.min(22, a * .022)) - tilt) * Math.min(1, dt * 7);
      draw();
      if (Math.abs(v) + Math.abs(target - x) + Math.abs(tilt) > .6) wake();
    }
    function wake() { if (!raf && seen && !still) raf = requestAnimationFrame(step); }
    const go = px => {
      target = Math.max(R, Math.min(W - R, px));
      hint.classList.add("gone");
      if (still) { x = target; draw(); } else wake();
    };
    const box = stage.closest(".hero");
    box.addEventListener("pointermove", e => { if (e.pointerType === "mouse" || e.buttons) go(e.clientX); });
    box.addEventListener("pointerdown", e => { if (!e.target.closest("a")) go(e.clientX); });
    stage.addEventListener("keydown", e => {
      const d = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
      if (d) { e.preventDefault(); go(target + d * W * .12); }
    });
    new ResizeObserver(() => { if (stage.clientWidth !== W || Math.abs(stage.clientHeight - H) > 90) size(); }).observe(stage);
    new IntersectionObserver(([e]) => { seen = e.isIntersecting; if (seen) wake(); }).observe(stage);
  }

  const demos = {};

  demos.sphere = box => {
    const m = machine(150);
    const s = svg("svg", { viewBox: "0 0 640 344", role: "img", "aria-label": "Cutaway drawing of the drive system: magnets, battery, servo, Arduino, disc, rollers and drive wheels inside a round shell" },
      svg("g", { transform: "translate(320 172)" }, m.node));
    const label = (txt, x, y, ty) => {
      const left = x < 320, t = svg("text", { x: left ? 112 : 528, y: ty, "text-anchor": left ? "end" : "start", "font-size": 17 });
      t.textContent = txt;
      s.append(svg("line", { x1: left ? 120 : 520, y1: ty - 5, x2: x, y2: y, ...line(1.5) }), svg("circle", { cx: x, cy: y, r: 3.5, fill: INK }), t);
    };
    label("Magnets", 284, 52, 40); label("Battery", 250, 172, 160); label("Drive wheel", 269, 270, 290);
    label("Servo", 337, 109, 80); label("Arduino", 392, 174, 160); label("Roller", 444, 193, 240);
    const input = el("input", { type: "range", min: -100, max: 100, value: 0, oninput: () => m.set(input.value / 25, 0) });
    m.set(0, 0);
    box.append(s, el("div", { class: "bar" }, el("label", {}, "Turn the shell", input)));
  };

  /* ---------- Dialer simulation ---------- */
  demos.dialer = box => {
    const NAMES = ["Dana R.", "Marcus T.", "Priya S.", "Owen L.", "Grace H.", "Luis M.", "Tessa W.", "Andre B.", "Nora K.", "Sam P.", "Ivy C.", "Hank D."];
    const list = el("ul", { class: "calls" }), fill = el("div", { class: "fill" }), rate = el("b"), say = el("p", { class: "note", role: "status" }, "Dials three made-up leads at once.");
    const btn = el("button", { class: "btn solid", onclick: toggle }, "Start dialing");
    box.append(list,
      el("div", { class: "meter" }, el("div", {}, "Abandoned calls ", rate), el("div", { class: "track" }, fill, el("div", { class: "limit" }))),
      el("p", { class: "note", style: "margin-top:.6rem" }, "The red mark is the 3% limit. This is a simplified simulation."),
      el("div", { class: "bar" }, btn, say));
    let on = false, timers = [], n = 0, answered = 170, dropped = 5, slow = false;
    const wait = (f, ms) => timers.push(setTimeout(f, ms));
    const clear = () => { timers.forEach(clearTimeout); timers = []; };
    function meter() { const r = dropped / answered * 100; rate.textContent = r.toFixed(2) + "%"; fill.style.width = Math.min(100, r / 4 * 100) + "%"; return r; }
    const row = (name, state, cls) => el("li", { class: cls }, el("b", {}, name), el("span", { class: "state" }, state));
    const idle = () => list.replaceChildren(...[0, 1, 2].map(i => row(NAMES[i], "Waiting", "")));
    function setRow(r, state, cls) { r.className = cls; r.lastChild.textContent = state; }
    function round() {
      timers = [];
      const r0 = meter(); slow = slow ? r0 > 2.9 : r0 >= 2.99;
      const calls = [0, 1, 2].map(i => i < (slow ? 1 : 3)
        ? { r: row(NAMES[n++ % NAMES.length], "Ringing", "ringing"), at: 900 + Math.random() * 2400, picks: Math.random() < .45 }
        : { r: row("Line paused", "Not dialing", "off"), paused: true });
      const act = calls.filter(c => !c.paused);
      if (!act.some(c => c.picks)) act[Math.floor(Math.random() * act.length)].picks = true;
      list.replaceChildren(...calls.map(c => c.r));
      say.textContent = slow ? "Too close to 3%, so it drops to one line." : "Dialing three leads.";
      const win = act.filter(c => c.picks).sort((a, b) => a.at - b.at)[0];
      act.filter(c => !c.picks && c.at < win.at).forEach(c => wait(() => setRow(c.r, "No answer", "off"), c.at));
      wait(() => {
        setRow(win.r, "Connected", "live"); answered++;
        let lost = false;
        act.forEach(c => {
          if (c === win || c.at < win.at) return;
          if (c.picks && c.at - win.at < 350) { dropped++; answered++; lost = true; setRow(c.r, "Abandoned", "off"); }
          else setRow(c.r, "Hung up", "off");
        });
        meter();
        say.textContent = lost ? "Two people answered at once, so one call was abandoned." : "First to answer is connected.";
        wait(round, 2600);
      }, win.at);
    }
    function toggle() { on = !on; btn.textContent = on ? "Stop" : "Start dialing"; clear(); if (on) round(); else { idle(); say.textContent = "Stopped."; } }
    idle(); meter();
    return { stop() { if (on) toggle(); } };
  };

  /* ---------- CatScript, small JavaScript version ---------- */
  const KW = ["var", "print", "if", "else", "for", "in", "function", "return", "true", "false", "null", "not"];
  function tokenize(src) {
    const out = [], re = /\s+|\/\/[^\n]*|(\d+)|("[^"\n]*")|([A-Za-z_]\w*)|(==|!=|<=|>=|[-+*\/<>=(){}\[\],:])/y;
    let at = 0;
    while (at < src.length) {
      re.lastIndex = at;
      const m = re.exec(src), ln = src.slice(0, at).split("\n").length;
      if (!m) throw Error(`Line ${ln}: ${src[at]} isn't part of the language`);
      at = re.lastIndex;
      if (m[1]) out.push({ t: "int", v: m[1], ln }); else if (m[2]) out.push({ t: "str", v: m[2], ln });
      else if (m[3]) out.push({ t: KW.includes(m[3]) ? m[3] : "id", v: m[3], ln }); else if (m[4]) out.push({ t: m[4], v: m[4], ln });
    }
    return out;
  }
  function parse(tk) {
    let i = 0;
    const end = { t: "end", v: "the end", ln: tk.length ? tk[tk.length - 1].ln : 1 };
    const peek = () => tk[i] || end, at = (...t) => t.includes(peek().t);
    const need = t => { if (!at(t)) throw Error(`Line ${peek().ln}: expected ${t === "id" ? "a name" : t} but found ${peek().v}`); return tk[i++]; };
    const N = (k, label, kids = [], x = {}) => ({ k, label, kids, ...x });
    const bin = (next, ...ops) => () => { let l = next(); while (at(...ops)) { const o = tk[i++].t; l = N("bin", o, [l, next()]); } return l; };
    const items = close => { const a = []; if (!at(close)) do a.push(expr()); while (at(",") && ++i); need(close); return a; };
    function prim() {
      const t = peek();
      if (at("int")) { i++; return N("lit", t.v, [], { val: +t.v }); }
      if (at("str")) { i++; return N("lit", t.v, [], { val: t.v.slice(1, -1) }); }
      if (at("true", "false", "null")) { i++; return N("lit", t.v, [], { val: { true: true, false: false, null: null }[t.v] }); }
      if (at("[")) { i++; return N("list", "list", items("]")); }
      if (at("(")) { i++; const e = expr(); need(")"); return e; }
      if (at("id")) { i++; if (at("(")) { i++; return N("call", `call ${t.v}`, items(")"), { name: t.v }); } return N("id", t.v, [], { name: t.v }); }
      throw Error(`Line ${t.ln}: expected a value but found ${t.v}`);
    }
    const unary = () => at("not", "-") ? (o => N("un", o, [unary()]))(tk[i++].t) : prim();
    const expr = bin(bin(bin(bin(unary, "*", "/"), "+", "-"), "<", ">", "<=", ">="), "==", "!=");
    const type = () => { if (at(":")) { i++; need("id"); if (at("<")) { i++; need("id"); need(">"); } } };
    const block = () => { need("{"); const a = []; while (!at("}", "end")) a.push(stmt()); need("}"); return a; };
    function stmt() {
      const t = peek();
      if (at("print")) { i++; need("("); const e = expr(); need(")"); return N("print", "print", [e]); }
      if (at("var")) { i++; const n = need("id").v; type(); need("="); return N("var", `var ${n}`, [expr()], { name: n }); }
      if (at("for")) { i++; need("("); const n = need("id").v; need("in"); const e = expr(); need(")"); return N("for", `for ${n}`, [e, N("block", "body", block())], { name: n }); }
      if (at("if")) { i++; need("("); const c = expr(); need(")"); const kids = [c, N("block", "then", block())]; if (at("else")) { i++; kids.push(N("block", "else", at("if") ? [stmt()] : block())); } return N("if", "if", kids); }
      if (at("return")) { i++; return N("return", "return", at("}") ? [] : [expr()]); }
      if (at("function")) { i++; const n = need("id").v, ps = []; need("("); if (!at(")")) do { ps.push(need("id").v); type(); } while (at(",") && ++i); need(")"); type(); return N("fn", `function ${n}(${ps.join(", ")})`, block(), { name: n, ps }); }
      if (at("id")) { if ((tk[i + 1] || end).t === "=") { i += 2; return N("set", `${t.v} =`, [expr()], { name: t.v }); } const e = prim(); if (e.k === "call") return e; }
      throw Error(`Line ${t.ln}: a statement can't start with ${t.v}`);
    }
    const all = []; while (!at("end")) all.push(stmt()); return all;
  }
  function run(prog) {
    const out = [], fns = Object.create(null), RET = Symbol();
    const kid = s => ({ v: Object.create(null), up: s }), root = kid(null);
    let steps = 0, depth = 0;
    const show = v => Array.isArray(v) ? `[${v.map(show).join(", ")}]` : String(v);
    const find = (s, n) => { while (s && !(n in s.v)) s = s.up; if (!s) throw Error(`${n} hasn't been defined`); return s; };
    const nums = (o, ...a) => { if (a.some(q => typeof q !== "number")) throw Error(`${o} only works on numbers`); };
    function ev(n, s) {
      if (++steps > 20000) throw Error("Stopped: the program ran too long");
      const [a, b] = n.kids, o = n.label;
      if (n.k === "lit") return n.val;
      if (n.k === "id") return find(s, n.name).v[n.name];
      if (n.k === "list") return n.kids.map(k => ev(k, s));
      if (n.k === "un") { const q = ev(a, s); if (o === "not") return !q; nums("-", q); return -q; }
      if (n.k === "call") {
        const f = fns[n.name]; if (!f) throw Error(`There is no function called ${n.name}`);
        if (f.ps.length !== n.kids.length) throw Error(`${n.name} needs ${f.ps.length} value${f.ps.length === 1 ? "" : "s"}`);
        const k = kid(root); f.ps.forEach((p, i) => { k.v[p] = ev(n.kids[i], s); });
        if (++depth > 400) throw Error("Stopped: too many nested calls");
        const r = body(f.kids, k); depth--; return r ? r.val : null;
      }
      const x = ev(a, s), y = ev(b, s);
      if (o === "==") return x === y;
      if (o === "!=") return x !== y;
      if (o === "+" && (typeof x === "string" || typeof y === "string")) return show(x) + show(y);
      nums(o, x, y);
      if (o === "/" && !y) throw Error("Can't divide by zero");
      return { "+": x + y, "-": x - y, "*": x * y, "/": Math.trunc(x / y), "<": x < y, ">": x > y, "<=": x <= y, ">=": x >= y }[o];
    }
    function body(list, s) { for (const n of list) { const r = ex(n, s); if (r) return r; } }
    function ex(n, s) {
      if (++steps > 20000) throw Error("Stopped: the program ran too long");
      const [a, b, c] = n.kids;
      if (n.k === "print") out.push(show(ev(a, s)));
      else if (n.k === "var") s.v[n.name] = ev(a, s);
      else if (n.k === "set") { const val = ev(a, s); find(s, n.name).v[n.name] = val; }
      else if (n.k === "return") return { [RET]: true, val: a ? ev(a, s) : null };
      else if (n.k === "if") return ev(a, s) ? body(b.kids, kid(s)) : c && body(c.kids, kid(s));
      else if (n.k === "for") {
        const l = ev(a, s); if (!Array.isArray(l)) throw Error("for needs a list to go through");
        for (const it of l) { const k = kid(s); k.v[n.name] = it; const r = body(b.kids, k); if (r) return r; }
      } else if (n.k === "call") ev(n, s);
    }
    prog.forEach(n => { if (n.k === "fn") fns[n.name] = n; });
    body(prog, root); return out;
  }
  demos.compiler = box => {
    const code = el("textarea", { rows: 8, spellcheck: "false", autocapitalize: "off", "aria-label": "CatScript program", oninput: go });
    code.value = 'function square(n : int) : int {\n  return n * n\n}\n\nfor (n in [1, 2, 3, 4]) {\n  print(n + " squared is " + square(n))\n}';
    const toks = el("div", { class: "tokens", tabindex: 0, role: "region", "aria-label": "Tokens" }), tree = el("pre", { tabindex: 0 }), out = el("pre", { role: "status", tabindex: 0 });
    box.append(el("p", { class: "note", style: "margin-bottom:.6rem" }, "Edit the program and watch each stage change."), code,
      el("div", { class: "stages" }, el("div", {}, el("h4", {}, "Tokens"), toks), el("div", {}, el("h4", {}, "Parse tree"), tree), el("div", {}, el("h4", {}, "Output"), out)));
    const draw = (n, d) => "  ".repeat(d) + n.label + "\n" + n.kids.map(k => draw(k, d + 1)).join("");
    function go() {
      try {
        const t = tokenize(code.value);
        toks.replaceChildren(...t.map(x => el("span", { class: KW.includes(x.t) ? "kw" : /int|str/.test(x.t) ? "lit" : "" }, x.v)));
        const p = parse(t); tree.textContent = p.map(n => draw(n, 0)).join("");
        out.textContent = run(p).join("\n") || "Nothing printed yet"; out.className = "";
      } catch (e) { out.textContent = e.message; out.className = "err"; }
    }
    go();
  };

  /* ---------- DNS sinkhole ---------- */
  demos.pihole = box => {
    const Q = [["news.example", 1], ["ads.banner-net.example", 0], ["mail.example", 1], ["track.pixelcount.example", 0], ["weather.example", 1], ["maps.example", 1], ["popups.adserve.example", 0], ["video.example", 1], ["metrics.tv-home.example", 0], ["school.example", 1]];
    const list = el("ul", { class: "dns" }), count = el("p", { class: "note" });
    let i = 0, blocked = 0, total = 0, block = true, t;
    const btn = el("button", { class: "btn", onclick() { block = !block; btn.textContent = block ? "Turn blocking off" : "Turn blocking on"; add(); } }, "Turn blocking off");
    function add() {
      const [q, ok] = Q[i++ % Q.length], no = !ok && block; total++; if (no) blocked++;
      list.prepend(el("li", { class: no ? "no" : "" }, el("span", { class: "q" }, q), el("span", { class: "state" }, no ? "Blocked" : ok ? "Allowed" : "Ad loaded")));
      while (list.children.length > 9) list.lastChild.remove();
      count.textContent = `${blocked} of ${total} lookups blocked. Sample addresses.`;
    }
    for (let k = 0; k < 7; k++) add();
    box.append(list, el("div", { class: "bar" }, btn, count));
    return { start() { clearInterval(t); if (!calm()) t = setInterval(add, 1100); }, stop() { clearInterval(t); } };
  };

  /* ---------- Rover ---------- */
  demos.rover = box => {
    const y = x => 215 - 24 * Math.sin(x / 62) - 13 * Math.sin(x / 27 + 1);
    let d = "M0 " + y(0); for (let x = 4; x <= 640; x += 4) d += ` L${x} ${y(x).toFixed(1)}`;
    const body = svg("g", {}, svg("path", { d: "M34 -44 V-80 M26 -80 H46", ...line(4) }), svg("path", { d: "M-52 -16 H52 L44 -44 H-44Z", fill: YEL, stroke: INK, "stroke-width": 3, "stroke-linejoin": "round" }),
      svg("rect", { x: -26, y: -58, width: 40, height: 14, fill: PET, stroke: INK, "stroke-width": 3 }), svg("path", { d: "M-38 0 V-18 M38 0 V-18", ...line(6) }));
    const wheel = () => { const g = svg("g", {}, svg("circle", { r: 20, fill: INK }), svg("circle", { r: 11, fill: PAPER })); for (let k = 0; k < 3; k++) g.append(svg("line", { x1: -11, x2: 11, y1: 0, y2: 0, ...line(3), transform: `rotate(${k * 60})` })); return g; };
    const a = wheel(), b = wheel();
    const s = svg("svg", { viewBox: "0 0 640 300", role: "img", "aria-label": "Drawing of a rover driving over uneven ground" }, svg("path", { d: d + " V300 H0Z", fill: PET }), body, a, b);
    let x = 170, want = 170, raf = 0;
    const seat = q => { let m = 999; for (let k = -18; k <= 18; k += 3) m = Math.min(m, y(q + k) - Math.sqrt(400 - k * k)); return m; };
    function draw() {
      const x1 = x - 38, x2 = x + 38, y1 = seat(x1), y2 = seat(x2), rot = x / 20 * 57.3;
      a.setAttribute("transform", `translate(${x1} ${y1}) rotate(${rot})`); b.setAttribute("transform", `translate(${x2} ${y2}) rotate(${rot})`);
      body.setAttribute("transform", `translate(${x} ${(y1 + y2) / 2}) rotate(${Math.atan2(y2 - y1, 76) * 57.3})`);
    }
    function step() { x += (want - x) * .09; draw(); raf = Math.abs(want - x) > .3 ? requestAnimationFrame(step) : 0; }
    const input = el("input", { type: "range", min: 70, max: 570, value: 170, oninput() { want = +input.value; if (calm()) { x = want; draw(); } else if (!raf) raf = requestAnimationFrame(step); } });
    draw(); box.append(s, el("div", { class: "bar" }, el("label", {}, "Drive", input)));
  };

  /* ---------- Water level ---------- */
  demos.water = box => {
    const top = 40, bot = 260, mark = 92;
    const text = (x, y, size, anchor, t = "") => { const n = svg("text", { x, y, "text-anchor": anchor, "font-size": size }); n.textContent = t; return n; };
    const water = svg("path", { fill: "#2F8FA8" }), lamp = svg("circle", { cx: 455, cy: 105, r: 20, stroke: INK, "stroke-width": 3 }), msg = text(455, 160, 18, "middle"), sub = text(455, 184, 16, "middle");
    const s = svg("svg", { viewBox: "0 0 640 300", role: "img", "aria-label": "Drawing of a tank with a level sensor and a trigger light" },
      water, svg("path", { d: `M130 ${top - 10} V${bot} H330 V${top - 10}`, ...line(4) }), svg("path", { d: `M100 ${mark} H330`, ...line(2.5), "stroke-dasharray": "7 7" }), text(92, mark + 6, 16, "end", "Set point"),
      svg("path", { d: `M230 14 V${mark} M230 14 H455 V60`, ...line(3) }), svg("rect", { x: 222, y: mark - 10, width: 16, height: 20, fill: YEL, stroke: INK, "stroke-width": 3 }),
      svg("rect", { x: 375, y: 60, width: 160, height: 145, fill: PAPER, stroke: INK, "stroke-width": 3 }), lamp, msg, sub);
    const input = el("input", { type: "range", min: 0, max: 100, value: 45, oninput: draw });
    function draw() {
      const y = bot - (bot - top) * input.value / 100, hit = y <= mark;
      water.setAttribute("d", `M132 ${y} q24.5 -6 49 0 t49 0 t49 0 t49 0 V${bot - 2} H132Z`);
      lamp.setAttribute("fill", hit ? YEL : "#fff"); msg.textContent = hit ? "Triggered" : "Watching"; sub.textContent = `Level ${input.value}%`;
    }
    box.append(s, el("div", { class: "bar" }, el("label", {}, "Water level", input))); draw();
  };

  /* ---------- 3D printer ---------- */
  demos.printer = box => {
    const N = 36, g = svg("g"), nozzle = svg("g", {}, svg("path", { d: "M0 -52 V-300", ...line(3) }), svg("path", { d: "M-22 -52 H22 V-22 L6 -4 H-6 L-22 -22Z", fill: YEL, stroke: INK, "stroke-width": 3, "stroke-linejoin": "round" }));
    const rows = Array.from({ length: N }, (_, k) => {
      const f = k / (N - 1), hw = 58 + 34 * Math.sin(f * 4.4 + .5) * (1 - f * .35), y = 262 - k * 5;
      const r = svg("rect", { x: 320 - hw, y: y - 5, width: hw * 2, height: 4.4, rx: 2.2, fill: k % 2 ? PET : "#1B6577" }); g.append(r); return { r, y, hw };
    });
    const s = svg("svg", { viewBox: "0 0 640 300", role: "img", "aria-label": "Drawing of a 3D printer building a vase layer by layer" }, g, nozzle, svg("path", { d: "M170 265 H470", ...line(6) }), svg("path", { d: "M190 268 V292 M450 268 V292", ...line(4) }));
    const n = el("p", { class: "note" }), input = el("input", { type: "range", min: 1, max: N, value: 22, oninput: draw });
    function draw() {
      const v = +input.value; rows.forEach((q, k) => q.r.setAttribute("visibility", k < v ? "visible" : "hidden"));
      const q = rows[v - 1]; nozzle.setAttribute("transform", `translate(${320 + (v % 2 ? 1 : -1) * q.hw * .8} ${q.y - 4})`); n.textContent = `Layer ${v} of ${N}`;
    }
    box.append(s, el("div", { class: "bar" }, el("label", {}, "Print", input), n)); draw();
  };

  /* ---------- Image over a socket ---------- */
  demos.packets = box => {
    const C = 24, R = 12, TOTAL = 24, cells = [], s = svg("svg", { viewBox: "0 0 640 240", role: "img", "aria-label": "A picture of a mountain arriving in small pieces from server to client" });
    const color = (x, y) => { const m = 3 + Math.abs(x - 9) * .75, k = 5 + Math.abs(x - 18) * .8; if ((x - 20) ** 2 + (y - 2) ** 2 < 3) return YEL; if (y >= m) return y < m + 2 ? "#fff" : PET; if (y >= k) return "#1B6577"; return "#A9D0DA"; };
    for (const side of [0, 1]) {
      const t = svg("text", { x: side * 350, y: 22, "font-size": 17 }); t.textContent = side ? "Client" : "Server";
      s.append(t, svg("rect", { x: side * 350, y: 36, width: 288, height: 144, fill: PAPER }));
      for (let y = 0; y < R; y++) for (let x = 0; x < C; x++) { const c = svg("rect", { x: side * 350 + x * 12, y: 36 + y * 12, width: 12, height: 12, fill: color(x, y), "shape-rendering": "crispEdges" }); s.append(c); if (side) cells.push(c); }
    }
    const dot = svg("rect", { x: -9, y: -9, width: 18, height: 18, fill: YEL, stroke: INK, "stroke-width": 3, visibility: "hidden" });
    s.append(svg("path", { d: "M144 180 V222 H494 V180", ...line(3) }), dot);
    let raf = 0; const per = cells.length / TOTAL;
    const say = el("p", { class: "note", role: "status" }, "Press send to move the picture across."), btn = el("button", { class: "btn solid", onclick: send }, "Send the image");
    const put = n => cells.forEach((c, i) => c.setAttribute("visibility", i < n * per ? "visible" : "hidden"));
    function done() { put(TOTAL); dot.setAttribute("visibility", "hidden"); say.textContent = "Image received."; btn.textContent = "Send it again"; }
    function send() {
      cancelAnimationFrame(raf); if (calm()) return done();
      put(0); const t0 = performance.now(); say.textContent = "Sending, one piece at a time."; dot.setAttribute("visibility", "visible");
      (function step(t) {
        const p = Math.max(0, t - t0) / 170; if (p >= TOTAL) return done(); put(Math.floor(p));
        const f = (p % 1) * 434, [x, y] = f < 42 ? [144, 180 + f] : f < 392 ? [102 + f, 222] : [494, 614 - f];
        dot.setAttribute("transform", `translate(${x} ${y})`); raf = requestAnimationFrame(step);
      })(t0);
    }
    put(9); box.append(s, el("div", { class: "bar" }, btn, say));
    return { stop() { cancelAnimationFrame(raf); } };
  };

  window.Site = { el, svg, demos, hero, catscript: { tokenize, parse, run } };
})();
