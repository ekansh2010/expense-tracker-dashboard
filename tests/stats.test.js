import { test } from "node:test";
import assert from "node:assert/strict";
import { computeStats } from "../api/insights.js";

const expenses = [
  { title: "Chai", amount: 60, category: "Food", date: "2026-12-01" },
  { title: "chai", amount: 60, category: "Food", date: "2026-12-03" },
  { title: "Metro", amount: 500, category: "Transport", date: "2026-12-02" },
  { title: "Old", amount: 999, category: "Shopping", date: "2026-11-30" },
];

test("totals, categories and repeat spends use only the chosen month", () => {
  const s = computeStats({ month: "2026-12", budget: 1000, expenses }, new Date("2026-12-10T12:00"));
  assert.equal(s.total, 620);
  assert.equal(s.transactions, 3);
  assert.equal(s.budgetUsedPct, 62);
  assert.deepEqual(s.categories.map((c) => c.name), ["Transport", "Food"]);
  assert.equal(s.repeatSpends[0].count, 2);
  assert.equal(s.daysElapsed, 10);
  assert.equal(Math.round(s.projectedMonthTotal), 1922); // 62/day × 31
});

test("a past month is not projected", () => {
  const s = computeStats({ month: "2026-11", budget: 0, expenses }, new Date("2026-12-10"));
  assert.equal(s.projectedMonthTotal, 999);
  assert.equal(s.budgetUsedPct, null);
});
