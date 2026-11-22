import { describe, it, expect } from "vitest";
import { editableRuns, FORMULA_COLS, cellValue, toIsoDate } from "@/lib/lead-columns";

describe("lead columns", () => {
  it("never writes formula columns", () => {
    editableRuns().forEach(([a, b]) => { for (let i = a; i <= b; i++) expect(FORMULA_COLS.has(i)).toBe(false); });
  });
  it("converts pt-BR dates", () => {
    expect(toIsoDate("05/11/2026")).toBe("2026-11-05");
    expect(cellValue("1º Contato (Data)", "2026-11-05")).toBe("=DATE(2026,11,5)");
  });
  it("sends money as a number", () => {
    expect(cellValue("Valor Fechado (R$)", "R$ 45.000,00")).toBe("45000");
  });
});
