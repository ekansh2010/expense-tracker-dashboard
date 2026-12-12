// Expense Tracker: plain JS, data in localStorage, AI calls go to the server (api/) so the key stays private.
const CATEGORIES = ["Food", "Groceries", "Transport", "Shopping", "Entertainment", "Bills", "Health", "Education", "Travel", "Other"];
const KEY = "et:data:v1";
const $ = (s) => document.querySelector(s);
const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");
const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const todayISO = () => new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const uid = () => Math.random().toString(36).slice(2, 10);

let state = load();
let month = todayISO().slice(0, 7);
let pending = []; // AI-parsed expenses awaiting confirmation

function load() {
  try {
    return { expenses: [], budgets: {}, ...JSON.parse(localStorage.getItem(KEY) || "{}") };
  } catch {
    return { expenses: [], budgets: {} };
  }
}
function save() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); } catch { /* storage full or blocked */ }
}

async function postJSON(path, body) {
  let res;
  try {
    res = await fetch(path, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
  } catch {
    throw new Error("Couldn't reach the server. Check your connection.");
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

function setStatus(text, kind = "") {
  const el = $("#quick-status");
  el.textContent = text;
  el.className = `status ${kind ? "is-" + kind : ""}`;
}

/* ---------- Rendering ---------- */
const monthExpenses = () => state.expenses.filter((e) => e.date.startsWith(month)).sort((a, b) => b.date.localeCompare(a.date) || b.added - a.added);

function render() {
  const list = monthExpenses();
  const total = list.reduce((s, e) => s + e.amount, 0);
  const budget = state.budgets[month] || 0;
  const byCat = CATEGORIES.map((c) => ({ c, v: list.filter((e) => e.category === c).reduce((s, e) => s + e.amount, 0) }))
    .filter((x) => x.v > 0).sort((a, b) => b.v - a.v);

  $("#total").textContent = inr(total);
  $("#count").textContent = `${list.length} transaction${list.length === 1 ? "" : "s"}`;
  const meter = $("#meter");
  if (budget) {
    const left = budget - total;
    const pct = Math.min(100, (total / budget) * 100);
    $("#left").textContent = left >= 0 ? inr(left) : `−${inr(-left)}`;
    meter.style.width = pct + "%";
    meter.className = total > budget ? "is-over" : pct > 80 ? "is-warn" : "";
    $("#edit-budget").textContent = `Budget ${inr(budget)} · edit`;
  } else {
    $("#left").textContent = "—";
    meter.style.width = "0";
    $("#edit-budget").textContent = "Set budget";
  }
  $("#top-cat").textContent = byCat[0]?.c || "—";
  $("#top-share").textContent = byCat[0] ? `${inr(byCat[0].v)} · ${Math.round((byCat[0].v / total) * 100)}% of spending` : "";

  $("#cat-list").innerHTML = byCat.length
    ? byCat.map(({ c, v }) => `
      <div class="category-item" style="--c: var(--cat-${c})">
        <span class="name">${c}</span><span class="amt">${inr(v)}</span>
        <div class="bar"><span style="width:${(v / byCat[0].v) * 100}%"></span></div>
      </div>`).join("")
    : `<p class="empty">No spending this month yet.</p>`;

  $("#tx-list").innerHTML = list.length
    ? list.map((e) => `
      <div class="transaction-card" style="--c: var(--cat-${e.category})">
        <span class="dot" aria-hidden="true">${e.category.slice(0, 2).toUpperCase()}</span>
        <div><h3>${esc(e.title)}</h3><p>${new Date(e.date + "T00:00").toLocaleDateString("en-IN", { day: "numeric", month: "short" })} · ${e.category}${e.note ? " · " + esc(e.note) : ""}</p></div>
        <span class="amt">− ${inr(e.amount)}</span>
        <button class="icon-btn" data-del="${e.id}" aria-label="Delete ${esc(e.title)}">✕</button>
      </div>`).join("")
    : `<p class="empty">Nothing here yet. Type what you spent above, scan a receipt, or load the sample month.</p>`;
}

function renderReview() {
  $("#review").hidden = !pending.length;
  $("#review-list").innerHTML = pending.map((e, i) => `
    <div class="review-item" data-i="${i}">
      <input data-k="title" value="${esc(e.title)}" aria-label="What">
      <input data-k="amount" type="number" min="1" step="0.01" value="${e.amount}" aria-label="Amount">
      <select data-k="category" aria-label="Category">${CATEGORIES.map((c) => `<option ${c === e.category ? "selected" : ""}>${c}</option>`).join("")}</select>
      <input data-k="date" type="date" value="${e.date}" aria-label="Date">
      <button type="button" class="icon-btn" data-drop="${i}" aria-label="Remove">✕</button>
      ${e.note ? `<p class="note">${esc(e.note)}</p>` : ""}
    </div>`).join("");
}

function addExpenses(items) {
  const now = Date.now();
  state.expenses.push(...items.map((e, i) => ({ id: uid(), added: now + i, note: "", ...e, amount: Number(e.amount) })));
  save();
  const first = items[0]?.date?.slice(0, 7);
  if (first && first !== month) { month = first; $("#month").value = month; }
  render();
}

/* ---------- AI: natural language + receipt scanning ---------- */
async function parse(body, busyText) {
  const btns = [$("#quick-submit"), $("#receipt")];
  btns.forEach((b) => (b.disabled = true));
  setStatus(busyText, "busy");
  try {
    const { expenses } = await postJSON("/api/parse", { ...body, today: todayISO() });
    pending = expenses;
    renderReview();
    setStatus(`Found ${expenses.length} expense${expenses.length === 1 ? "" : "s"}. Check and save.`);
    return true;
  } catch (e) {
    setStatus(e.message, "error");
    return false;
  } finally {
    btns.forEach((b) => (b.disabled = false));
  }
}

$("#quick-form").addEventListener("submit", async (ev) => {
  ev.preventDefault();
  const text = $("#quick-text").value.trim();
  if (!text) return $("#quick-text").focus();
  if (await parse({ text }, "Reading what you spent…")) $("#quick-text").value = "";
});

$("#receipt").addEventListener("change", async (ev) => {
  const file = ev.target.files[0];
  ev.target.value = "";
  if (!file) return;
  if (!file.type.startsWith("image/")) return setStatus("Choose an image of the receipt.", "error");
  try {
    const image = await shrink(file);
    await parse({ image, mimeType: "image/jpeg" }, "Reading the receipt…");
  } catch {
    setStatus("Couldn't open that image. Try a JPG or PNG.", "error");
  }
});

/** Downscale to ≤1600px JPEG so uploads stay small and fast; receipts stay readable. */
async function shrink(file, max = 1600) {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = Object.assign(document.createElement("canvas"), { width: Math.round(bitmap.width * scale), height: Math.round(bitmap.height * scale) });
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.85).split(",")[1];
}

$("#review-list").addEventListener("input", (ev) => {
  const row = ev.target.closest("[data-i]");
  const k = ev.target.dataset.k;
  if (row && k) pending[row.dataset.i][k] = k === "amount" ? Number(ev.target.value) : ev.target.value;
});
$("#review-list").addEventListener("click", (ev) => {
  const i = ev.target.dataset.drop;
  if (i !== undefined) { pending.splice(Number(i), 1); renderReview(); }
});
$("#review-save").addEventListener("click", () => {
  const valid = pending.filter((e) => e.title.trim() && e.amount > 0 && e.date);
  addExpenses(valid);
  pending = [];
  renderReview();
  setStatus(`Saved ${valid.length} expense${valid.length === 1 ? "" : "s"}.`);
});
$("#review-cancel").addEventListener("click", () => { pending = []; renderReview(); setStatus(""); });

/* ---------- AI insights ---------- */
$("#insights-btn").addEventListener("click", async () => {
  const btn = $("#insights-btn");
  const body = $("#insights-body");
  btn.disabled = true;
  body.innerHTML = `<p class="status is-busy">Analysing ${esc(monthLabel())}…</p>`;
  try {
    const r = await postJSON("/api/insights", {
      month,
      budget: state.budgets[month] || 0,
      expenses: monthExpenses().map(({ title, amount, category, date }) => ({ title, amount, category, date })),
    });
    const s = r.stats;
    body.innerHTML = `
      <p class="insights__headline">${esc(r.headline)}</p>
      <div class="insights__facts">
        <span class="fact">Daily avg ${inr(s.dailyAverage)}</span>
        ${s.daysElapsed < s.daysInMonth ? `<span class="fact">On pace for ${inr(s.projectedMonthTotal)}</span>` : ""}
        ${s.budget ? `<span class="fact">${s.budgetUsedPct}% of budget used</span>` : ""}
      </div>
      <h4>What stands out</h4><ul>${r.observations.map((o) => `<li>${esc(o)}</li>`).join("")}</ul>
      <h4>Ways to save</h4><ul>${r.tips.map((t) => `<li>${esc(t)}</li>`).join("")}</ul>`;
  } catch (e) {
    body.innerHTML = `<p class="status is-error">${esc(e.message)}</p>`;
  } finally {
    btn.disabled = false;
  }
});

/* ---------- Manual add, delete, budget, month, sample ---------- */
const manual = $("#manual-form");
manual.category.innerHTML = CATEGORIES.map((c) => `<option>${c}</option>`).join("");
manual.date.value = todayISO();
manual.addEventListener("submit", (ev) => {
  ev.preventDefault();
  addExpenses([{ title: manual.title.value.trim(), amount: Number(manual.amount.value), category: manual.category.value, date: manual.date.value }]);
  manual.title.value = manual.amount.value = "";
  manual.title.focus();
});

$("#tx-list").addEventListener("click", (ev) => {
  const id = ev.target.dataset.del;
  if (!id) return;
  state.expenses = state.expenses.filter((e) => e.id !== id);
  save();
  render();
});

$("#edit-budget").addEventListener("click", () => {
  const v = prompt(`Monthly budget for ${monthLabel()} (₹)`, state.budgets[month] || "");
  if (v === null) return;
  const n = Number(String(v).replace(/[^\d.]/g, ""));
  if (n > 0) state.budgets[month] = n; else delete state.budgets[month];
  save();
  render();
});

const monthLabel = () => new Date(month + "-01T00:00").toLocaleDateString("en-IN", { month: "long", year: "numeric" });
$("#month").value = month;
$("#month").addEventListener("change", (ev) => {
  if (!ev.target.value) return;
  month = ev.target.value;
  $("#insights-body").innerHTML = `<p class="muted">Analyse ${esc(monthLabel())} to see where the money went.</p>`;
  render();
});

$("#sample").addEventListener("click", () => {
  const d = (day) => `${month}-${String(day).padStart(2, "0")}`;
  const sample = [
    ["Hostel mess top-up", 3000, "Food", 1], ["Metro card recharge", 500, "Transport", 2], ["Swiggy – biryani", 340, "Food", 3],
    ["Amazon – headphones", 1899, "Shopping", 4], ["Chai and samosa", 60, "Food", 5], ["Jio recharge", 299, "Bills", 6],
    ["Movie tickets", 800, "Entertainment", 7], ["Swiggy – pizza", 520, "Food", 9], ["DMart groceries", 1150, "Groceries", 10],
    ["Uber to station", 280, "Transport", 11], ["Chai and samosa", 60, "Food", 12], ["Udemy course", 449, "Education", 13],
    ["Swiggy – rolls", 290, "Food", 14], ["Spotify", 119, "Bills", 15], ["Pharmacy", 210, "Health", 16], ["Chai and samosa", 60, "Food", 17],
  ].filter(([, , , day]) => d(day) <= todayISO() || month < todayISO().slice(0, 7));
  addExpenses(sample.map(([title, amount, category, day]) => ({ title, amount, category, date: d(day) })));
  if (!state.budgets[month]) { state.budgets[month] = 10000; save(); render(); }
});

render();
