// Liest Screenshots aus Apple Health/Fitness/Watch oder Oura mit Claude aus.
// Geheimnisse (in Supabase unter Edge Functions -> Secrets):
//   ANTHROPIC_API_KEY  – API-Schlüssel von platform.claude.com
//   APP_ACCESS_CODE    – frei gewählter Zugangscode, den man in der App einträgt
import Anthropic from "npm:@anthropic-ai/sdk@1.25.0";
import { jsonSchemaOutputFormat } from "npm:@anthropic-ai/sdk@1.25.0/helpers/json-schema";

const ALLOWED_ORIGINS = ["https://nxnacandor.github.io"];
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MEDIA_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
type MediaType = typeof MEDIA_TYPES[number];

const nullableInt = { anyOf: [{ type: "integer" }, { type: "null" }] } as const;
const nullableStr = { anyOf: [{ type: "string" }, { type: "null" }] } as const;
const SCHEMA = {
  type: "object",
  properties: {
    source: { type: "string", description: "App, aus der der Screenshot stammt, z. B. Apple Fitness, Apple Health, Oura" },
    date: { ...nullableStr, description: "Datum des angezeigten Tages als YYYY-MM-DD, nur wenn sichtbar oder eindeutig (z. B. 'Heute' -> null)" },
    steps: { ...nullableInt, description: "Schritte des Tages, nur wenn sichtbar" },
    active_kcal: { ...nullableInt, description: "Aktive Kalorien / Aktivkalorien / Aktive Energie des Tages in kcal, nur wenn sichtbar" },
    workouts: {
      type: "array",
      items: {
        type: "object",
        properties: {
          name: { type: "string", description: "Name des Trainings wie angezeigt" },
          duration_minutes: { ...nullableInt, description: "Dauer in ganzen Minuten" },
          active_kcal: { ...nullableInt, description: "Aktive Kalorien dieses Trainings, nur wenn sichtbar" },
          compendium_code: { ...nullableStr, description: "Passender Code aus der Liste, sonst null" },
        },
        required: ["name", "duration_minutes", "active_kcal", "compendium_code"],
        additionalProperties: false,
      },
    },
    notes: { type: "string", description: "Kurzer Hinweis auf Deutsch, falls etwas unklar oder unlesbar war, sonst leer" },
  },
  required: ["source", "date", "steps", "active_kcal", "workouts", "notes"],
  additionalProperties: false,
} as const;

const SYSTEM = `Du liest Screenshots von Fitness-Apps (Apple Fitness, Apple Health, Apple Watch, Oura) aus, deutsch oder englisch.
Übernimm nur Werte, die im Bild tatsächlich zu sehen sind. Rechne nichts aus und schätze nichts; fehlt ein Wert, gib null zurück.
- steps: Schrittzahl des Tages ("Schritte", "Steps").
- active_kcal: aktive Kalorien des Tages ("Aktivkalorien", "Aktive Energie", "Bewegen"-Ring in kcal, "Active Energy", Oura "Aktivitätskalorien"/"Active calories"). Nicht die Gesamtkalorien ("Gesamtverbrauch", "Total burn").
- workouts: jedes sichtbare Training mit Dauer in Minuten (1:15:00 = 75). compendium_code nur, wenn ein Eintrag der Liste eindeutig passt.
- date: nur ein eindeutig sichtbares Datum. Relative Angaben wie "Heute" -> null.`;

function cors(origin: string | null) {
  const allow = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ALLOWED_ORIGINS[0];
  return {
    "Access-Control-Allow-Origin": allow,
    "Access-Control-Allow-Headers": "content-type, x-access-code",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Vary": "Origin",
  };
}
function json(body: unknown, status: number, origin: string | null) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors(origin), "Content-Type": "application/json" } });
}

const client = new Anthropic(); // liest ANTHROPIC_API_KEY

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin");
  if (req.method === "OPTIONS") return new Response(null, { status: 204, headers: cors(origin) });
  if (req.method !== "POST") return json({ error: "Nur POST erlaubt." }, 405, origin);

  const code = Deno.env.get("APP_ACCESS_CODE");
  if (!code || req.headers.get("x-access-code") !== code) return json({ error: "Zugangscode falsch." }, 401, origin);

  let body: { image?: string; media_type?: string; activities?: { code: string; name: string }[] };
  try { body = await req.json(); } catch { return json({ error: "Ungültige Anfrage." }, 400, origin); }
  const image = body.image ?? "";
  const mediaType = body.media_type as MediaType;
  if (!image || !MEDIA_TYPES.includes(mediaType)) return json({ error: "Bild fehlt oder Format nicht unterstützt." }, 400, origin);
  if (image.length * 0.75 > MAX_IMAGE_BYTES) return json({ error: "Bild ist zu groß." }, 413, origin);
  const list = (body.activities ?? []).slice(0, 200).map((a) => `${String(a.code).slice(0, 8)}: ${String(a.name).slice(0, 80)}`).join("\n");

  try {
    const response = await client.beta.messages.create({
      model: "claude-opus-5-6",
      max_tokens: 4000,
      betas: ["server-side-fallback-2026-07-01"],
      fallbacks: "default",
      output_config: { effort: "low", format: jsonSchemaOutputFormat(SCHEMA) },
      system: SYSTEM,
      messages: [{
        role: "user",
        content: [
          { type: "image", source: { type: "base64", media_type: mediaType, data: image } },
          { type: "text", text: `Aktivitätsliste (Code: Name):\n${list}\n\nLies den Screenshot aus.` },
        ],
      }],
    });
    if (response.stop_reason !== "end_turn") {
      return json({ error: `Der Screenshot konnte nicht ausgelesen werden (${response.stop_reason}). Bitte erneut versuchen.` }, 422, origin);
    }
    const text = response.content.map((b) => (b.type === "text" ? b.text : "")).join("");
    return json(JSON.parse(text), 200, origin);
  } catch (err) {
    if (err instanceof Anthropic.AuthenticationError) return json({ error: "Der API-Schlüssel in Supabase ist ungültig." }, 502, origin);
    if (err instanceof Anthropic.RateLimitError) return json({ error: "Gerade zu viele Anfragen. Bitte gleich nochmal." }, 429, origin);
    if (err instanceof Anthropic.APIError) return json({ error: `Fehler beim Auslesen (${err.status}).` }, 502, origin);
    if (err instanceof SyntaxError) return json({ error: "Antwort war unvollständig. Bitte erneut versuchen." }, 502, origin);
    return json({ error: "Unbekannter Fehler." }, 500, origin);
  }
});
