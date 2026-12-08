// Weekly Check-In API
// GET  /api/entries  -> every saved check-in, newest first
// POST /api/entries  -> validate and save one check-in
// Data lives in Netlify Blobs (a key-value store built into Netlify),
// so every user sees the same entries and they survive reloads and redeploys.
import { getStore } from "@netlify/blobs";

export const config = { path: "/api/entries" };

const LIMITS = { name: 80, team: 80, text: 2000, toolName: 80, toolDesc: 500, link: 300 };
const MAX_TOOLS = 10;

const clean = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");

function validate(body) {
  const errors = [];
  const entry = {
    name: clean(body.name, LIMITS.name),
    team: clean(body.team, LIMITS.team),
    weekOf: clean(body.weekOf, 10),
    accomplishments: clean(body.accomplishments, LIMITS.text),
    goals: clean(body.goals, LIMITS.text),
    blockers: clean(body.blockers, LIMITS.text),
    tools: [],
  };

  if (!entry.name) errors.push("Your name is required.");
  if (!entry.team) errors.push("Team or department is required.");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(entry.weekOf)) errors.push("Week of must be a date.");
  if (!entry.accomplishments) errors.push("Weekly accomplishments are required.");
  if (!entry.goals) errors.push("Goals for the upcoming week are required.");
  if (!entry.blockers) errors.push("Challenges / blockers are required (write \"None\" if there are none).");

  const tools = Array.isArray(body.tools) ? body.tools.slice(0, MAX_TOOLS) : [];
  if (tools.length === 0) errors.push("Add at least one tool or technology you evaluated.");
  tools.forEach((t, i) => {
    const tool = {
      name: clean(t?.name, LIMITS.toolName),
      description: clean(t?.description, LIMITS.toolDesc),
      link: clean(t?.link, LIMITS.link),
      rating: Number(t?.rating),
    };
    const n = i + 1;
    if (!tool.name) errors.push(`Tool ${n}: name is required.`);
    if (!tool.description) errors.push(`Tool ${n}: short description is required.`);
    if (tool.link && !/^https?:\/\/\S+$/i.test(tool.link)) errors.push(`Tool ${n}: link must start with http:// or https://`);
    if (!Number.isInteger(tool.rating) || tool.rating < 1 || tool.rating > 5) errors.push(`Tool ${n}: pick a rating from 1 to 5 stars.`);
    entry.tools.push(tool);
  });

  return { entry, errors };
}

export default async (req) => {
  const store = getStore({ name: "weekly-checkins", consistency: "strong" });

  if (req.method === "GET") {
    const { blobs } = await store.list();
    const entries = (await Promise.all(blobs.map((b) => store.get(b.key, { type: "json" })))).filter(Boolean);
    entries.sort((a, b) => b.submittedAt.localeCompare(a.submittedAt));
    return Response.json(entries, { headers: { "Cache-Control": "no-store" } });
  }

  if (req.method === "POST") {
    let body;
    try {
      body = await req.json();
    } catch {
      return Response.json({ errors: ["The request was not valid JSON."] }, { status: 400 });
    }
    const { entry, errors } = validate(body || {});
    if (errors.length) return Response.json({ errors }, { status: 400 });

    entry.id = crypto.randomUUID();
    entry.submittedAt = new Date().toISOString();
    // Key starts with the timestamp so entries list in time order.
    await store.setJSON(`${entry.submittedAt}_${entry.id}`, entry);
    return Response.json(entry, { status: 201 });
  }

  return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, POST" } });
};
