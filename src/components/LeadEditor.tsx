import { useMemo, useState, type ReactNode } from "react";
import { DATE_FIELDS, MONEY_FIELDS, EDITABLE, toIsoDate, toNumberString } from "@/lib/lead-columns";
import type { Lead, Listas } from "@/lib/sheets.functions";

type Field = { key: string; label?: string; list?: string; type?: "textarea"; hint?: string };
const SECTIONS: { title: string; desc: string; fields: Field[] }[] = [
  { title: "Identificação do lead", desc: "Quem é o decisor e de onde ele veio.", fields: [
    { key: "Empresa" }, { key: "Nome do Contato (Decisor)", label: "Contato (decisor)" }, { key: "Cargo do Decisor", label: "Cargo" },
    { key: "Email", label: "E-mail" }, { key: "Telefone" }, { key: "Origem", list: "Origem" },
    { key: "Segmento / Nicho", label: "Segmento", list: "Segmento" }, { key: "Região (UF)", list: "Região (UF)" },
    { key: "Consultor (SDR)", label: "Consultor", list: "Consultor" }, { key: "Data de Entrada do Contato", label: "Entrada do contato" },
  ]},
  { title: "Jornada e follow-ups", desc: "As datas de D+2, D+5 e D+7 são calculadas pela planilha a partir do 1º contato.", fields: [
    { key: "1º Contato (Data)", label: "1º contato" }, { key: "Retorno do 1º Contato", label: "Retorno do 1º contato", list: "Retorno" },
    { key: "Retorno D+2", list: "Retorno" }, { key: "Retorno D+5", list: "Retorno" }, { key: "Retorno D+7", list: "Retorno" },
    { key: "Último Contato (Data)", label: "Último contato" },
  ]},
  { title: "Reunião e orçamento", desc: "Da primeira conversa ao retorno do orçamento.", fields: [
    { key: "1ª Reunião (Data)", label: "1ª reunião" }, { key: "Temperatura da Reunião", label: "Temperatura", list: "Temperatura" },
    { key: "Entrada de Orçamento (Data)", label: "Entrada de orçamento" }, { key: "Reunião de Briefing (Data)", label: "Reunião de briefing" },
    { key: "Pré-Produção (Data)", label: "Pré-produção" }, { key: "Retorno de Orçamento (Data)", label: "Retorno de orçamento" },
    { key: "Valor do Orçamento (R$) — custo do evento", label: "Valor do orçamento (R$)", hint: "Custo do evento." },
    { key: "Observações da 1ª Reunião", label: "Observações da 1ª reunião", type: "textarea" },
  ]},
  { title: "Fechamento e próxima ação", desc: "Status do job e o que fazer em seguida.", fields: [
    { key: "Job Fechado (Status)", label: "Status do job", list: "Job Fechado" }, { key: "Motivo da Perda", label: "Motivo da perda", list: "Motivo da Perda" },
    { key: "Data de Fechamento (Data)", label: "Data de fechamento" }, { key: "Valor Fechado (R$)", label: "Valor fechado (R$)" },
    { key: "Data do Evento (Data)", label: "Data do evento" }, { key: "Próxima Ação (Data)", label: "Próxima ação" },
    { key: "Próxima Ação (Descrição)", label: "Descrição da próxima ação", type: "textarea" },
  ]},
];

function initial(lead: Lead | null) {
  const v: Record<string, string> = {};
  EDITABLE.forEach((k) => {
    const raw = lead?.[k] ?? "";
    v[k] = DATE_FIELDS.has(k) ? toIsoDate(raw) : MONEY_FIELDS.has(k) ? toNumberString(raw) : raw;
  });
  if (!lead) { v["Job Fechado (Status)"] = "Em andamento"; v["Data de Entrada do Contato"] = new Date().toISOString().slice(0, 10); }
  return v;
}
const brl = (s: string) => { const n = Number(s) || 0; return "R$ " + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, "."); };

