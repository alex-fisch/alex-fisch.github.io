/* Builds the page from content.json. You shouldn't need to edit this file to change content. */
(async function () {
  const { el, demos, hero } = window.Site;
  const app = document.getElementById("app");
  const preview = new URLSearchParams(location.search).has("preview");
  const list = a => (Array.isArray(a) ? a : []).filter(Boolean);
  const safe = u => { try { return ["http:", "https:", "mailto:"].includes(new URL(u, location.href).protocol) ? u : null; } catch { return null; } };
  let live = [];

  function demo(name) {
    const make = Object.hasOwn(demos, name) && demos[name];
    if (!make) return null;
    const box = el("div", { class: "demo" }), api = make(box) || {};
    live.push(api);
    return { box, api };
  }

  /* A window that runs a full app page. It loads only when someone starts it. */
  function appWindow(page, b) {
    const WIDE = 1360, HIGH = 850, small = matchMedia("(max-width: 860px)");
    const screen = el("div", { class: "screen" });
    const start = el("a", { class: "start", href: page, onclick(e) {
      if (small.matches || e.metaKey || e.ctrlKey) return;      // phones get the full page
      e.preventDefault();
      const frame = el("iframe", { src: page, title: `${b.name} demo`, width: WIDE, height: HIGH });
      const fit = () => { frame.style.transform = `scale(${screen.clientWidth / WIDE})`; };
      screen.replaceChildren(frame); fit(); new ResizeObserver(fit).observe(screen); frame.focus();
    } }, b.appImage && el("img", { src: b.appImage, alt: `${b.name} home screen`, width: WIDE, height: HIGH, loading: "lazy" }), el("span", { class: "btn go" }, "Try the demo"));
    screen.append(start);
    return el("figure", { class: "app" }, screen, el("figcaption", {}, el("span", {}, "The real app running on made-up data. Start the auto-dialer, close a sale, answer a text."), el("a", { href: page, target: "_blank", rel: "noopener" }, "Open it full screen")));
  }

  function render(c, images = {}) {
    live.forEach(d => d.stop && d.stop()); live = [];
    const s = c.site || {}, b = c.business, projects = list(c.projects), ed = c.education;
    const src = p => images[p] || safe(p);
    let filter = "All"; const openers = [];

    /* Opening */
    const hint = el("p", { class: "hint" }, "Move your pointer or tap. The shell rolls and the inside stays level.");
    const stage = el("div", { class: "stage", tabindex: 0, role: "group", "aria-label": "Rolling robot. Use the left and right arrow keys to move it." }, hint);
    const top = el("header", { class: "hero" },
      el("nav", { "aria-label": "Main" }, ["Projects:work", "Skills:skills", "Background:background", "Contact:contact"].map(x => { const [t, id] = x.split(":"); return el("a", { href: "#" + id }, t); })),
      el("div", { class: "hero-text" }, el("h1", {}, s.name),
        el("div", { class: "hello" }, s.photo && el("img", { src: src(s.photo), alt: `Portrait of ${s.name}`, width: 216, height: 216 }),
          el("div", {}, el("p", { class: "headline" }, s.headline), el("p", { class: "intro" }, s.intro)))),
      stage);

    /* Business */
    let biz = null;
    if (b && b.name) {
      const page = b.app && safe(b.app), d = page ? null : demo(b.demo);
      const points = el("ul", { class: "points" }, list(b.points).map(p => el("li", {}, p)));
      biz = el("section", { class: "business wrap", id: "business", tabindex: -1 }, el("h2", {}, b.name), el("p", { class: "tagline" }, b.tagline),
        page && appWindow(page, { ...b, appImage: b.appImage && src(b.appImage) }),
        el("div", { class: "cols" },
          el("div", {}, el("p", { class: "body" }, b.body), !page && points,
            list(b.stack).length > 0 && el("p", { class: "stack" }, "Built with " + list(b.stack).join(", ")),
            b.link && el("a", { class: "btn", href: safe(b.link) }, b.linkLabel || "Visit site")),
          page ? points : d && d.box));
    }

    /* Projects */
    const holder = el("div", { class: "projects" }), filters = el("div", { class: "filters", role: "group", "aria-label": "Filter projects" });
    projects.forEach((p, i) => {
      let d = null, built = false;
      const pic = p.image && el("img", { src: src(p.image), alt: p.imageAlt || p.title, loading: "lazy" });
      const side = el("div", {}, pic), hasDemo = Object.hasOwn(demos, p.demo);
      const body = el("div", { class: "inner" + (pic || hasDemo ? "" : " plain") },
        el("div", {}, el("p", {}, p.details), list(p.skills).length > 0 && el("p", { class: "uses" }, "Used " + list(p.skills).join(", ")),
          p.link && el("a", { class: "btn", href: safe(p.link) }, p.linkLabel || "See more")), (pic || hasDemo) && side);
      const panel = el("div", { class: "panel", id: "p" + i }, el("div", {}, body));
      const btn = el("button", { class: "row", "aria-expanded": "false", "aria-controls": "p" + i, onclick: () => set(!isOpen()) },
        el("span", { class: "title" }, p.title), el("span", { class: "sum" }, p.summary), el("span", { class: "cross" }));
      const isOpen = () => btn.getAttribute("aria-expanded") === "true";
      function set(on) {
        if (on && !built && hasDemo) { d = demo(p.demo); side.append(d.box); built = true; }
        btn.setAttribute("aria-expanded", on); panel.classList.toggle("open", on);
        if (d) on ? d.api.start && d.api.start() : d.api.stop && d.api.stop();
      }
      openers.push({ p, set, node: el("article", { class: "project" }, el("h3", {}, btn), panel) });
    });
    const kinds = ["All", ...new Set(projects.map(p => p.kind).filter(Boolean))];
    const matches = p => filter === "All" || p.kind === filter || list(p.skills).includes(filter);
    function show(f, openFirst) {
      filter = f;
      filters.replaceChildren(...kinds.concat(kinds.includes(f) ? [] : [f]).map(k => el("button", { "aria-pressed": String(k === f), onclick() { show(k); [...filters.children].find(x => x.textContent === k)?.focus(); } }, k)));
      const hits = openers.filter(o => matches(o.p));
      openers.filter(o => !hits.includes(o)).forEach(o => o.set(false));
      holder.replaceChildren(...hits.map(o => o.node));
      if (openFirst && hits[0]) hits[0].set(true);
    }
    const work = el("section", { class: "wrap", id: "work" }, el("div", { class: "work-head" }, el("h2", {}, "Projects"), filters), holder);

    /* Skills */
    const used = new Set(projects.flatMap(p => list(p.skills)));
    const skills = el("section", { class: "skills wrap", id: "skills" }, el("h2", {}, "Skills"),
      el("p", { class: "lead" }, "Pick an underlined skill to see where I used it."),
      el("dl", { class: "skill-grid" }, list(c.skills).map(g => el("div", {}, el("dt", {}, g.group), el("dd", {}, el("ul", {}, list(g.items).map(k =>
        el("li", {}, used.has(k) ? el("button", { onclick() { show(k, true); work.scrollIntoView(); filters.querySelector("[aria-pressed=true]").focus({ preventScroll: true }); } }, k)
          : biz && list(b.stack).includes(k) ? el("button", { onclick() { biz.scrollIntoView(); biz.focus({ preventScroll: true }); } }, k) : k))))))));

    /* Background */
    const back = el("section", { class: "back wrap", id: "background" },
      ed && el("div", {}, el("h2", {}, "Education"), el("p", { class: "big" }, ed.degree), el("p", {}, ed.school), el("p", { class: "quiet" }, ed.dates),
        el("ul", { class: "courses" }, list(ed.courses).map(x => el("li", {}, x))), el("p", {}, ed.certification)),
      list(c.experience).length > 0 && el("div", {}, el("h2", {}, "Experience"), el("ul", { class: "jobs" }, list(c.experience).map(j =>
        el("li", {}, el("b", {}, j.role), el("span", { class: "quiet" }, j.dates), el("p", {}, j.place), j.note && el("p", { class: "quiet" }, j.note))))),
      list(c.hobbies).length > 0 && el("div", { class: "fun" }, el("h2", {}, "Outside of work"), el("p", { class: "big" }, list(c.hobbies).join(", "))));

    /* Contact */
    const foot = el("footer", { class: "wrap", id: "contact" }, el("h2", {}, "Let's talk"),
      s.email && el("div", {}, el("a", { class: "mail", href: "mailto:" + s.email }, s.email)),
      el("ul", {}, [["GitHub", s.github], ["LinkedIn", s.linkedin], ["Résumé", s.resume]].filter(x => x[1]).map(([t, u]) => el("li", {}, el("a", { href: safe(u) }, t)))));

    app.replaceChildren(top, el("main", {}, biz || "", work, skills, back), foot);
    show("All", true);
    hero(stage, hint);
  }

  if (preview) {
    addEventListener("message", e => {
      if (e.source !== parent || e.origin !== location.origin || !e.data || e.data.type !== "content") return;
      const y = scrollY; render(e.data.content, e.data.images); scrollTo({ top: y, behavior: "instant" });
    });
    parent.postMessage({ type: "ready" }, location.origin);
    return;
  }
  try {
    const inline = document.getElementById("content");
    render(inline ? JSON.parse(inline.textContent) : await (await fetch("content.json", { cache: "no-cache" })).json());
    if (location.hash) document.querySelector(location.hash.replace(/[^#\w-]/g, ""))?.scrollIntoView();
  } catch (err) {
    console.error(err);
    app.append(el("p", { style: "padding:2rem;max-width:60ch" }, "The page content couldn't be loaded. If you just edited content.json, check it for a missing comma or quote. If you opened this file straight from your computer, it needs to run from a web server or GitHub Pages."));
  }
})();
