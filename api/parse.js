// POST /api/parse  { text, today }  or  { image: base64, mimeType, today }
// Turns a sentence ("250 on chai yesterday, 120 auto") or a photo of a receipt / UPI screenshot into expenses.
import { CATEGORIES } from "./_lib/categories.js";
import { generateJSON } from "./_lib/gemini.js";
import { BadRequest, handle } from "./_lib/http.js";

const MAX_IMAGE_BASE64 = 3_000_000;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic"];

const SCHEMA = {
  type: "object",
  properties: {
    expenses: {
      type: "array",
      items: {
        type: "object",
        properties: {
          title: { type: "string", description: "Short merchant or item name, e.g. 'Swiggy order' or 'Auto to college'." },
          amount: { type: "number", description: "Amount paid in rupees, positive. For a receipt, the final total actually paid." },
          category: { type: "string", enum: CATEGORIES },
          date: { type: "string", description: "YYYY-MM-DD." },
          note: { type: "string", description: "Optional detail, e.g. the main items on a receipt. Empty if none." },
        },
        required: ["title", "amount", "category", "date", "note"],
      },
    },
    unreadable: { type: "boolean", description: "True if no spending could be found in the input." },
  },
  required: ["expenses", "unreadable"],
};

export const POST = handle(async ({ text, image, mimeType, today }) => {
  const day = /^\d{4}-\d{2}-\d{2}$/.test(today || "") ? today : new Date().toISOString().slice(0, 10);
  const parts = [];
  if (image) {
    if (typeof image !== "string" || image.length > MAX_IMAGE_BASE64) throw new BadRequest("That image is too large.");
    if (!IMAGE_TYPES.includes(mimeType)) throw new BadRequest("Use a JPG, PNG or WebP image.");
    parts.push({ inlineData: { mimeType, data: image } });
    parts.push({
      text:
        "This is a photo of a bill, receipt or payment screenshot. Return ONE expense for the total paid " +
        "(not one per line item), with the main items in the note. Use the date printed on it if visible.",
    });
  } else {
    const input = String(text || "").trim().slice(0, 1000);
    if (input.length < 2) throw new BadRequest("Type what you spent, e.g. '250 on lunch'.");
    parts.push({ text: `Message: ${input}` });
  }

  const result = await generateJSON({
    system:
      `You log personal expenses for a student in India. Today is ${day}. Amounts are in Indian rupees. ` +
      "Resolve relative dates ('yesterday', 'last Friday') against today; default to today. " +
      "Split a message into one expense per distinct purchase. Never invent amounts: skip anything without a clear amount. " +
      "Pick the closest category: Food is eating out and delivery; Groceries is supermarket and kirana; Bills is rent, phone, " +
      "electricity, subscriptions; Transport is auto, cab, metro, fuel; Travel is trains, flights and hotels.",
    parts,
    schema: SCHEMA,
    temperature: 0,
  });

  const expenses = (result.expenses || [])
    .filter((e) => Number.isFinite(e.amount) && e.amount > 0 && e.amount < 10_000_000)
    .map((e) => ({
      title: String(e.title).slice(0, 80),
      amount: Math.round(e.amount * 100) / 100,
      category: CATEGORIES.includes(e.category) ? e.category : "Other",
      date: /^\d{4}-\d{2}-\d{2}$/.test(e.date) && e.date <= day ? e.date : day,
      note: String(e.note || "").slice(0, 200),
    }));
  if (!expenses.length) {
    throw new BadRequest(image ? "Couldn't find a total in that image. Try a clearer photo." : "Couldn't find an amount in that. Try '250 on lunch'.");
  }
  return { expenses };
});
