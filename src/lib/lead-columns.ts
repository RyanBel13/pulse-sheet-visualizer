// Spreadsheet column layout for '1. Prospecção'. Formula columns (ARRAYFORMULA in row 2) are never written.
export const HEADERS = [
  "Nome do Contato (Decisor)","Empresa","Cargo do Decisor","Email","Telefone","Origem","Segmento / Nicho","Região (UF)","Consultor (SDR)","Data de Entrada do Contato",
  "1º Contato (Data)","Retorno do 1º Contato","Follow-up D+2 (Data)","Retorno D+2","Follow-up D+5 (Data)","Retorno D+5","Follow-up D+7 (Data)","Retorno D+7","1ª Reunião (Data)","Temperatura da Reunião",
  "Observações da 1ª Reunião","Entrada de Orçamento (Data)","Reunião de Briefing (Data)","Pré-Produção (Data)","Retorno de Orçamento (Data)","Valor do Orçamento (R$) — custo do evento","Data de Fechamento (Data)","Valor Fechado (R$)","Data do Evento (Data)","Mês do Evento",
  "Job Fechado (Status)","Etapa Atual","Último Contato (Data)","Motivo da Perda","Próxima Ação (Data)","Próxima Ação (Descrição)","Mês de Entrada","Mês de Fechamento","Dias desde o Último Contato","Alerta de Follow-up",
] as const;
export const FORMULA_COLS = new Set([12, 14, 16, 29, 31, 36, 37, 38, 39]);
export const EDITABLE: string[] = HEADERS.filter((_, i) => !FORMULA_COLS.has(i));
export const DATE_FIELDS: Set<string> = new Set<string>(HEADERS.filter((h) => h.includes("(Data)") || h === "Data de Entrada do Contato"));
export const MONEY_FIELDS = new Set(["Valor do Orçamento (R$) — custo do evento", "Valor Fechado (R$)"]);
export const colLetter = (i: number) => (i < 26 ? "" : String.fromCharCode(64 + Math.floor(i / 26))) + String.fromCharCode(65 + (i % 26));

/** Contiguous runs of editable columns, e.g. [[0,11],[13,13],...] */
export function editableRuns(): [number, number][] {
  const runs: [number, number][] = [];
  HEADERS.forEach((_, i) => {
    if (FORMULA_COLS.has(i)) return;
    const last = runs[runs.length - 1];
    if (last && last[1] === i - 1) last[1] = i; else runs.push([i, i]);
  });
  return runs;
}

/** dd/mm/yyyy -> yyyy-mm-dd (for date inputs); passes ISO through. */
export function toIsoDate(s: string) {
  const m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(s.trim());
  if (m) return `${m[3]}-${m[2]!.padStart(2, "0")}-${m[1]!.padStart(2, "0")}`;
  return /^\d{4}-\d{2}-\d{2}$/.test(s.trim()) ? s.trim() : "";
}
/** "R$ 45.000,00" -> "45000" */
export function toNumberString(s: string) {
  const n = Number((s ?? "").replace(/[^\d,-]/g, "").replace(",", "."));
  return s && !Number.isNaN(n) && n !== 0 ? String(n) : "";
}
/** Build the cell value to send for a field (dates as Sheets DATE formula so locale never matters). */
export function cellValue(field: string, v: string) {
  const val = (v ?? "").trim();
  if (!val) return "";
  if (DATE_FIELDS.has(field)) {
    const iso = toIsoDate(val);
    if (!iso) return val;
    const [y, m, d] = iso.split("-").map(Number);
    return `=DATE(${y},${m},${d})`;
  }
  if (MONEY_FIELDS.has(field)) return toNumberString(val) || val;
  return val;
}
