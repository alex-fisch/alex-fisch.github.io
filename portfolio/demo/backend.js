/* Stand-in for the DialLinePlus server. The demo screens are the real app; this answers their
   requests from made-up data held in this browser tab. Nothing is sent, dialed or saved. */
(function () {
  const OFF = "That’s switched off in the demo.";
  const now = () => Date.now(), iso = (t = now()) => new Date(t).toISOString(), sql = (t = now()) => iso(t).replace("T", " ").slice(0, 19);
  const ts = s => (s ? Date.parse(/T|Z/.test(s) ? s : s.replace(" ", "T") + "Z") : NaN);
  const r2 = n => Math.round(Number(n || 0) * 100) / 100, pad = n => String(n).padStart(2, "0");
  const ymd = (d = new Date()) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const bad = (error, status = 400) => Object.assign(new Error(error), { status });
  const DEAD = ["declined", "cancelled", "lapsed", "chargeback"];
  let D, F, ME, seq = 100000;
  const id = () => ++seq;

  // Slide every recorded time forward so the data always looks current.
  function shift(text, delta) {
    const days = Math.round(delta / 864e5);
    return JSON.parse(text
      .replace(/"(\d{4}-\d\d-\d\d) (\d\d:\d\d:\d\d)"/g, (m, a, b) => `"${sql(Date.parse(`${a}T${b}Z`) + delta)}"`)
      .replace(/"(\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?Z)"/g, (m, a) => `"${iso(Date.parse(a) + delta)}"`)
      .replace(/"(day|effective_date|draft_date)":"(\d{4}-\d\d-\d\d)"/g, (m, k, a) => `"${k}":"${iso(Date.parse(a) + days * 864e5).slice(0, 10)}"`));
  }
  const ready = window.realFetch("data.json").then(r => { if (!r.ok) throw Error("data"); return r.text(); }).then(t => {
    const d = shift(t, now() - Number(/"t0":(\d+)/.exec(t)[1])); D = d.t; F = d.f; ME = F["/me"].user;
    for (const l of D.leads) { l.attempts = l.attempts || 0; l.sms_unread = l.sms_unread || 0; l.sms_opt_out = l.sms_opt_out || 0; }
  });

  // ---------- small helpers over the tables ----------
  const by = (t, i) => D[t].find(x => x.id === Number(i));
  const lead = i => { const l = by("leads", i); if (!l) throw bad("Lead not found", 404); return l; };
  const mine = t => D[t].filter(x => x.user_id === ME.id);
  const nameOf = l => `${l.first_name || ""} ${l.last_name || ""}`.trim();
  const count = (a, f) => a.reduce((o, x) => { const k = f(x); if (k) o[k] = (o[k] || 0) + 1; return o; }, {});
  const phoneOf = v => { const d = String(v || "").replace(/\D/g, "").replace(/^1(?=\d{10}$)/, ""); return d.length === 10 ? "+1" + d : String(v || "").trim() || null; };
  const emit = (type, data = {}) => streams.forEach(s => s.send(type, data));
  const note = (l, body) => D.lead_notes.push({ id: id(), lead_id: l.id, user_id: ME.id, body, created_at: sql() });
  const TZ = { MT: "America/Denver", CO: "America/Denver", WY: "America/Denver", ID: "America/Boise", AZ: "America/Phoenix", TX: "America/Chicago", OK: "America/Chicago", TN: "America/Chicago" };
  const hour = st => (TZ[st] ? Number(new Intl.DateTimeFormat("en-US", { timeZone: TZ[st], hour: "numeric", hourCycle: "h23" }).format(new Date())) % 24 : null);
  const safe = l => ({ ...l, ssn_masked: "", routing_masked: "", account_masked: "", card_masked: "", card_exp_masked: "", cvc_masked: "", health: JSON.parse(l.health_json || "[]"), declined: JSON.parse(l.declined_json || "[]"), phone_valid: /^\+1\d{10}$/.test(l.phone || ""), local_hour: hour(l.state) });
  const LABEL = { new: "New", no_answer: "No answer", contacted: "Contacted", callback: "Callback", quoted: "Quoted", app_submitted: "App submitted", sold: "Sold", not_interested: "Not interested", uw_declined: "Declined (UW)", bad_number: "Bad number", recruit: "Recruit", dnc: "Do not call" };
  const disp = () => D.dispositions.map(r => ({ id: r.id, code: r.code, label: r.label, status: r.status, needsCallback: !!r.needs_callback, needsPolicy: !!r.needs_policy, tone: r.tone, icon: r.icon, sort: r.sort, active: true, builtin: true, visibility: "all", sequenceId: null }));

  // ---------- best fit ----------
  const RANK = { level: [1, "Level / Immediate"], graded: [2, "Graded / Modified"], gi: [3, "Guaranteed Issue"], review: [4, "Needs review (no rule set)"], decline: [9, "Likely decline"] };
  function fit(l, faceIn) {
    const checked = JSON.parse(l.health_json || "[]").map(Number), out = JSON.parse(l.declined_json || "[]").map(Number), face = Number(faceIn || l.coverage_amount || 0);
    let age = null; if (l.dob) { const b = new Date(l.dob + "T00:00:00"), n = new Date(); age = n.getFullYear() - b.getFullYear() - (n < new Date(n.getFullYear(), b.getMonth(), b.getDate()) ? 1 : 0); }
    const bmi = l.height_in && l.weight_lb ? Math.round(7030 * l.weight_lb / l.height_in ** 2) / 10 : null;
    const results = D.products.map(p => {
      let o = p.base_outcome; const reasons = [], el = [], car = by("carriers", p.carrier_id);
      for (const c of checked) { const x = D.uw_rules.find(r => r.product_id === p.id && r.condition_id === c)?.outcome || "review"; if (RANK[x][0] > 1) reasons.push({ condition: by("conditions", c)?.question, outcome: x, note: null }); if (RANK[x][0] >= RANK[o][0]) o = x; }
      if (age != null && age < p.min_age) el.push(`Min issue age ${p.min_age}`);
      if (age != null && age > p.max_age) el.push(`Max issue age ${p.max_age}`);
      if (face && face < p.min_face) el.push(`Min face $${p.min_face.toLocaleString()}`);
      if (face && face > p.max_face) el.push(`Max face $${p.max_face.toLocaleString()}`);
      if (bmi && p.max_bmi && bmi > p.max_bmi) el.push(`BMI ${bmi} over max ${p.max_bmi}`);
      const dec = out.includes(p.id);
      return { product_id: p.id, carrier_id: car.id, carrier_name: car.name, product_name: p.name, type: p.type, eapp_url: null, is_sample: false, outcome: o, outcome_label: RANK[o][1], rank: RANK[o][0], reasons, eligibility: el, eligible: !el.length && o !== "decline" && !dec, declined_by_carrier: dec };
    }).sort((a, b) => b.eligible - a.eligible || a.rank - b.rank || a.carrier_name.localeCompare(b.carrier_name));
    return { age, bmi, face, checked, results };
  }

  // ---------- policies, commission, overrides, debt ----------
  const compRate = (cp, level) => { const t = JSON.parse(cp.rates_json); const k = Object.keys(t).map(Number).filter(n => n <= level).sort((a, b) => b - a)[0]; return k ? t[k] : 0; };
  function money(p) { p.annual_premium = r2(p.monthly_premium * 12); p.commission = r2(p.annual_premium * p.comp_pct / 100); p.advance_amount = r2(p.commission * p.advance_pct / 100); }
  function residual(p) { const c = by("carriers", p.carrier_id) || {}, live = !DEAD.includes(p.status), y = live ? r2(p.annual_premium * (c.renewal_pct || 0) / 100) : 0; return { renewal_pct: c.renewal_pct || 0, renewal_years: c.renewal_years || 0, as_earned: live ? r2(p.commission - p.advance_amount) : 0, renewal_year: y, renewal_total: r2(y * (c.renewal_years || 0)) }; }
  function addPolicy(l, b) {
    const cp = by("comp_products", b.comp_product_id); if (!cp) throw bad("Choose the carrier and product");
    if (!Number(b.monthly_premium)) throw bad("Enter the monthly premium");
    const car = by("carriers", cp.carrier_id), ac = D.agent_carriers.find(a => a.user_id === ME.id && a.carrier_id === car.id) || {};
    const p = { id: id(), user_id: ME.id, lead_id: l?.id || null, carrier_id: car.id, carrier_name: car.name, product_name: cp.name, comp_product_id: cp.id, client_name: l ? nameOf(l) : b.client_name || "", face_amount: Number(b.face_amount) || null, monthly_premium: r2(b.monthly_premium), comp_level: ME.comp_level, comp_pct: compRate(cp, ME.comp_level), advance_pct: ac.advance_pct ?? 75, advance_months: ac.advance_months ?? 9, status: b.status || "submitted", policy_number: b.policy_number || null, effective_date: b.effective_date || null, draft_date: b.draft_date || null, notes: b.notes || null, chargeback_amount: 0, chargeback_at: null, status_changed_at: sql(), created_at: sql() };
    money(p); D.policies.push(p); return p;
  }
  function editPolicy(p, b) {
    const was = p.status;
    for (const k of ["status", "policy_number", "effective_date", "draft_date", "notes", "face_amount", "client_name"]) if (b[k] !== undefined) p[k] = b[k] === "" ? null : b[k];
    if (b.monthly_premium !== undefined) p.monthly_premium = Number(b.monthly_premium) || 0;
    if (b.advance_pct !== undefined && b.advance_pct !== "") p.advance_pct = Number(b.advance_pct);
    if (b.comp_product_id && Number(b.comp_product_id) !== p.comp_product_id) { const cp = by("comp_products", b.comp_product_id), car = by("carriers", cp.carrier_id); Object.assign(p, { comp_product_id: cp.id, product_name: cp.name, carrier_id: car.id, carrier_name: car.name, comp_pct: compRate(cp, p.comp_level) }); }
    if (b.comp_pct !== undefined && b.comp_pct !== "") p.comp_pct = Number(b.comp_pct);
    money(p);
    const cb = p.status === "chargeback";
    if (cb && was !== "chargeback") { p.chargeback_amount = p.advance_amount; p.chargeback_at = iso(); }
    if (cb && b.chargeback_amount !== undefined && b.chargeback_amount !== "") p.chargeback_amount = r2(b.chargeback_amount);
    if (!cb) { p.chargeback_amount = 0; p.chargeback_at = null; }
    if (p.status !== was) p.status_changed_at = sql();
    D.carrier_debts = D.carrier_debts.filter(d => d.policy_id !== p.id);
    const text = `${p.client_name} ${p.policy_number ? "#" + p.policy_number : ""} — ${p.product_name}`, debt = (u, kind, amount, n) => amount > 0 && D.carrier_debts.push({ id: id(), user_id: u, carrier_id: p.carrier_id, carrier_name: p.carrier_name, policy_id: p.id, kind, amount, note: n, created_by: ME.id, created_at: sql() });
    const ratio = cb && p.advance_amount ? p.chargeback_amount / p.advance_amount : 0;
    if (cb) debt(p.user_id, "chargeback", p.chargeback_amount, text);
    for (const o of D.policy_overrides.filter(x => x.policy_id === p.id)) {
      o.spread_pct = Math.max(0, r2(o.rate_pct - o.below_rate_pct)); o.amount = r2(p.annual_premium * o.spread_pct / 100); o.advance_amount = r2(o.amount * p.advance_pct / 100); o.chargeback_amount = r2(o.advance_amount * ratio);
      debt(o.user_id, "override_chargeback", o.chargeback_amount, `Override on ${by("users", p.user_id).name}’s ${text}`);
    }
    return p;
  }
  const sum = (a, k) => r2(a.reduce((n, x) => n + (Number(typeof k === "function" ? k(x) : x[k]) || 0), 0));
  const inRange = (t, from, to) => { const d = ymd(new Date(ts(t))); return (!from || d >= from) && (!to || d <= to); };
  const newest = (a, b) => ts(b.created_at) - ts(a.created_at) || b.id - a.id;
  const above = (m, u) => { let x = by("users", u); while (x?.manager_id) { if (x.manager_id === m) return true; x = by("users", x.manager_id); } return false; };
  const person = q => by("users", q.get("user") || ME.id);
  function debtFor(uid) {
    const rows = D.carrier_debts.filter(d => d.user_id === uid), g = {};
    for (const d of rows) { const c = g[d.carrier_id] ||= { carrier_id: d.carrier_id, carrier_name: d.carrier_name, chargebacks: 0, override_chargebacks: 0, repaid: 0, adjustments: 0, balance: 0 }, k = { chargeback: "chargebacks", override_chargeback: "override_chargebacks", repayment: "repaid", adjust: "adjustments" }[d.kind]; c[k] = r2(c[k] + (k === "repaid" ? -d.amount : d.amount)); c.balance = r2(c.balance + d.amount); }
    const by_carrier = Object.values(g).sort((a, b) => b.balance - a.balance);
    return { by_carrier, history: rows.sort(newest).map(d => ({ ...d, carrier: d.carrier_name, by_name: by("users", d.created_by)?.name || null })), totals: { balance: sum(by_carrier, "balance"), chargebacks: sum(by_carrier, "chargebacks"), override_chargebacks: sum(by_carrier, "override_chargebacks"), repaid: sum(by_carrier, "repaid") } };
  }

  // ---------- KPI ----------
  const TYPES = [{ key: "c20", label: "$20 calls", price: 20 }, { key: "c55", label: "$55 calls", price: 55 }];
  function kpi(uid, from, to) {
    const deals = {}; for (const p of D.policies) if (p.user_id === uid && !["declined", "cancelled"].includes(p.status) && inRange(p.created_at, from, to)) { const x = deals[ymd(new Date(ts(p.created_at)))] ||= { deals: 0, ap: 0, commission: 0, advance: 0 }; x.deals++; x.ap += p.annual_premium; x.commission += p.commission; x.advance += p.advance_amount; }
    const log = D.kpi_days.filter(k => k.user_id === uid && k.day >= from && k.day <= to), types = {};
    const rows = [...new Set([...log.map(k => k.day), ...Object.keys(deals)])].sort().reverse().map(day => {
      const l = log.find(k => k.day === day), calls = JSON.parse(l?.calls_json || "[]"), a = deals[day] || { deals: 0, ap: 0, commission: 0, advance: 0 };
      for (const c of calls) { const t = types[c.key] ||= { label: c.label, price: c.price, count: 0, spend: 0 }; t.count += c.count; t.spend += c.count * c.price; }
      const billable = sum(calls, "count"), other = l?.other_spend || 0, spend = r2(sum(calls, c => c.count * c.price) + other), n = l?.deals_override ?? a.deals;
      return { day, calls, billable, spend, other_spend: other, deals: n, deals_auto: a.deals, overridden: l?.deals_override != null, ap: r2(a.ap), commission: r2(a.commission), advance: r2(a.advance), notes: l?.notes || "", cpa: n ? r2(spend / n) : null, close_rate: billable ? Math.round(n / billable * 1000) / 10 : null };
    });
    const t = { days_logged: log.length }; for (const k of ["billable", "spend", "deals", "ap", "commission", "advance", "other_spend"]) t[k] = sum(rows, k);
    t.cpa = t.deals ? r2(t.spend / t.deals) : null; t.close_rate = t.billable ? Math.round(t.deals / t.billable * 1000) / 10 : null; t.cost_per_call = t.billable ? r2((t.spend - t.other_spend) / t.billable) : null;
    t.roi = t.spend ? Math.round((t.advance - t.spend) / t.spend * 1000) / 10 : null; t.avg_calls_per_day = t.days_logged ? Math.round(t.billable / t.days_logged * 10) / 10 : null;
    return { from, to, totals: t, by_type: Object.values(types).sort((a, b) => a.price - b.price), rows };
  }
  function kpiDay(uid, day) {
    const l = D.kpi_days.find(k => k.user_id === uid && k.day === day), saved = JSON.parse(l?.calls_json || "[]"), a = kpi(uid, day, day).rows[0];
    return { day, calls: TYPES.map(t => saved.find(c => c.key === t.key) || { ...t, count: 0 }), other_spend: l?.other_spend || 0, deals_override: l?.deals_override ?? null, notes: l?.notes || "", deals_auto: a?.deals_auto || 0, ap: a?.ap || 0, updated_at: l?.updated_at || null };
  }

  // ---------- follow-ups ----------
  const KINDS = { call: "Call", text: "Text", email: "Email", meeting: "Meeting", other: "Follow up" };
  const fu = f => { const l = by("leads", f.lead_id) || {}; return { ...f, first_name: l.first_name, last_name: l.last_name, phone: l.phone, state: l.state, lead_status: l.status, lead_name: nameOf(l) || "this lead", kind_label: KINDS[f.kind] }; };
  function fuCounts() { const end = new Date().setHours(23, 59, 59, 999), o = D.followups.filter(f => !f.done_at).map(f => ts(f.due_at)); return { overdue: o.filter(t => t <= now()).length, today: o.filter(t => t > now() && t <= end).length, upcoming: o.filter(t => t > end).length }; }
  function closeCallback(l) { D.followups.forEach(f => { if (f.lead_id === l.id && f.source === "callback" && !f.done_at) f.done_at = sql(); }); emit("followups"); }
  function setCallback(l, when, text) { D.followups = D.followups.filter(f => !(f.lead_id === l.id && f.source === "callback" && !f.done_at)); D.followups.push({ id: id(), user_id: ME.id, lead_id: l.id, kind: "call", note: text || "Callback", due_at: iso(when), remind_before: 0, remind_at: iso(when), source: "callback", created_at: sql() }); emit("followups"); }
  const due = b => { const t = Date.parse(b.due_at); if (!b.due_at || isNaN(t)) throw bad("Pick a date and time"); if (t < now() - 3e5) throw bad("That time has already passed — pick a time from now on"); return iso(t); };

  // ---------- texting ----------
  const fill = (b, l) => String(b).replace(/\{\s*(\w+)\s*\}/g, (m, k) => ({ first_name: l.first_name || "there", last_name: l.last_name || "", agent_name: ME.name.split(" ")[0], agent_full_name: ME.name, agent_phone: ME.phone, company: "DialLine+" }[k] ?? m)).trim();
  const REPLIES = ["Sounds good, thank you!", "Ok, can you call me later today?", "That works for me.", "Let me check with my wife and get back to you."];
  function text(l, direction, body) { const m = { id: id(), user_id: ME.id, lead_id: l.id, direction, body, status: direction === "in" ? "received" : "delivered", created_at: sql(), held: 0 }; D.messages.push(m); l.last_sms_at = sql(); return m; }
  function send(l, body) {
    if (!body.trim()) throw bad("Write a message first"); if (l.sms_opt_out || l.status === "dnc") throw bad("This lead opted out of texts");
    const m = text(l, "out", fill(body, l));
    setTimeout(() => { const b = REPLIES[seq % REPLIES.length]; text(l, "in", b); l.sms_unread++; D.enrollments.forEach(e => { if (e.lead_id === l.id && e.status === "active") { e.status = "stopped"; e.stop_reason = "Replied"; e.next_send_at = null; } }); emit("sms", { leadId: l.id, inbound: true, name: nameOf(l), preview: b }); }, 3500);
    return m;
  }
  const seqFull = s => ({ ...s, statuses: JSON.parse(s.statuses_json || "[]"), dispositions: JSON.parse(s.dispositions_json || "[]"), reply_rules: s.reply_rules_json ? JSON.parse(s.reply_rules_json) : RULES, steps: D.sequence_steps.filter(x => x.sequence_id === s.id).sort((a, b) => a.step_order - b.step_order) });
  const RULES = { opt_out: { status: "" }, not_interested: { keywords: ["not interested", "no thanks", "no thank you", "stop texting", "leave me alone", "wrong number"], status: "not_interested", opt_out: true, reply: "" }, other: { stop: true, status: "", reply: "" } };
  const seqOf = i => { const s = by("sequences", i); if (!s) throw bad("Not found", 404); return s; };
  const matches = s => { const f = seqFull(s); return mine("leads").filter(l => f.statuses.includes(l.status) || f.dispositions.includes(l.disposition_code)); };
  function enroll(s, l) { const old = D.enrollments.find(e => e.sequence_id === s.id && e.lead_id === l.id), e = old || { id: id(), sequence_id: s.id, lead_id: l.id }; Object.assign(e, { next_step: 1, next_send_at: iso(now() + 18e5), status: "active", stop_reason: null, enrolled_at: sql(), source: "manual" }); if (!old) D.enrollments.push(e); }
  function saveSeq(s, b) {
    if (!String(b.name || "").trim()) throw bad("Give the sequence a name"); if (!b.steps?.length) throw bad("Add at least one message");
    b.steps.forEach((x, i) => { if (!String(x.body || "").trim()) throw bad(`Message ${i + 1} is empty`); });
    if (!s) { s = { id: id(), user_id: ME.id, active: 0, created_at: sql() }; D.sequences.push(s); }
    Object.assign(s, { name: b.name.trim(), statuses_json: JSON.stringify(b.statuses || []), dispositions_json: JSON.stringify(b.dispositions || []), scope: b.scope || "mine", tag: b.tag || null, include_existing: b.include_existing ? 1 : 0, repeat_every_days: Number(b.repeat_every_days) || 0, repeat_count: Number(b.repeat_count) || 0, reply_rules_json: b.reply_rules ? JSON.stringify({ ...b.reply_rules, not_interested: { ...b.reply_rules.not_interested, keywords: [].concat(b.reply_rules.not_interested?.keywords || []).flatMap(k => String(k).split(/[\n,]+/)).map(k => k.trim()).filter(Boolean) } }) : null });
    D.sequence_steps = D.sequence_steps.filter(x => x.sequence_id !== s.id).concat(b.steps.map((x, i) => ({ id: id(), sequence_id: s.id, step_order: i + 1, delay_days: Number(x.delay_days) || 0, send_time: x.send_time || null, body: x.body.trim() })));
    return seqFull(s);
  }

  // ---------- pretend phone system ----------
  const DIALABLE = ["new", "no_answer", "callback", "contacted", "quoted"];
  let S = null, saved = null, passes = 1, todayDials = 0, todayContacts = 0, todayTalk = 0, timers = [];
  const later = (f, ms) => { const s = S; timers.push(setTimeout(() => S && S === s && f(), ms)); };
  const state = () => (S ? { active: true, agentInRoom: S.room, paused: S.paused, manual: S.manual, wrapUp: S.wrap, connected: S.on ? { leadId: S.on.leadId } : null, lines: S.lines, governor: null, pass: 1, passes } : { active: false });
  const push = (x = {}) => emit("dialer", { ...state(), ...x });
  const bucket = l => (l.status === "callback" ? "callback" : l.disposition_code && !["new"].includes(l.status) ? l.disposition_code : l.status === "new" ? "_new" : "_other");
  const dialable = () => mine("leads").filter(l => DIALABLE.includes(l.status) && l.phone && l.attempts < 6);
  function pick(n) {
    const f = S.filter;
    return dialable().filter(l => !S.done.has(l.id) && (!f.buckets || f.buckets.includes(bucket(l))) && (!f.statuses?.length || f.statuses.includes(l.status)) && (!f.states?.length || [].concat(f.states).includes(l.state)) && (!f.tag || String(l.tags || "").split(",").includes(f.tag)) && !(l.callback_at && ts(l.callback_at) > now()))
      .sort((a, b) => (a.status === "callback" ? 0 : a.status === "new" ? 1 : 2) - (b.status === "callback" ? 0 : b.status === "new" ? 1 : 2) || a.attempts - b.attempts || a.id - b.id).slice(0, n);
  }
  const finish = (n, status) => { n.done = true; n.status = status; if (status !== "canceled") { const l = by("leads", n.leadId); if (l) { if (l.status === "new") l.status = "no_answer"; l.last_disposition = "No answer"; l.disposition_code = "no_answer"; l.updated_at = sql(); } } };
  function dial(leads) {
    if (!S || !S.room) throw bad("Your browser phone is not connected yet"); if (S.on) throw bad("You are already on a call");
    if (S.lines.some(l => !l.done)) throw bad("Lines are still ringing");
    if (!leads.length) { S.lines = []; push({ message: "No more leads to dial in the groups you picked." }); return { dialed: 0 }; }
    S.wrap = false;
    S.lines = leads.map(l => { S.done.add(l.id); l.attempts++; l.last_called_at = sql(); todayDials++; const c = { id: id(), user_id: ME.id, lead_id: l.id, to_number: l.phone, outcome: "no_answer", started_at: sql(), duration: 0, direction: "out" }; D.calls.push(c); return { key: "c" + c.id, callId: c.id, leadId: l.id, name: nameOf(l), phone: l.phone, state: l.state, status: "ringing", done: false, startedAt: now() }; });
    push();
    const winner = S.manual || S.single || Math.random() < .8 ? S.lines[Math.floor(Math.random() * S.lines.length)] : null; S.single = false;
    const at = 2200 + Math.random() * 2600;
    S.lines.forEach(n => { if (n !== winner && Math.random() < .35) later(() => { if (!n.done) { finish(n, "no-answer"); push(); } }, at * .6); });
    if (winner) later(() => answer(winner), at);
    else later(() => { S.lines.forEach(n => !n.done && finish(n, "no-answer")); S.lines = []; emit("batch_done", {}); push(); next(1500); }, at + 1500);
    return { dialed: leads.length };
  }
  function answer(n) {
    if (n.done) return; S.on = n; n.status = "connected"; n.answeredAt = now(); todayContacts++;
    S.lines.forEach(x => x !== n && !x.done && finish(x, "canceled"));
    const l = by("leads", n.leadId); if (["new", "no_answer"].includes(l.status)) l.status = "contacted"; l.updated_at = sql(); by("calls", n.callId).outcome = "connected";
    emit("connected", { leadId: l.id }); push();
    later(() => S.on === n && hang(false), 90000);
  }
  function hang() {
    const n = S?.on; if (!n) return;
    const secs = Math.round((now() - n.answeredAt) / 1000); by("calls", n.callId).duration = secs; todayTalk += secs; n.done = true;
    S.on = null; const already = S.dispo === n.leadId; S.dispo = null; S.wrap = !already; S.lines = [];
    emit("lead_hangup", { leadId: n.leadId, duration: secs, alreadyDispositioned: already }); push(); if (already) next(1500);
  }
  function next(ms) { later(() => { if (S.room && !S.paused && !S.manual && !S.wrap && !S.on && !S.lines.some(l => !l.done)) dial(pick(3)); }, ms); }
  function stop() { timers.forEach(clearTimeout); timers = []; if (S?.on) { const n = S.on; by("calls", n.callId).duration = Math.round((now() - n.answeredAt) / 1000); emit("lead_hangup", { leadId: n.leadId, alreadyDispositioned: S.dispo === n.leadId }); } S = null; push(); }

  // ---------- routes ----------
  const R = [];
  const on = (m, path, f) => R.push([m, new RegExp("^" + path.replace(/:id/g, "(\\d+)") + "$"), f]);
  const ok = () => ({ ok: true });
  let signedIn = true;
  on("GET", "/setup", () => ({ needed: false }));
  on("GET", "/me", () => { if (!signedIn) throw bad("Not signed in", 401); return { ...F["/me"], user: ME }; });
  on("PUT", "/me", (_, b) => { Object.assign(ME, { name: b.name || ME.name, phone: b.phone, npn: b.npn }); by("users", ME.id).name = ME.name; return { user: ME }; });
  on("PUT", "/me/preferences", (_, b) => { for (const k of ["accept_calls", "accept_texts"]) if (b[k] !== undefined) ME[k] = b[k] ? 1 : 0; if (b.birthday_scope) ME.birthday_scope = b.birthday_scope; return { user: ME, released: 0 }; });
  on("POST", "/auth/login", () => { signedIn = true; return ok(); });
  on("POST", "/auth/logout", () => { signedIn = false; return ok(); });
  on("POST", "/auth/activity", ok);
  on("GET", "/conditions", () => D.conditions);
  on("GET", "/dispositions", disp);
  on("GET", "/my/carriers", () => D.carriers.map(c => { const a = D.agent_carriers.find(x => x.user_id === ME.id && x.carrier_id === c.id) || {}; return { id: c.id, name: c.name, is_sample: 0, contracted: a.contracted ? 1 : 0, comp_pct: a.comp_pct || 0, advance_pct: a.advance_pct ?? 75, advance_months: a.advance_months ?? 9, writing_number: a.writing_number || null, product_count: D.products.filter(p => p.carrier_id === c.id).length }; }));
  on("PUT", "/my/carriers", (_, b) => { for (const c of [].concat(b)) { const a = D.agent_carriers.find(x => x.user_id === ME.id && x.carrier_id === Number(c.id)); if (a) Object.assign(a, { contracted: c.contracted ? 1 : 0, advance_pct: Number(c.advance_pct ?? 75), advance_months: Number(c.advance_months ?? 9), writing_number: c.writing_number || null }); } return ok(); });
  on("GET", "/my/products", () => D.products.map(p => ({ id: p.id, name: p.name, type: p.type, eapp_url: null, comp_product_id: p.comp_product_id, carrier_id: p.carrier_id, carrier_name: by("carriers", p.carrier_id).name })));
  on("GET", "/my/comp-products", (_, b, q) => { const u = person(q); return { level: u.comp_level, products: D.comp_products.map(c => { const a = D.agent_carriers.find(x => x.user_id === u.id && x.carrier_id === c.carrier_id) || {}; return { id: c.id, name: c.name, type: c.type, carrier_id: c.carrier_id, carrier_name: by("carriers", c.carrier_id).name, contracted: 1, advance_pct: a.advance_pct ?? 75, advance_months: a.advance_months ?? 9, rate: compRate(c, u.comp_level) }; }) }; });
  on("GET", "/dashboard", () => {
    const base = F["/dashboard"], n = new Date(), from = n.getDate() < 10 ? now() - 28 * 864e5 : new Date(n.getFullYear(), n.getMonth(), 1).getTime(), P = mine("policies"), m = P.filter(p => ts(p.created_at) >= from && !["declined", "cancelled", "chargeback"].includes(p.status));
    return { dials: base.dials + todayDials, contacts: base.contacts + todayContacts, talk_seconds: base.talk_seconds + todayTalk, month: { policies: m.length, ap: sum(m, "annual_premium"), commission: sum(m, "commission"), advance: sum(m, "advance_amount") }, callbacks: [], leadCounts: Object.entries(count(mine("leads"), l => l.status)).map(([status, n]) => ({ status, n })), recentSales: [...P].filter(p => !DEAD.includes(p.status)).sort(newest).slice(0, 5), followups: D.followups.filter(f => !f.done_at && ts(f.due_at) <= now() + 864e5).sort((a, b) => ts(a.due_at) - ts(b.due_at)).slice(0, 10).map(fu) };
  });

  on("GET", "/leads", (_, b, q) => {
    const all = mine("leads"), s = (q.get("q") || "").toLowerCase(), dg = s.replace(/\D/g, ""), st = (q.get("states") || "").split(",").filter(Boolean), page = Math.max(1, +q.get("page") || 1), size = Math.min(200, +q.get("size") || 50), rk = l => (l.status === "callback" ? 0 : l.status === "new" ? 1 : 2);
    const hit = all.filter(l => (!q.get("status") || l.status === q.get("status")) && (!q.get("tag") || String(l.tags || "").split(",").includes(q.get("tag"))) && (!st.length || st.includes(l.state)) && (!s || nameOf(l).toLowerCase().includes(s) || (l.email || "").includes(s) || (dg && (l.phone || "").includes(dg)))).sort((a, b) => rk(a) - rk(b) || ts(b.updated_at) - ts(a.updated_at));
    return { total: hit.length, page, size, rows: hit.slice((page - 1) * size, page * size), counts: count(all, l => l.status), state_counts: Object.fromEntries(Object.entries(count(all, l => l.state)).sort()), statuses: LABEL };
  });
  const FIELDS = ["first_name", "last_name", "phone", "alt_phone", "email", "address", "city", "state", "zip", "dob", "gender", "tobacco", "height_in", "weight_lb", "coverage_amount", "coverage_type", "beneficiary_name", "beneficiary_relation", "beneficiary_dob", "status", "callback_at", "source", "tags", "meds", "bank_name", "account_type", "draft_day"];
  function patch(l, b) { for (const k of FIELDS) if (b[k] !== undefined) l[k] = b[k] === "" ? null : k === "tobacco" ? (b[k] ? 1 : 0) : ["height_in", "weight_lb", "coverage_amount"].includes(k) ? parseInt(b[k], 10) || null : /phone/.test(k) ? phoneOf(b[k]) : b[k]; if (Array.isArray(b.health)) l.health_json = JSON.stringify(b.health.map(Number)); l.updated_at = sql(); }
  on("POST", "/leads", (_, b) => { const l = { id: id(), user_id: ME.id, status: "new", attempts: 0, sms_unread: 0, sms_opt_out: 0, coverage_type: "final_expense", created_at: sql() }; patch(l, b); D.leads.push(l); return safe(l); });
  on("POST", "/leads/bulk", (_, b) => { const ids = (b.ids || []).map(Number); if (b.action === "delete") D.leads = D.leads.filter(l => !ids.includes(l.id)); else ids.forEach(i => { const l = by("leads", i); if (!l) return; if (b.action === "status") { l.status = b.value; l.updated_at = sql(); if (b.value !== "callback") closeCallback(l); } else if (b.action === "reset_attempts") l.attempts = 0; }); return { ok: true, count: ids.length }; });
  on("GET", "/leads/:id", i => { const l = lead(i); return { lead: safe(l), notes: D.lead_notes.filter(n => n.lead_id === l.id).sort(newest).map(n => ({ ...n, author: by("users", n.user_id)?.name })), calls: D.calls.filter(c => c.lead_id === l.id).sort((a, b) => ts(b.started_at) - ts(a.started_at)).slice(0, 30).map(c => ({ ...c, has_recording: c.recording_duration ? 1 : 0 })), policies: D.policies.filter(p => p.lead_id === l.id).sort(newest) }; });
  on("PUT", "/leads/:id", (i, b) => { const l = lead(i); if (["ssn", "routing", "account", "card", "card_exp", "cvc"].some(k => b[k])) throw bad("Private numbers are switched off in the demo."); patch(l, b); return safe(l); });
  on("DELETE", "/leads/:id", i => { lead(i); D.leads = D.leads.filter(l => l.id !== Number(i)); D.followups = D.followups.filter(f => f.lead_id !== Number(i)); emit("followups"); return ok(); });
  on("POST", "/leads/:id/notes", (i, b) => { if (!String(b.body || "").trim()) throw bad("Note is empty"); note(lead(i), b.body.trim()); return ok(); });
  on("GET", "/leads/:id/fit", (i, b, q) => fit(lead(i), q.get("face")));
  on("POST", "/leads/:id/decline", (i, b) => { const l = lead(i), set = new Set(JSON.parse(l.declined_json || "[]")), p = by("products", b.product_id); b.undo ? set.delete(p.id) : set.add(p.id); l.declined_json = JSON.stringify([...set]); if (!b.undo) note(l, `Declined by ${by("carriers", p.carrier_id).name} - ${p.name}`); return fit(l, b.face); });
  on("POST", "/leads/:id/disposition", (i, b) => {
    const l = lead(i), d = disp().find(x => x.code === b.code); if (!d) throw bad("Pick a disposition"); if (d.needsCallback && !b.callback_at) throw bad("Pick a callback date/time");
    Object.assign(l, { status: d.status, last_disposition: d.label, disposition_code: d.code, disposition_at: sql(), callback_at: d.needsCallback ? iso(Date.parse(b.callback_at)) : null, updated_at: sql() });
    const c = D.calls.filter(x => x.lead_id === l.id).sort((a, z) => z.id - a.id)[0]; if (c) c.disposition = d.code; if (b.note) note(l, b.note);
    const policy = d.needsPolicy && b.policy ? addPolicy(l, { ...b.policy, status: "submitted" }) : null;
    d.needsCallback ? setCallback(l, Date.parse(b.callback_at), b.note && `Callback: ${b.note}`) : closeCallback(l);
    if (S) { if (S.on?.leadId === l.id) S.dispo = l.id; else if (S.wrap) { S.wrap = false; push(); next(1500); } }
    return { ok: true, policy, sequence: null };
  });
  on("GET", "/leads/:id/messages", i => { const l = lead(i); l.sms_unread = 0; const h = hour(l.state); return { lead: { id: l.id, first_name: l.first_name, last_name: l.last_name, phone: l.phone, state: l.state, status: l.status, sms_opt_out: l.sms_opt_out }, messages: D.messages.filter(m => m.lead_id === l.id).sort((a, b) => ts(a.created_at) - ts(b.created_at) || a.id - b.id), enrollments: D.enrollments.filter(e => e.lead_id === l.id).map(e => { const s = by("sequences", e.sequence_id); return s && { ...e, sequence_name: s.name, sequence_active: s.active, step_count: seqFull(s).steps.length }; }).filter(Boolean), in_window: h == null || (h >= 9 && h < 20) }; });
  on("POST", "/leads/:id/messages", (i, b) => send(lead(i), String(b.body || "")));
  on("POST", "/leads/:id/sms-opt-out", (i, b) => { const l = lead(i); l.sms_opt_out = b.opt_out ? 1 : 0; if (b.opt_out) D.enrollments.forEach(e => { if (e.lead_id === l.id) e.status = "stopped"; }); return ok(); });
  on("GET", "/sms/status", () => ({ ready: true, problems: [], unread: sum(mine("leads"), "sms_unread") }));
  on("GET", "/sms/inbox", (_, b, q) => { const s = (q.get("q") || "").toLowerCase(); return mine("leads").map(l => { const m = D.messages.filter(x => x.lead_id === l.id).sort(newest)[0]; return m && (!s || nameOf(l).toLowerCase().includes(s)) && { lead_id: l.id, first_name: l.first_name, last_name: l.last_name, phone: l.phone, status: l.status, sms_unread: l.sms_unread, sms_opt_out: l.sms_opt_out, last_body: m.body, last_direction: m.direction, last_at: m.created_at, last_status: m.status }; }).filter(Boolean).sort((a, b) => ts(b.last_at) - ts(a.last_at)); });
  on("GET", "/quick-texts", () => [...D.quick_texts].sort((a, b) => a.sort - b.sort));
  on("POST", "/quick-texts", (_, b) => { if (!b.body?.trim()) throw bad("Write the message first"); const t = { id: id(), title: b.title?.trim() || b.body.slice(0, 28), body: b.body.trim(), sort: D.quick_texts.length, updated_at: sql() }; D.quick_texts.push(t); return t; });
  on("PUT", "/quick-texts/:id", (i, b) => Object.assign(by("quick_texts", i), { title: b.title, body: b.body }));
  on("DELETE", "/quick-texts/:id", i => { D.quick_texts = D.quick_texts.filter(t => t.id !== Number(i)); return ok(); });
  on("POST", "/quick-texts/order", (_, b) => { b.ids.forEach((i, n) => { by("quick_texts", i).sort = n; }); return [...D.quick_texts].sort((a, b) => a.sort - b.sort); });

  on("GET", "/sequences", () => ({ sequences: [...D.sequences].reverse().map(s => { const f = seqFull(s), e = D.enrollments.filter(x => x.sequence_id === s.id), n = k => e.filter(x => x.status === k).length; return { ...f, step_count: f.steps.length, active_count: n("active"), completed_count: n("completed"), stopped_count: n("stopped"), replied_count: n("stopped") + Math.floor(e.length / 4), sent_count: sum(e, x => (x.status === "completed" ? f.steps.length : x.next_step)) }; }), statuses: LABEL, ready: true, problems: [], dispositions: disp().map(d => ({ code: d.code, label: d.label, status: d.status })), can_team: true, default_reply_rules: RULES }));
  on("GET", "/sequences/:id", i => { const s = seqOf(i); return { ...seqFull(s), enrollments: D.enrollments.filter(e => e.sequence_id === s.id).map(e => { const l = by("leads", e.lead_id); return l && { ...e, first_name: l.first_name, last_name: l.last_name, phone: l.phone, lead_status: l.status }; }).filter(Boolean) }; });
  on("GET", "/sequences/:id/check", i => { const s = seqOf(i), f = seqFull(s), m = matches(s), act = D.enrollments.filter(e => e.sequence_id === s.id && e.status === "active"), miss = m.filter(l => !D.enrollments.some(e => e.sequence_id === s.id && e.lead_id === l.id)); const checks = [{ ok: true, title: "Texting is set up", detail: "Twilio texting is connected.", fix: null }, { ok: !!s.active, title: "Sequence is turned on", detail: s.active ? "It’s running." : "It’s off — nothing is sent until you turn it on.", fix: s.active ? null : "turn_on" }, { ok: true, title: "Has messages", detail: `${f.steps.length} message${f.steps.length === 1 ? "" : "s"}.`, fix: null }, { ok: true, title: "Has a trigger", detail: "Leads are added automatically when they match.", fix: null }, { ok: m.length > 0, title: "Leads match the trigger", detail: `${m.length} leads match right now.`, fix: null }]; if (miss.length) checks.push({ ok: false, title: "Leads that matched before it was turned on", detail: `${miss.length} matching leads haven’t been added. Use “Add matching leads now” to include them.`, fix: "enroll_matching" }); return { checks, matching: m.length, not_enrolled: miss.length, active: act.length, next_send_at: act.map(e => e.next_send_at).filter(Boolean).sort()[0] || null, texting_hours: null }; });
  on("POST", "/sequences", (_, b) => saveSeq(null, b));
  on("PUT", "/sequences/:id", (i, b) => saveSeq(seqOf(i), b));
  on("DELETE", "/sequences/:id", i => { D.sequences = D.sequences.filter(s => s.id !== Number(i)); D.enrollments = D.enrollments.filter(e => e.sequence_id !== Number(i)); return ok(); });
  on("POST", "/sequences/:id/active", (i, b) => { const s = seqOf(i); s.active = b.active ? 1 : 0; s.activated_at = sql(); return seqFull(s); });
  on("POST", "/sequences/:id/enroll", (i, b) => { const s = seqOf(i); let n = 0, k = 0; for (const x of b.lead_ids || []) { const l = by("leads", x); if (!l || l.sms_opt_out || ["dnc", "bad_number"].includes(l.status)) k++; else { enroll(s, l); n++; } } return { enrolled: n, skipped: k, active: !!s.active }; });
  on("POST", "/sequences/:id/enroll-matching", i => { const s = seqOf(i), m = matches(s).filter(l => !D.enrollments.some(e => e.sequence_id === s.id && e.lead_id === l.id)); m.forEach(l => enroll(s, l)); return { enrolled: m.length, active: !!s.active }; });
  on("POST", "/enrollments/:id/stop", i => { Object.assign(by("enrollments", i), { status: "stopped", stop_reason: "Stopped by agent", next_send_at: null }); return ok(); });

  on("GET", "/followups", (_, b, q) => { const st = q.get("status") || "open", L = Number(q.get("lead")); const rows = D.followups.filter(f => (!L || f.lead_id === L) && (st === "all" || (st === "done") === !!f.done_at)).sort((a, b) => (st === "done" ? ts(b.done_at) - ts(a.done_at) : !!a.done_at - !!b.done_at || ts(a.due_at) - ts(b.due_at))); return { rows: rows.map(fu), counts: fuCounts(), kinds: KINDS, remind: [0, 15, 60, 1440] }; });
  on("GET", "/followups/counts", fuCounts);
  on("POST", "/followups", (_, b) => { const l = lead(b.lead_id), t = due(b), m = Number(b.remind_before) || 0, f = { id: id(), user_id: ME.id, lead_id: l.id, kind: b.kind || "call", note: b.note || "", due_at: t, remind_before: m, remind_at: iso(ts(t) - m * 6e4), source: "manual", created_at: sql() }; D.followups.push(f); emit("followups"); return fu(f); });
  const changeFu = g => (i, b) => { const f = by("followups", i); if (!f) throw bad("Follow-up not found", 404); g(f, b); emit("followups"); return fu(f); };
  on("PUT", "/followups/:id", changeFu((f, b) => { if (b.due_at) f.due_at = due(b); for (const k of ["kind", "note", "remind_before"]) if (b[k] !== undefined) f[k] = b[k]; }));
  on("POST", "/followups/:id/done", changeFu(f => { f.done_at = sql(); }));
  on("POST", "/followups/:id/reopen", changeFu(f => { f.done_at = null; }));
  on("POST", "/followups/:id/snooze", changeFu((f, b) => { f.due_at = b.until ? iso(Date.parse(b.until)) : iso(now() + (Number(b.minutes) || 15) * 6e4); }));
  on("DELETE", "/followups/:id", i => { D.followups = D.followups.filter(f => f.id !== Number(i)); emit("followups"); return ok(); });
  const bell = () => D.notifications.filter(n => !n.read_at).length;
  on("GET", "/notifications", () => ({ unread: bell(), rows: [...D.notifications].sort(newest) }));
  on("POST", "/notifications/read-all", () => { D.notifications.forEach(n => { n.read_at = sql(); }); return { unread: 0 }; });
  on("POST", "/notifications/:id/read", i => { by("notifications", i).read_at = sql(); return { unread: bell() }; });
  on("GET", "/announcements", () => []);

  const unseen = () => D.calls.filter(c => c.direction === "in" && !c.seen).length;
  on("GET", "/calls/inbound/status", () => ({ unseen: unseen() }));
  on("GET", "/calls/inbound", (_, b, q) => { const all = D.calls.filter(c => c.direction === "in").sort((a, b) => ts(b.started_at) - ts(a.started_at)), f = q.get("filter") || "all", n = count(all, c => c.outcome); return { rows: all.filter(c => f === "all" || c.outcome === f).map(c => { const l = by("leads", c.lead_id) || {}; return { ...c, lead_id: l.id || null, has_recording: c.recording_duration ? 1 : 0, first_name: l.first_name, last_name: l.last_name, lead_status: l.status, times: all.filter(x => x.from_number === c.from_number).length }; }), counts: { total: all.length, missed: n.missed || 0, voicemail: n.voicemail || 0, answered: n.answered || 0, unseen: unseen() } }; });
  on("POST", "/calls/inbound/seen", (_, b) => { D.calls.forEach(c => { if (c.direction === "in" && (!b.ids || b.ids.map(Number).includes(c.id))) c.seen = 1; }); return { unseen: unseen() }; });
  on("POST", "/calls/:id/lead", (i, b) => { by("calls", i).lead_id = Number(b.lead_id); return ok(); });
  on("DELETE", "/calls/:id", i => { D.calls = D.calls.filter(c => c.id !== Number(i)); return { ok: true, unseen: unseen() }; });

  const STAT = ["submitted", "approved", "issued", "paid", "declined", "lapsed", "cancelled", "chargeback"];
  on("GET", "/policies", (_, b, q) => { const u = person(q), rows = D.policies.filter(p => p.user_id === u.id && (!q.get("status") || p.status === q.get("status")) && inRange(p.created_at, q.get("from"), q.get("to"))).sort(newest).map(p => { const o = D.policy_overrides.filter(x => x.policy_id === p.id && x.amount > 0); return { ...p, ...residual(p), override_to: o[0] ? by("users", o[0].user_id).name : null, override_chargebacks: sum(o, "chargeback_amount") }; }); const live = rows.filter(p => !DEAD.includes(p.status)), cb = rows.filter(p => p.status === "chargeback"); return { rows, statuses: STAT, totals: { count: live.length, annual_premium: sum(live, "annual_premium"), commission: sum(live, "commission"), advance: sum(live, "advance_amount"), as_earned: sum(live, "as_earned"), renewal_year: sum(live, "renewal_year"), renewal_total: sum(live, "renewal_total"), chargebacks: sum(cb, "chargeback_amount"), chargeback_count: cb.length }, user: { id: u.id, name: u.name, comp_level: u.comp_level }, editable: true }; });
  on("POST", "/policies", (_, b) => addPolicy(b.lead_id ? by("leads", b.lead_id) : null, b));
  on("GET", "/policies/:id", i => { const p = by("policies", i); if (!p) throw bad("Not found", 404); return { policy: { ...p, ...residual(p) }, overrides: D.policy_overrides.filter(o => o.policy_id === p.id).map(o => ({ ...o, name: by("users", o.user_id).name })), editable: true }; });
  on("PUT", "/policies/:id", (i, b) => editPolicy(by("policies", i), b));
  on("DELETE", "/policies/:id", i => { for (const t of ["policy_overrides", "carrier_debts"]) D[t] = D[t].filter(x => x.policy_id !== Number(i)); D.policies = D.policies.filter(p => p.id !== Number(i)); return ok(); });
  const names = f => D.users.filter(f).sort((a, b) => a.name.localeCompare(b.name));
  on("GET", "/overrides", (_, b, q) => {
    const u = person(q), ag = Number(q.get("agent")), rows = D.policy_overrides.filter(o => o.user_id === u.id && o.amount > 0).map(o => { const p = by("policies", o.policy_id), c = by("carriers", p.carrier_id), live = !DEAD.includes(p.status); return { ...o, client_name: p.client_name, carrier_id: p.carrier_id, carrier_name: p.carrier_name, product_name: p.product_name, policy_number: p.policy_number, status: p.status, annual_premium: p.annual_premium, monthly_premium: p.monthly_premium, agent_level: p.comp_level, agent_rate: p.comp_pct, agent_commission: p.commission, advance_pct: p.advance_pct, advance_months: p.advance_months, written_at: p.created_at, chargeback_at: p.chargeback_at, agent_id: p.user_id, agent_name: by("users", p.user_id).name, renewal_pct: c.renewal_pct, renewal_years: c.renewal_years, as_earned: live ? r2(o.amount - o.advance_amount) : 0, renewal_year: live && p.comp_pct ? r2(p.annual_premium * (c.renewal_pct || 0) / 100 * o.spread_pct / p.comp_pct) : 0, earning: live }; }).filter(r => inRange(r.written_at, q.get("from"), q.get("to")) && (!ag || r.agent_id === ag)).sort((a, b) => ts(b.written_at) - ts(a.written_at));
    const live = rows.filter(r => r.earning), g = {}; for (const r of rows) { const a = g[r.agent_id] ||= { agent_id: r.agent_id, agent_name: r.agent_name, deals: 0, ap: 0, override: 0, advance: 0, as_earned: 0, chargebacks: 0, generation: r.generation }; if (r.earning) { a.deals++; a.ap = r2(a.ap + r.annual_premium); a.override = r2(a.override + r.amount); a.advance = r2(a.advance + r.advance_amount); a.as_earned = r2(a.as_earned + r.as_earned); } a.chargebacks = r2(a.chargebacks + (r.chargeback_amount || 0)); }
    const chain = []; for (let x = by("users", u.manager_id); x; x = by("users", x.manager_id)) chain.push({ id: x.id, name: x.name, level: x.comp_level });
    return { rows, totals: { deals: live.length, ap: sum(live, "annual_premium"), override: sum(live, "amount"), advance: sum(live, "advance_amount"), as_earned: sum(live, "as_earned"), renewal_year: sum(live, "renewal_year"), chargebacks: sum(rows, "chargeback_amount"), chargeback_count: rows.filter(r => r.chargeback_amount > 0).length, net_advance: r2(sum(live, "advance_amount") - sum(rows, "chargeback_amount")) }, by_agent: Object.values(g).sort((a, b) => b.override - a.override), user: { id: u.id, name: u.name, comp_level: u.comp_level, upline: chain }, team: names(x => above(u.id, x.id)), people: names(x => x.is_manager).map(x => ({ id: x.id, name: x.name })) };
  });
  on("GET", "/debts", (_, b, q) => { const u = person(q); return { user: { id: u.id, name: u.name }, ...debtFor(u.id), chargebacks: D.policies.filter(p => p.user_id === u.id && p.status === "chargeback").sort((a, b) => ts(b.chargeback_at) - ts(a.chargeback_at)), carriers: D.carriers.map(c => ({ id: c.id, name: c.name })), team: names(x => above(u.id, x.id)).map(x => ({ id: x.id, name: x.name, ...debtFor(x.id).totals })).filter(x => x.balance || x.chargebacks || x.override_chargebacks) }; });
  on("POST", "/debts", (_, b) => { const c = by("carriers", b.carrier_id), u = Number(b.user_id) || ME.id; if (!c) throw bad("Pick the carrier"); if (!Number(b.amount)) throw bad("Enter an amount"); D.carrier_debts.push({ id: id(), user_id: u, carrier_id: c.id, carrier_name: c.name, kind: b.kind, amount: b.kind === "repayment" ? -Math.abs(r2(b.amount)) : r2(b.amount), note: b.note || null, created_by: ME.id, created_at: sql() }); return debtFor(u).totals; });
  on("DELETE", "/debts/:id", i => { const d = by("carrier_debts", i); if (!["repayment", "adjust"].includes(d.kind)) throw bad("Chargebacks come from the policy — change its status in Book of Business"); D.carrier_debts = D.carrier_debts.filter(x => x !== d); return { ok: true, balance: debtFor(d.user_id).totals.balance }; });

  on("GET", "/kpi/day", (_, b, q) => { const u = person(q); return { ...kpiDay(u.id, q.get("date") || ymd()), types: TYPES, today: ymd(), user: { id: u.id, name: u.name } }; });
  on("PUT", "/kpi/day", (_, b) => { const u = Number(b.user) || ME.id; if (b.date > ymd()) throw bad("You can’t log a day that hasn’t happened yet"); let l = D.kpi_days.find(k => k.user_id === u && k.day === b.date); if (!l) D.kpi_days.push(l = { user_id: u, day: b.date }); l.calls_json = JSON.stringify(TYPES.map(t => ({ ...t, count: Math.max(0, parseInt(b.calls?.[t.key], 10) || 0) }))); l.other_spend = r2(b.other_spend); l.deals_override = b.deals_override === "" || b.deals_override == null ? null : Number(b.deals_override); l.notes = b.notes || ""; l.updated_at = sql(); return kpiDay(u, b.date); });
  const span = q => [q.get("from") || ymd().slice(0, 8) + "01", q.get("to") || ymd()];
  on("GET", "/kpi/summary", (_, b, q) => { const u = person(q); return { ...kpi(u.id, ...span(q)), user: { id: u.id, name: u.name } }; });
  on("GET", "/kpi/team", (_, b, q) => { const [from, to] = span(q), rows = names(u => u.role !== "admin").map(u => ({ id: u.id, name: u.name, ...kpi(u.id, from, to).totals })), t = { billable: sum(rows, "billable"), spend: sum(rows, "spend"), deals: sum(rows, "deals"), ap: sum(rows, "ap") }; t.cpa = t.deals ? r2(t.spend / t.deals) : null; t.close_rate = t.billable ? Math.round(t.deals / t.billable * 1000) / 10 : null; return { from, to, rows, totals: t }; });

  on("GET", "/dialer/state", state);
  on("GET", "/dialer/token", () => ({ token: "demo", identity: "demo" }));
  on("GET", "/dialer/options", () => { const c = count(dialable(), bucket); return { buckets: [{ key: "_new", label: "New — never called", icon: "sparkles", tone: "info", n: c._new || 0, later: 0 }, ...disp().filter(d => DIALABLE.includes(d.status)).map(d => ({ key: d.code, label: d.label, icon: d.icon, tone: d.tone, n: c[d.code] || 0, later: d.code === "callback" ? dialable().filter(l => l.status === "callback" && ts(l.callback_at) > now()).length : 0 })), { key: "_other", label: "Other (no disposition yet)", icon: "info", tone: "neutral", n: c._other || 0, later: 0 }], saved, passes, max_passes: 3 }; });
  on("POST", "/dialer/start", (_, b) => { if (!b.manual) { if (b.buckets && !b.buckets.length) throw bad("Pick at least one kind of lead to dial"); saved = b.buckets || null; passes = b.passes || 1; } timers.forEach(clearTimeout); timers = []; S = { nonce: "n" + id(), room: false, paused: !!b.manual, manual: !!b.manual, wrap: false, on: null, lines: [], done: new Set(), filter: b }; push(); return { nonce: S.nonce, state: state() }; });
  on("POST", "/dialer/ready", () => { if (S) { S.room = true; push(); next(700); } return { ok: true, state: state() }; });
  on("POST", "/dialer/stop", () => { if (S) stop(); return ok(); });
  on("POST", "/dialer/pause", (_, b) => { if (S) { S.paused = !!b.paused; if (!S.paused) S.manual = false; push(); next(500); } return state(); });
  on("POST", "/dialer/next", () => { S.wrap = false; return dial(pick(3)); });
  on("POST", "/dialer/call-lead/:id", i => { if (!S) throw bad("Start a dialing session first"); S.wrap = false; S.paused = true; S.single = true; return dial([lead(i)].filter(l => l.status !== "dnc")); });
  on("POST", "/dialer/hangup", () => { if (S?.on) hang(); else if (S) { timers.forEach(clearTimeout); timers = []; S.lines.forEach(n => !n.done && finish(n, "canceled")); S.lines = []; emit("batch_done", { single: { byAgent: true } }); push(); } return ok(); });
  on("POST", "/dialer/wrapup-done", () => { if (S) { S.wrap = false; push(); next(1000); } return state(); });

  const routes = (m, path, b, q) => {
    for (const [mm, re, f] of R) { const x = mm === m && path.match(re); if (x) return f(x[1], b, q); }
    if (m === "GET") { const full = path + (q.toString() ? "?" + q : ""); if (F[full]) return F[full]; if (F[path]) return F[path]; if (path === "/team") return F["/team?period=" + (q.get("period") || "today")]; }
    throw bad(OFF);
  };

  // ---------- plug it in where the browser would reach the network ----------
  const streams = new Set();
  window.fetch = async (url, o = {}) => {
    const u = new URL(url, location.href); if (!u.pathname.startsWith("/api/")) throw Error(OFF);
    await ready; await new Promise(r => setTimeout(r, 40));
    let status = 200, out;
    try { out = routes(o.method || "GET", u.pathname.slice(4), o.body ? JSON.parse(o.body) : {}, u.searchParams); } catch (e) { if (!e.status) console.error(e); status = e.status || 500; out = { error: e.status ? e.message : OFF }; }
    return new Response(JSON.stringify(out ?? null), { status, headers: { "Content-Type": "application/json" } });
  };
  window.EventSource = class extends EventTarget { constructor() { super(); streams.add(this); } send(type, d) { setTimeout(() => this.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(d) })), 0); } close() { streams.delete(this); } };
  class Emitter { constructor() { this.h = {}; } on(k, f) { (this.h[k] ||= []).push(f); return this; } fire(k, ...a) { (this.h[k] || []).forEach(f => f(...a)); } }
  window.Twilio = { Device: class extends Emitter { constructor() { super(); this.state = "unregistered"; } async register() { this.state = "registered"; setTimeout(() => this.fire("registered"), 0); } updateToken() {} async connect() { const c = new Emitter(); c.mute = c.sendDigits = () => {}; let open = true; c.disconnect = () => { if (open) { open = false; c.fire("disconnect"); } }; setTimeout(() => c.fire("accept"), 600); return c; } } };
  Object.defineProperty(navigator, "mediaDevices", { configurable: true, value: { getUserMedia: async () => ({ getTracks: () => [] }) } });
  window.demoVoicemail = i => {
    const l = by("leads", by("calls", i)?.lead_id), t = `Hi, this is ${l ? nameOf(l) : "a caller"}. I got your message about the life insurance. Please call me back when you get a chance. Thank you.`;
    try { speechSynthesis.cancel(); speechSynthesis.speak(new SpeechSynthesisUtterance(t)); } catch { /* no voice available */ }
    return t;
  };
})();
