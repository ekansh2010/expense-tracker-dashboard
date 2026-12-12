<div align="center">

# 💸 Expense Tracker with AI

### Type what you spent, snap a receipt, and let AI explain your month

**[Live demo → expense-tracker-ekansh.vercel.app](https://expense-tracker-ekansh.vercel.app)**

![HTML5](https://img.shields.io/badge/HTML5-E34F26?logo=html5&logoColor=white)
![CSS3](https://img.shields.io/badge/CSS3-1572B6?logo=css3&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-F7DF1E?logo=javascript&logoColor=black)
![Gemini](https://img.shields.io/badge/Google-Gemini-4285F4?logo=google&logoColor=white)
![Vercel](https://img.shields.io/badge/Vercel-Functions-000?logo=vercel)

<img src="image.png" alt="Expense Tracker dashboard with AI insights" width="820" />

</div>

---

## ✨ Features

| | Feature | How it works |
|---|---|---|
| 💬 | **Add by typing naturally** | "250 on chai and samosa yesterday, 120 auto" becomes two expenses with the right dates and categories |
| 🧾 | **Scan a receipt or UPI screenshot** | Gemini reads the image (multimodal) and returns the total actually paid, the date and the items |
| ✅ | **Review before saving** | Every AI result is shown as an editable row; nothing is saved until you confirm |
| 📊 | **AI monthly insights** | Spending pace vs budget, what stands out, and 2–3 realistic ways to save |
| 💰 | **Budget tracking** | Monthly budget, amount left and a progress meter that turns amber, then red |
| 🗂️ | **Category breakdown** | Totals and bars for 10 categories |
| 📅 | **Any month** | Switch months; data is saved in `localStorage` |

## 🧠 How the AI is built

- **The model never does the maths.** `api/insights.js` computes totals, category shares, daily average, projected month total and repeat spends in code (covered by unit tests), then asks Gemini only to *explain* those figures. This avoids the classic LLM arithmetic mistakes.
- **Structured output.** Both endpoints use Gemini's JSON schema mode, so responses are always valid, typed data. Categories are constrained to an enum.
- **Multimodal input.** Receipt photos are downscaled in the browser to ≤1600px JPEG (fast uploads, still readable) and sent to Gemini as inline image data.
- **Safe by default.** The API key lives only on the server (Vercel Functions). AI text is HTML-escaped before rendering. Inputs are size-capped and each IP is rate-limited.

```
browser (index.html + app.js, localStorage)
   │  POST /api/parse     { text | image }     → [{ title, amount, category, date, note }]
   │  POST /api/insights  { month, expenses }  → computeStats() → Gemini → { headline, observations, tips }
   ▼
Vercel Functions (api/*.js) ──► Gemini API
```

## 🚀 Run it

```bash
cp .env.example .env      # add GEMINI_API_KEY (free from aistudio.google.com)
npm run dev               # http://localhost:5180 (no dependencies to install)
npm test                  # unit tests for the spending maths
node tests/smoke-ai.mjs   # live check of the AI endpoints
```

**Deploy:** import the repo on Vercel and add `GEMINI_API_KEY` in Project → Settings → Environment Variables. The static page and the `api/` functions deploy together.

## 📁 Structure

```
index.html, style.css, app.js   # the dashboard
api/parse.js                     # text or receipt image → expenses
api/insights.js                  # stats in code + AI explanation
api/_lib/                        # Gemini client, request helpers, categories
dev-server.mjs                   # local server that runs api/ like Vercel
tests/                           # unit tests + AI smoke test
```

## 👤 Author

**Ekansh Singh** · [GitHub](https://github.com/ekansh2010) · [LinkedIn](https://www.linkedin.com/in/ekansh-singh-005887289/)
