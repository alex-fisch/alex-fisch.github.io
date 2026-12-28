/* The editor behind edit.html. It loads content.json, shows it as a form with a live
   preview, and saves it back to GitHub (or as a download). */
(async function () {
  const { el, demos } = window.Site;
  const $ = id => document.getElementById(id);
  const form = $("form"), view = $("view"), status = $("status");
  const DEMOS = [["", "None"], ["sphere", "Rolling robot"], ["compiler", "CatScript compiler"], ["pihole", "Ad blocker"], ["rover", "Rover"], ["water", "Water tank"], ["printer", "3D printer"], ["packets", "Image transfer"], ["dialer", "Dialer"]].filter(d => !d[0] || demos[d[0]]);

  // What each part of the form looks like: [key, label, type, help]
  const PROJECT = [["title", "Title"], ["summary", "One-line summary"], ["details", "Details", "long"], ["kind", "Type", "text", "Becomes a filter button, such as Software or Hardware."],
    ["skills", "Skills used", "commas", "Separate with commas. Spell them the same as in the Skills section to link them up."],
    ["image", "Photo", "image"], ["imageAlt", "Photo description", "text", "For people who can't see the photo."], ["link", "Link", "text"], ["linkLabel", "Link text"], ["demo", "Interactive demo", "demo"]];
  const SECTIONS = [
    ["projects", "Projects", { list: PROJECT, name: "project", title: "title" }],
    ["site", "Intro and contact", { fields: [["name", "Name"], ["headline", "Headline", "long"], ["intro", "Intro", "long"], ["photo", "Headshot", "image"], ["email", "Email"], ["github", "GitHub link"], ["linkedin", "LinkedIn link"], ["resume", "Résumé link", "text", "Upload a PDF to the images folder on GitHub, then enter images/your-file.pdf."]] }],
    ["business", "Business", { fields: [["name", "Name"], ["tagline", "Tagline", "long"], ["body", "Description", "long"], ["points", "Features", "lines", "One per line."], ["stack", "Built with", "commas"], ["link", "Link"], ["linkLabel", "Link text"], ["app", "Demo page", "text", "The working app shown in this section. Leave empty to show the small interactive demo instead."], ["appImage", "Demo cover picture", "image"], ["demo", "Small interactive demo", "demo"]] }],
    ["skills", "Skills", { list: [["group", "Group name"], ["items", "Skills", "commas"]], name: "group", title: "group" }],
    ["education", "Education", { fields: [["degree", "Degree"], ["school", "School"], ["dates", "Dates"], ["courses", "Courses", "lines", "One per line."], ["certification", "Certifications"]] }],
    ["experience", "Experience", { list: [["role", "Role"], ["place", "Company"], ["dates", "Dates"], ["note", "What you did", "long"]], name: "job", title: "role" }],
    ["hobbies", "Hobbies", { flat: true }]
  ];

  const onPages = location.hostname.endsWith(".github.io");
  // Where the site lives on GitHub. If you move it to its own repository, set FOLDER to "".
  const REPO = "alex-fisch/alex-fisch.github.io", FOLDER = "portfolio/";
  $("repo").value = REPO;

  let data, sha = null, dirty = false, pending = {}, timer;   // pending: new photos, path -> data URL
  const api = (file, opt = {}) => fetch(`https://api.github.com/repos/${$("repo").value.trim()}/contents/${FOLDER}${file}`, { cache: "no-store", ...opt, headers: { Accept: "application/vnd.github+json", ...opt.headers } });
  const decode = b => new TextDecoder().decode(Uint8Array.from(atob(b.replace(/\s/g, "")), c => c.charCodeAt(0)));
  const encode = t => { let s = ""; new TextEncoder().encode(t).forEach(c => { s += String.fromCharCode(c); }); return btoa(s); };
  const text = () => JSON.stringify(data, null, 2) + "\n";

  function say(t, bad) { status.textContent = t; status.className = bad ? "bad" : ""; }
  function changed() { dirty = true; say("Unpublished changes"); clearTimeout(timer); timer = setTimeout(push, 350); }
  function push() { view.contentWindow?.postMessage({ type: "content", content: data, images: pending }, location.origin); }

  function field(obj, [key, label, type = "text", help], after) {
    const put = v => { obj[key] = v; changed(); after && after(); };
    if (type === "image") return imageField(obj, key, label, put);
    let box;
    const v = obj[key];
    if (type === "demo") box = el("select", { onchange: () => put(box.value) }, DEMOS.map(([id, t]) => el("option", { value: id, selected: id === (v || "") }, t)));
    else if (type === "long" || type === "lines") box = el("textarea", { rows: type === "lines" ? 6 : 4, oninput: () => put(type === "lines" ? split(box.value, "\n") : box.value) });
    else box = el("input", { oninput: () => put(type === "commas" ? split(box.value, ",") : box.value) });
    if (type !== "demo") box.value = Array.isArray(v) ? v.join(type === "lines" ? "\n" : ", ") : v || "";
    return el("label", {}, label, box, help && el("small", {}, help));
  }
  const split = (t, by) => t.split(by).map(x => x.trim()).filter(Boolean);

  function imageField(obj, key, label, put) {
    const wrap = el("div");
    function draw() {
      const src = pending[obj[key]] || obj[key];
      const pick = el("input", { type: "file", accept: "image/*", async onchange() {
        const f = pick.files[0]; if (!f) return;
        try {
          const bmp = await createImageBitmap(f), k = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
          const cv = el("canvas", { width: Math.round(bmp.width * k), height: Math.round(bmp.height * k) }), g = cv.getContext("2d");
          g.fillStyle = "#fff"; g.fillRect(0, 0, cv.width, cv.height); g.drawImage(bmp, 0, 0, cv.width, cv.height);
          const base = f.name.replace(/\.[^.]*$/, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "photo";
          const path = `images/${base}-${Date.now().toString(36)}.jpg`;
          pending[path] = cv.toDataURL("image/jpeg", .85); put(path); draw();
        } catch { say("That photo couldn't be read. Try a JPG or PNG.", true); }
      } });
      wrap.replaceChildren(el("label", {}, label, src && el("img", { class: "thumb", src, alt: "" }), pick, el("small", {}, "Resized for the web, with location data removed.")),
        obj[key] ? el("button", { class: "btn", type: "button", style: "margin-top:.5rem", onclick() { put(""); draw(); } }, "Remove photo") : "");
    }
    draw(); return wrap;
  }

  function listEditor(box, key, conf, openAt) {
    const arr = data[key] = data[key] || [];
    const redo = i => { changed(); listEditor(box, key, conf, i); };
    box.replaceChildren(
      el("div", { class: "tools", style: "padding-bottom:.75rem" }, el("button", { class: "btn solid", type: "button", onclick() {
        arr.unshift(Object.fromEntries(conf.list.map(f => [f[0], ["commas", "lines"].includes(f[2]) ? [] : ""]))); arr[0][conf.title] = `New ${conf.name}`; redo(0);
      } }, `Add ${conf.name}`)),
      ...arr.map((it, i) => {
        const sum = el("summary", {}, it[conf.title] || "Untitled");
        const move = d => { [arr[i], arr[i + d]] = [arr[i + d], arr[i]]; redo(i + d); };
        const del = el("button", { class: "btn", type: "button", onclick() { if (del.dataset.sure) { arr.splice(i, 1); redo(-1); } else { del.dataset.sure = 1; del.textContent = "Press again to delete"; } } }, "Delete");
        return el("details", { open: i === openAt }, sum, el("div", { class: "fields" },
          conf.list.map(f => field(it, f, f[0] === conf.title && (() => { sum.textContent = it[conf.title] || "Untitled"; }))),
          el("div", { class: "tools" }, i > 0 && el("button", { class: "btn", type: "button", onclick: () => move(-1) }, "Move up"), i < arr.length - 1 && el("button", { class: "btn", type: "button", onclick: () => move(1) }, "Move down"), del)));
      }));
  }

  function build() {
    form.replaceChildren(...SECTIONS.map(([key, title, conf], n) => {
      const box = el("div", { class: conf.list ? "" : "fields" });
      if (conf.list) listEditor(box, key, conf);
      else if (conf.flat) box.append(field(data, [key, title, "commas", "Separate with commas."]));
      else { data[key] = data[key] || {}; box.append(...conf.fields.map(f => field(data[key], f))); }
      return el("details", { open: n === 0 }, el("summary", {}, title), box);
    }));
  }

  async function load() {
    if (onPages) try {                                  // newest saved copy, even before Pages has rebuilt
      const r = await api("content.json");
      if (r.ok) { const j = await r.json(); sha = j.sha; return JSON.parse(decode(j.content)); }
    } catch { /* fall back to the published copy */ }
    return (await fetch("content.json", { cache: "no-store" })).json();
  }

  async function publish(token) {
    const auth = { Authorization: `Bearer ${token}` };
    const fail = async r => {
      const why = { 401: "GitHub didn't accept that token. Check that you copied all of it and that it hasn't expired.", 403: "That token isn't allowed to change this repository. Give it Contents: Read and write.", 404: "GitHub can't find that repository with this token. Check the name and the token's repository access.", 409: "The site was changed somewhere else after you opened this page. Use Download files to keep your edits, then reload.", 422: "GitHub refused the change. Reload this page and try again." };
      throw Error(why[r.status] || `GitHub returned an error (${r.status}). Try again in a minute.`);
    };
    const put = (path, content, message, old) => api(path, { method: "PUT", headers: { ...auth, "Content-Type": "application/json" }, body: JSON.stringify({ message, content, ...(old ? { sha: old } : {}) }) });
    if (!sha) {
      const r = await api("content.json", { headers: auth });
      if (r.ok) sha = (await r.json()).sha; else if (r.status !== 404) await fail(r);
    }
    const body = text();
    for (const [path, url] of Object.entries(pending)) {
      if (!body.includes(JSON.stringify(path))) continue;
      const r = await put(path, url.split(",")[1], `Add ${path}`);
      if (!r.ok && r.status !== 422) await fail(r);     // 422 here means an earlier try already added it
    }
    const r = await put("content.json", encode(body), "Update portfolio content", sha);
    if (!r.ok) await fail(r);
    sha = (await r.json()).content.sha;
    return body;
  }

  $("open").onclick = () => { $("pmsg").textContent = ""; $("publish").showModal(); };
  $("cancel").onclick = () => $("publish").close();
  $("pform").onsubmit = async e => {
    e.preventDefault();
    const go = $("go"), msg = $("pmsg"); go.disabled = true; go.textContent = "Publishing"; msg.textContent = "";
    try {
      const sent = await publish($("token").value.trim());
      dirty = text() !== sent;
      $("publish").close(); say("Published. The live site updates in a minute or two.");
    } catch (err) { msg.className = "bad"; msg.textContent = err instanceof TypeError ? "Couldn't reach GitHub. Check your connection and try again." : err.message; }
    go.disabled = false; go.textContent = "Publish changes";
  };
  $("download").onclick = () => {
    const save = (href, name) => el("a", { href, download: name }).click();
    save(URL.createObjectURL(new Blob([text()], { type: "application/json" })), "content.json");
    Object.entries(pending).filter(([p]) => text().includes(JSON.stringify(p))).forEach(([p, u]) => save(u, p.split("/").pop()));
  };
  addEventListener("beforeunload", e => { if (dirty) e.preventDefault(); });
  addEventListener("message", e => { if (e.source === view.contentWindow && e.origin === location.origin && e.data?.type === "ready") push(); });

  try { data = await load(); } catch { say("content.json couldn't be loaded. Check it for a missing comma or quote.", true); return; }
  build(); say("Up to date"); view.src = "index.html?preview";
})();
