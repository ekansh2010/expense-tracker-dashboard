// Live AI check (needs GEMINI_API_KEY in .env): node tests/smoke-ai.mjs [receipt.jpg]
import { readFileSync } from "node:fs";
for (const l of readFileSync(".env", "utf8").split(/\r?\n/)) { const m = l.match(/^([A-Z_]+)=(.*)$/); if (m) process.env[m[1]] ??= m[2]; }
const { POST: parse } = await import("../api/parse.js");
const { POST: insights } = await import("../api/insights.js");
const call = async (fn, body) => (await fn(new Request("http://x", { method: "POST", body: JSON.stringify(body) }))).json();

let t = Date.now();
console.log("TEXT", Date.now() - t, JSON.stringify(await call(parse, { text: "250 on chai and samosa yesterday, 120 auto to college and netflix 199", today: "2026-12-06" })));
if (process.argv[2]) {
  t = Date.now();
  const r = await call(parse, { image: readFileSync(process.argv[2]).toString("base64"), mimeType: "image/jpeg", today: "2026-12-06" });
  console.log(`RECEIPT (${Date.now() - t} ms)`, JSON.stringify(r));
}
console.log("NO AMOUNT", JSON.stringify(await call(parse, { text: "went to the mall", today: "2026-12-06" })));
const ex = [["Swiggy",340,"Food",1],["Swiggy",520,"Food",3],["Swiggy",290,"Food",5],["Metro",500,"Transport",2],["Amazon headphones",1899,"Shopping",4],["Jio",299,"Bills",5]]
  .map(([title, amount, category, d]) => ({ title, amount, category, date: `2026-12-0${d}` }));
t = Date.now();
const ins = await call(insights, { month: "2026-12", budget: 6000, expenses: ex });
console.log(`INSIGHTS (${Date.now() - t} ms)`, JSON.stringify({ headline: ins.headline, observations: ins.observations, tips: ins.tips, total: ins.stats?.total, error: ins.error }, null, 1));
