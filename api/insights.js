// POST /api/insights  { month: "2026-12", budget, expenses: [{ title, amount, category, date }] }
// The server does every calculation; the model only explains numbers it is given (LLMs are bad at arithmetic).
import { CATEGORIES } from "./_lib/categories.js";
import { generateJSON } from "./_lib/gemini.js";
import { BadRequest, handle } from "./_lib/http.js";

const SCHEMA = {
  type: "object",
  properties: {
    headline: { type: "string", description: "One sentence verdict on the month, under 15 words." },
    observations: {
      type: "array",
      items: { type: "string" },
      description: "2-4 specific observations that quote the given figures (categories, merchants, days, pace vs budget).",
    },
    tips: {
      type: "array",
      items: { type: "string" },
      description: "2-3 concrete, realistic actions for a student, each with an estimated monthly saving in rupees.",
    },
  },
  required: ["headline", "observations", "tips"],
};

const inr = (n) => "₹" + Math.round(n).toLocaleString("en-IN");

export function computeStats({ month, budget, expenses }, today = new Date()) {
  const inMonth = expenses.filter((e) => e.date.startsWith(month));
  const total = inMonth.reduce((s, e) => s + e.amount, 0);
  const byCategory = Object.fromEntries(CATEGORIES.map((c) => [c, 0]));
  const byTitle = {};
  for (const e of inMonth) {
    byCategory[e.category] = (byCategory[e.category] || 0) + e.amount;
    const key = e.title.trim().toLowerCase();
    byTitle[key] = byTitle[key] || { title: e.title, count: 0, total: 0 };
    byTitle[key].count += 1;
    byTitle[key].total += e.amount;
  }
  const [y, m] = month.split("-").map(Number);
  const daysInMonth = new Date(y, m, 0).getDate();
  const isCurrent = today.getFullYear() === y && today.getMonth() + 1 === m;
  const daysElapsed = isCurrent ? today.getDate() : daysInMonth;
  const projected = isCurrent ? (total / daysElapsed) * daysInMonth : total;

  return {
    month,
    transactions: inMonth.length,
    total,
    budget: budget || null,
    budgetUsedPct: budget ? Math.round((total / budget) * 100) : null,
    daysElapsed,
    daysInMonth,
    dailyAverage: total / Math.max(daysElapsed, 1),
    projectedMonthTotal: projected,
    categories: Object.entries(byCategory)
      .filter(([, v]) => v > 0)
      .sort((a, b) => b[1] - a[1])
      .map(([name, amount]) => ({ name, amount, share: Math.round((amount / total) * 100) })),
    repeatSpends: Object.values(byTitle).filter((t) => t.count >= 2).sort((a, b) => b.total - a.total).slice(0, 5),
    largest: [...inMonth].sort((a, b) => b.amount - a.amount).slice(0, 3).map(({ title, amount, date }) => ({ title, amount, date })),
  };
}

function describe(s) {
  return [
    `Month: ${s.month} (day ${s.daysElapsed} of ${s.daysInMonth})`,
    `Spent: ${inr(s.total)} over ${s.transactions} transactions; daily average ${inr(s.dailyAverage)}`,
    s.budget ? `Budget: ${inr(s.budget)} (${s.budgetUsedPct}% used); projected month total ${inr(s.projectedMonthTotal)}` : "No budget set",
    `By category: ${s.categories.map((c) => `${c.name} ${inr(c.amount)} (${c.share}%)`).join(", ")}`,
    s.repeatSpends.length ? `Repeat spends: ${s.repeatSpends.map((r) => `${r.title} ×${r.count} = ${inr(r.total)}`).join(", ")}` : "",
    `Largest: ${s.largest.map((l) => `${l.title} ${inr(l.amount)} on ${l.date}`).join(", ")}`,
  ].filter(Boolean).join("\n");
}

export const POST = handle(async ({ month, budget, expenses }) => {
  if (!/^\d{4}-\d{2}$/.test(month || "")) throw new BadRequest("Pick a month.");
  if (!Array.isArray(expenses)) throw new BadRequest("No expenses sent.");
  const clean = expenses.slice(0, 1000).map((e) => ({
    title: String(e.title || "Expense").slice(0, 80),
    amount: Number(e.amount) || 0,
    category: CATEGORIES.includes(e.category) ? e.category : "Other",
    date: String(e.date || ""),
  })).filter((e) => e.amount > 0);
  const stats = computeStats({ month, budget: Number(budget) || 0, expenses: clean });
  if (stats.transactions < 3) throw new BadRequest("Add at least 3 expenses this month to get insights.");

  const advice = await generateJSON({
    system:
      "You are a friendly, practical money coach for a college student in India. Use ONLY the figures given; " +
      "do not calculate new totals except simple savings estimates. Be specific and kind, never preachy. " +
      "Use the ₹ symbol with Indian digit grouping.",
    parts: [{ text: describe(stats) }],
    schema: SCHEMA,
    temperature: 0.5,
  });
  return { stats, ...advice };
});
