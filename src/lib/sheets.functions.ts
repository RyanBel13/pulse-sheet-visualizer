import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { HEADERS, editableRuns, colLetter, cellValue } from "./lead-columns";

const SHEET_ID = "1JzU2-new1UnbYyKd-UzjsP20vmj_GP5WPWGpd1jDLKo";
const TAB = "'1. Prospecção'";
const GATEWAY = `https://connector-gateway.lovable.dev/google_sheets/v4/spreadsheets/${SHEET_ID}`;

export type Lead = Record<string, string> & { _row?: string };
export type Listas = Record<string, string[]>;

function headers() {
  const lovableKey = process.env["LOVABLE_API_KEY"];
  const sheetsKey = process.env["GOOGLE_SHEETS_API_KEY"];
  if (!lovableKey || !sheetsKey) throw new Error("Conexão com Google Sheets não configurada");
  return { Authorization: `Bearer ${lovableKey}`, "X-Connection-Api-Key": sheetsKey, "Content-Type": "application/json" };
}
async function ok(res: Response) {
  if (!res.ok) {
    const body = await res.text();
    console.error(`Sheets [${res.status}]: ${body}`);
    throw new Error(`Falha ao acessar a planilha [${res.status}]`);
  }
  return res.json();
}

export const getProspeccao = createServerFn({ method: "GET" }).handler(async () => {
  const data = (await ok(await fetch(
    `${GATEWAY}/values:batchGet?ranges=${TAB}!A1:AN1000&ranges=Listas!A1:J60`, { headers: headers() },
  ))) as { valueRanges: { values?: string[][] }[] };
  const [header = [], ...rows] = data.valueRanges[0]?.values ?? [];
  const leads: Lead[] = [];
  rows.forEach((r, i) => {
    if (!(r[0] ?? "").trim() && !(r[1] ?? "").trim()) return;
    const l: Lead = Object.fromEntries(header.map((h, j) => [h, (r[j] ?? "").trim()]));
    l._row = String(i + 2);
    leads.push(l);
  });
  const lv = data.valueRanges[1]?.values ?? [];
  const listas: Listas = {};
  (lv[0] ?? []).forEach((h, j) => { listas[h] = lv.slice(1).map((r) => (r[j] ?? "").trim()).filter(Boolean); });
  return { leads, listas, updatedAt: new Date().toISOString() };
});

async function writeRow(row: number, values: Record<string, string>) {
  const body = {
    valueInputOption: "USER_ENTERED",
    data: editableRuns().map(([a, b]) => ({
      range: `${TAB}!${colLetter(a)}${row}:${colLetter(b)}${row}`,
      values: [HEADERS.slice(a, b + 1).map((h) => cellValue(h, values[h] ?? ""))],
    })),
  };
  await ok(await fetch(`${GATEWAY}/values:batchUpdate`, { method: "POST", headers: headers(), body: JSON.stringify(body) }));
}

const saveSchema = z.object({
  row: z.number().int().min(2).max(1000).nullable(),
  values: z.record(z.string().max(2000)),
});

export const saveLead = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => saveSchema.parse(d))
  .handler(async ({ data }) => {
    if (!(data.values["Empresa"] ?? "").trim() && !(data.values["Nome do Contato (Decisor)"] ?? "").trim())
      throw new Error("Informe ao menos a empresa ou o contato");
    let row = data.row;
    if (row == null) {
      const r = (await ok(await fetch(`${GATEWAY}/values/${TAB}!A2:B1000`, { headers: headers() }))) as { values?: string[][] };
      const vals = r.values ?? [];
      let idx = vals.findIndex((x) => !(x[0] ?? "").trim() && !(x[1] ?? "").trim());
      if (idx === -1) idx = vals.length;
      row = idx + 2;
      if (row > 1000) throw new Error("A planilha está cheia (1000 linhas)");
    }
    await writeRow(row, data.values);
    return { row };
  });

export const deleteLead = createServerFn({ method: "POST" })
  .inputValidator((d: unknown) => z.object({ row: z.number().int().min(2).max(1000) }).parse(d))
  .handler(async ({ data }) => {
    // Clears only typed-in cells; formula columns and row structure stay intact.
    await writeRow(data.row, {});
    return { ok: true };
  });
