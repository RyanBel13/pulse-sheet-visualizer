import { createServerFn } from "@tanstack/react-start";

const SHEET_ID = "1JzU2-new1UnbYyKd-UzjsP20vmj_GP5WPWGpd1jDLKo";
const RANGE = "'1. Prospecção'!A1:AN1000";

export type Lead = Record<string, string>;

export const getProspeccao = createServerFn({ method: "GET" }).handler(async () => {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const sheetsKey = process.env["GOOGLE_SHEETS_API_KEY"];
  if (!lovableKey || !sheetsKey) throw new Error("Conexão com Google Sheets não configurada");
  const res = await fetch(
    `https://connector-gateway.lovable.dev/google_sheets/v4/spreadsheets/${SHEET_ID}/values/${RANGE}`,
    { headers: { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": sheetsKey } },
  );
  if (!res.ok) throw new Error(`Falha ao ler planilha [${res.status}]: ${await res.text()}`);
  const data = (await res.json()) as { values?: string[][] };
  const [header = [], ...rows] = data.values ?? [];
  const leads: Lead[] = rows
    .filter((r) => (r[0] ?? "").trim() || (r[1] ?? "").trim())
    .map((r) => Object.fromEntries(header.map((h, i) => [h, (r[i] ?? "").trim()])));
  return { leads, updatedAt: new Date().toISOString() };
});