export function LeadEditor({ lead, listas, saving, onSave, onCancel, onDelete }: {
  lead: Lead | null; listas: Listas; saving: boolean;
  onSave: (v: Record<string, string>) => void; onCancel: () => void; onDelete?: (() => void) | undefined;
}) {
  const [v, setV] = useState(() => initial(lead));
  const set = (k: string, val: string) => setV((p) => ({ ...p, [k]: val }));
  const status = v["Job Fechado (Status)"] || "Em andamento";
  const temp = v["Temperatura da Reunião"];
  const days = useMemo(() => {
    const d = v["Último Contato (Data)"] || v["1º Contato (Data)"];
    return d ? Math.max(0, Math.floor((Date.now() - new Date(d + "T12:00:00").getTime()) / 864e5)) : null;
  }, [v]);
  const alerta = status === "Fechado" ? "Concluído" : status === "Perdido" ? "Encerrado" : days == null ? "Sem contato" : days <= 2 ? "Em dia" : days <= 5 ? "Atenção" : "Atrasado";
  const alertaCls = alerta === "Atrasado" ? "bg-destructive/15 text-destructive" : alerta === "Atenção" ? "bg-warning/20 text-plum-deep" : "bg-success/15 text-success";

  const submit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!v["Empresa"]?.trim() && !v["Nome do Contato (Decisor)"]?.trim()) return;
    onSave(v);
  };

  return (
    <form onSubmit={submit} className="space-y-6">
      <div className="panel-card p-5">
        <button type="button" onClick={onCancel} className="rounded-xl border border-border bg-card px-5 py-3 font-display text-base font-bold text-plum transition hover:bg-secondary">← Voltar para a lista</button>
      </div>
      <div className="grid gap-6 lg:grid-cols-[1fr_340px]">
        <div className="space-y-6">
          {SECTIONS.map((s) => (
            <section key={s.title} className="panel-card p-5 md:p-6">
              <h2 className="flex items-center gap-2 font-display text-lg font-bold text-plum-deep"><span className="h-4 w-1.5 rounded-full bg-grad" />{s.title}</h2>
              <p className="mb-5 mt-1 text-sm text-muted-foreground">{s.desc}</p>
              <div className="grid gap-4 sm:grid-cols-2 md:grid-cols-3">
                {s.fields.map((f) => (
                  <Labeled key={f.key} label={f.label ?? f.key} hint={f.hint} wide={f.type === "textarea"}>
                    {f.type === "textarea" ? (
                      <textarea value={v[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} rows={3} className="field min-h-[88px] py-2.5" />
                    ) : f.list ? (
                      <select value={v[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)} className="field">
                        <option value="">Selecione</option>
                        {[...new Set([...(listas[f.list] ?? []), ...(v[f.key] ? [v[f.key]!] : [])])].map((o) => <option key={o}>{o}</option>)}
                      </select>
                    ) : (
                      <input value={v[f.key] ?? ""} onChange={(e) => set(f.key, e.target.value)}
                        type={DATE_FIELDS.has(f.key) ? "date" : MONEY_FIELDS.has(f.key) ? "number" : f.key === "Email" ? "email" : "text"}
                        min={MONEY_FIELDS.has(f.key) ? 0 : undefined} step={MONEY_FIELDS.has(f.key) ? "0.01" : undefined}
                        required={f.key === "Empresa"} className="field" />
                    )}
                  </Labeled>
                ))}
              </div>
            </section>
          ))}
          <div className="panel-card flex flex-wrap items-center gap-3 p-5">
            <button type="submit" disabled={saving} className="rounded-xl bg-grad px-6 py-3 font-display text-sm font-bold text-primary-foreground shadow-md transition hover:opacity-90 disabled:opacity-60">{saving ? "Salvando…" : lead ? "Salvar alterações" : "Salvar lead"}</button>
            <button type="button" onClick={onCancel} className="rounded-xl border border-border bg-card px-5 py-3 font-display text-sm font-bold text-plum hover:bg-secondary">Cancelar</button>
            {onDelete && <button type="button" onClick={onDelete} className="ml-auto rounded-xl border border-destructive/30 bg-destructive/10 px-5 py-3 font-display text-sm font-bold text-destructive hover:bg-destructive/15">Excluir lead</button>}
          </div>
        </div>
        <aside className="space-y-6 lg:sticky lg:top-6 lg:self-start">
          <div className="hero-band rounded-3xl p-6 text-primary-foreground shadow-lg">
            <p className="relative z-10 text-xs font-extrabold uppercase tracking-[0.12em]">{lead ? "Editando lead" : "Novo lead"}</p>
            <p className="relative z-10 mt-3 font-display text-2xl font-extrabold leading-tight">{v["Empresa"] || "—"}</p>
            <p className="relative z-10 text-sm opacity-90">{v["Nome do Contato (Decisor)"] || "Contato não informado"}</p>
            <div className="relative z-10 mt-4 grid grid-cols-2 gap-2 text-sm">
              <Pill label="Orçado" value={v["Valor do Orçamento (R$) — custo do evento"] ? brl(v["Valor do Orçamento (R$) — custo do evento"]!) : "—"} />
              <Pill label="Fechado" value={v["Valor Fechado (R$)"] ? brl(v["Valor Fechado (R$)"]!) : "—"} />
              <Pill label="Status" value={status} />
              <Pill label="Temperatura" value={temp || "—"} />
            </div>
          </div>
          <section className="panel-card p-5">
            <h2 className="flex items-center gap-2 font-display text-base font-bold text-plum-deep"><span className="h-4 w-1.5 rounded-full bg-grad" />Situação do follow-up</h2>
            <p className="mb-3 mt-1 text-sm text-muted-foreground">{lead?.["Etapa Atual"] ? `Etapa atual: ${lead["Etapa Atual"]}` : "A etapa é calculada pela planilha ao salvar."}</p>
            <span className={`inline-flex rounded-full px-3 py-1 text-xs font-bold ${alertaCls}`}>{alerta}</span>
            <p className="mt-2 text-sm text-muted-foreground">{days == null ? "Nenhum contato registrado ainda." : `${days} dia(s) desde o último contato.`}</p>
          </section>
        </aside>
      </div>
    </form>
  );
}

function Labeled({ label, hint, wide, children }: { label: string; hint?: string | undefined; wide?: boolean; children: ReactNode }) {
  return (
    <label className={`flex flex-col gap-1.5 ${wide ? "sm:col-span-2 md:col-span-3" : ""}`}>
      <span className="font-display text-xs font-extrabold uppercase tracking-wide text-plum">{label}</span>
      {children}
      {hint && <span className="text-xs text-muted-foreground">{hint}</span>}
    </label>
  );
}
function Pill({ label, value }: { label: string; value: string }) {
  return <div className="rounded-xl bg-plum-deep/35 px-3 py-2"><p className="text-[10px] font-bold uppercase opacity-80">{label}</p><p className="truncate font-bold">{value}</p></div>;
}
