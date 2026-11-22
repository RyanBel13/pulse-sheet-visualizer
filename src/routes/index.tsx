import { createFileRoute } from "@tanstack/react-router";
import { queryOptions, useSuspenseQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  Bar, BarChart, CartesianGrid, Cell, Pie, PieChart, ResponsiveContainer, Tooltip, XAxis, YAxis,
} from "recharts";
import { RefreshCw, Pencil, Trash2, Plus } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getProspeccao, saveLead, deleteLead, type Lead } from "@/lib/sheets.functions";
import { LeadEditor } from "@/components/LeadEditor";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog";

const prospQuery = queryOptions({
  queryKey: ["prospeccao"],
  queryFn: () => getProspeccao(),
  staleTime: 5 * 60_000,
});

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "Painel de Prospecção · SIM Promoboo" },
      { name: "description", content: "Funil, conversão e follow-ups da prospecção comercial Promoboo · O Salto." },
      { property: "og:title", content: "Painel de Prospecção · SIM Promoboo" },
      { property: "og:description", content: "Funil, conversão e follow-ups da prospecção comercial Promoboo." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  loader: ({ context }) => context.queryClient.ensureQueryData(prospQuery),
  component: Index,
});

const MESES = ["Janeiro","Fevereiro","Março","Abril","Maio","Junho","Julho","Agosto","Setembro","Outubro","Novembro","Dezembro"];
const COLORS = ["var(--chart-1)","var(--chart-2)","var(--chart-3)","var(--chart-4)","var(--chart-5)"];
const money = (s?: string) => Number((s ?? "").replace(/[^\d,]/g, "").replace(",", ".")) || 0;
const brl = (n: number) => "R$ " + String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ".");
const count = (leads: Lead[], key: string) => {
  const m = new Map<string, number>();
  leads.forEach((l) => { const v = l[key] || "Não informado"; m.set(v, (m.get(v) ?? 0) + 1); });
  return [...m].map(([name, value]) => ({ name, value })).sort((a, b) => b.value - a.value);
};
const uniq = (leads: Lead[], key: string) => [...new Set(leads.map((l) => l[key]).filter(Boolean))].sort() as string[];

const TABS = ["Visão Geral", "Funil", "Leads", "Alertas"] as const;

function Index() {
  const { data } = useSuspenseQuery(prospQuery);
  const qc = useQueryClient();
  const [tab, setTab] = useState<(typeof TABS)[number]>("Visão Geral");
  const [sdr, setSdr] = useState(""); const [mes, setMes] = useState(""); const [uf, setUf] = useState("");
  const [refreshing, setRefreshing] = useState(false);
  const [editing, setEditing] = useState<Lead | null | undefined>(undefined);
  const [toDelete, setToDelete] = useState<Lead | null>(null);
  const [saving, setSaving] = useState(false);
  const saveFn = useServerFn(saveLead);
  const deleteFn = useServerFn(deleteLead);
  const all = data.leads;
  const leads = useMemo(() => all.filter((l) =>
    (!sdr || l["Consultor (SDR)"] === sdr) && (!mes || l["Mês de Entrada"] === mes) && (!uf || l["Região (UF)"] === uf)), [all, sdr, mes, uf]);

  const k = useMemo(() => {
    const reunioes = leads.filter((l) => l["1ª Reunião (Data)"]).length;
    const orcs = leads.filter((l) => money(l["Valor do Orçamento (R$) — custo do evento"]) > 0);
    const ganhos = leads.filter((l) => l["Job Fechado (Status)"] === "Fechado");
    const perdidos = leads.filter((l) => l["Job Fechado (Status)"] === "Perdido").length;
    const fechado = ganhos.reduce((s, l) => s + money(l["Valor Fechado (R$)"]), 0);
    return {
      total: leads.length, reunioes, orcs: orcs.length,
      pipeline: orcs.reduce((s, l) => s + money(l["Valor do Orçamento (R$) — custo do evento"]), 0),
      ganhos: ganhos.length, perdidos, fechado,
      conv: leads.length ? Math.round((ganhos.length / leads.length) * 100) : 0,
      ticket: ganhos.length ? fechado / ganhos.length : 0,
    };
  }, [leads]);

  const funil = [
    { name: "Leads", value: k.total },
    { name: "1º contato", value: leads.filter((l) => l["1º Contato (Data)"]).length },
    { name: "Respondeu", value: leads.filter((l) => ["Retorno do 1º Contato","Retorno D+2","Retorno D+5","Retorno D+7"].some((c) => l[c] === "Respondeu")).length },
    { name: "Reunião", value: k.reunioes },
    { name: "Orçamento", value: k.orcs },
    { name: "Fechado", value: k.ganhos },
  ];
  const porMes = MESES.map((m) => ({
    name: m.slice(0, 3),
    Entradas: leads.filter((l) => l["Mês de Entrada"] === m).length,
    Fechados: leads.filter((l) => l["Mês de Fechamento"] === m && l["Job Fechado (Status)"] === "Fechado").length,
  })).filter((r) => r.Entradas || r.Fechados);
  const alertas = leads.filter((l) => ["Atenção", "Atrasado"].includes(l["Alerta de Follow-up"] ?? ""));

  const refresh = async () => { setRefreshing(true); try { qc.setQueryData(prospQuery.queryKey, await getProspeccao()); } finally { setRefreshing(false); } };
  const onSave = async (values: Record<string, string>) => {
    setSaving(true);
    try {
      await saveFn({ data: { row: editing?._row ? Number(editing._row) : null, values } });
      toast.success(editing ? "Lead atualizado na planilha" : "Lead adicionado à planilha");
      setEditing(undefined);
      await refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível salvar"); }
    finally { setSaving(false); }
  };
  const onDelete = async () => {
    if (!toDelete?._row) return;
    const target = toDelete; setToDelete(null);
    try {
      await deleteFn({ data: { row: Number(target._row) } });
      toast.success("Lead excluído da planilha");
      if (editing) setEditing(undefined);
      await refresh();
    } catch (e) { toast.error(e instanceof Error ? e.message : "Não foi possível excluir"); }
  };

  return (
    <div className="min-h-screen bg-background">
      <header className="bg-card">
        <div className="mx-auto flex max-w-[1180px] items-center justify-between px-5 py-3">
          <img src="/images/logo-promoboo.png" alt="Promoboo · Soul MKT" className="h-10 w-auto" />
          <div className="text-center">
            <p className="font-display text-sm font-extrabold tracking-[0.12em] text-plum">PAINEL DE PROSPECÇÃO</p>
            <p className="text-xs font-semibold text-plum/80">Sistema de Informação de Marketing</p>
          </div>
          <img src="/images/logo-o-salto.png" alt="O Salto" className="h-12 w-auto" />
        </div>
      </header>

      <section className="hero-band">
        <div className="relative z-10 mx-auto max-w-[1180px] px-5 pb-16 pt-6">
          <span className="inline-flex rounded-2xl bg-card px-3.5 py-2 font-display text-xs font-extrabold text-plum shadow-md">🎯 Prospecção Comercial · BDR</span>
          <h1 className="mt-4 text-4xl font-extrabold uppercase leading-[1.05] md:text-5xl">SIM – Promoboo<br />Painel de Prospecção</h1>
          <span className="mt-3 inline-flex rounded-full bg-plum-deep px-4 py-1.5 font-display text-xs font-bold">⚡ Programa O Salto · Do primeiro contato ao job fechado</span>
          <div className="mt-4 max-w-2xl rounded-2xl border-l-4 border-plum bg-card/95 px-5 py-3 text-plum-deep">
            <p className="font-display text-sm font-bold">“Quem prospecta com método, fecha mais alto.”</p>
            <p className="text-xs text-muted-foreground">Funil, conversão, pipeline e alertas de follow-up direto da planilha.</p>
          </div>
        </div>
      </section>

      <main className="relative z-10 mx-auto -mt-10 max-w-[1180px] space-y-6 px-5 pb-10">
        <nav className="panel-card flex gap-1 overflow-x-auto p-1.5">
          {TABS.map((t) => (
            <button key={t} onClick={() => { setTab(t); setEditing(undefined); }}
              className={`whitespace-nowrap rounded-xl px-4 py-2.5 font-display text-sm font-bold transition ${tab === t ? "bg-grad text-primary-foreground shadow-md" : "text-muted-foreground hover:text-plum"}`}>
              {t}
            </button>
          ))}
        </nav>

        {editing !== undefined ? (
          <LeadEditor key={editing?._row ?? "novo"} lead={editing} listas={data.listas} saving={saving}
            onSave={onSave} onCancel={() => setEditing(undefined)} onDelete={editing ? () => setToDelete(editing) : undefined} />
        ) : (<>
        <section className="panel-card flex flex-wrap items-end gap-3 p-5">
          <Filter label="Consultor (SDR)" value={sdr} onChange={setSdr} options={uniq(all, "Consultor (SDR)")} />
          <Filter label="Mês de entrada" value={mes} onChange={setMes} options={MESES.filter((m) => all.some((l) => l["Mês de Entrada"] === m))} />
          <Filter label="Região (UF)" value={uf} onChange={setUf} options={uniq(all, "Região (UF)")} />
          <button onClick={refresh} disabled={refreshing}
            className="ml-auto inline-flex items-center gap-2 rounded-xl bg-grad px-5 py-3 font-display text-sm font-bold text-primary-foreground shadow-md transition hover:opacity-90 disabled:opacity-60">
            <RefreshCw className={`h-4 w-4 ${refreshing ? "animate-spin" : ""}`} /> Atualizar dados
          </button>
        </section>

        {tab === "Visão Geral" && (
          <>
            <div className="grid grid-cols-2 gap-4 md:grid-cols-4">
              <Kpi label="Leads" value={k.total} />
              <Kpi label="Reuniões" value={k.reunioes} />
              <Kpi label="Pipeline orçado" value={brl(k.pipeline)} />
              <Kpi label="Valor fechado" value={brl(k.fechado)} highlight />
              <Kpi label="Jobs fechados" value={k.ganhos} />
              <Kpi label="Perdidos" value={k.perdidos} />
              <Kpi label="Conversão" value={`${k.conv}%`} />
              <Kpi label="Ticket médio" value={brl(k.ticket)} />
            </div>
            <div className="grid gap-6 md:grid-cols-2">
              <Card title="Leads por origem"><Donut data={count(leads, "Origem")} /></Card>
              <Card title="Leads por segmento"><HBar data={count(leads, "Segmento / Nicho")} /></Card>
              <Card title="Entradas x fechamentos por mês">
                <ResponsiveContainer width="100%" height={240}>
                  <BarChart data={porMes}>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                    <XAxis dataKey="name" stroke="var(--muted-foreground)" fontSize={12} />
                    <YAxis allowDecimals={false} stroke="var(--muted-foreground)" fontSize={12} />
                    <Tooltip contentStyle={tip} />
                    <Bar dataKey="Entradas" fill="var(--chart-1)" radius={[6, 6, 0, 0]} />
                    <Bar dataKey="Fechados" fill="var(--chart-3)" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </Card>
              <Card title="Temperatura das reuniões"><Donut data={count(leads.filter((l) => l["Temperatura da Reunião"]), "Temperatura da Reunião")} /></Card>
            </div>
          </>
        )}

        {tab === "Funil" && (
          <div className="grid gap-6 md:grid-cols-2">
            <Card title="Funil de prospecção">
              <div className="space-y-3">
                {funil.map((f, i) => (
                  <div key={f.name}>
                    <div className="mb-1 flex justify-between text-sm"><span className="font-semibold text-plum-deep">{f.name}</span>
                      <span className="text-muted-foreground">{f.value}{i > 0 && funil[0]!.value ? ` · ${Math.round((f.value / funil[0]!.value) * 100)}%` : ""}</span></div>
                    <div className="h-3 overflow-hidden rounded-full bg-muted">
                      <div className="h-full rounded-full bg-grad" style={{ width: `${funil[0]!.value ? (f.value / funil[0]!.value) * 100 : 0}%` }} />
                    </div>
                  </div>
                ))}
              </div>
            </Card>
            <Card title="Etapa atual"><HBar data={count(leads, "Etapa Atual")} /></Card>
            <Card title="Motivos de perda"><HBar data={count(leads.filter((l) => l["Motivo da Perda"]), "Motivo da Perda")} /></Card>
            <Card title="Leads por região"><Donut data={count(leads, "Região (UF)")} /></Card>
          </div>
        )}

        {tab === "Leads" && (
          <Card title={`Leads (${leads.length})`} action={
            <button onClick={() => setEditing(null)} className="inline-flex items-center gap-1.5 rounded-xl bg-grad px-4 py-2.5 font-display text-sm font-bold text-primary-foreground shadow-md hover:opacity-90"><Plus className="h-4 w-4" />Novo Lead</button>}>
            <div className="overflow-x-auto">
              <table className="w-full text-sm">
                <thead><tr className="border-b text-left text-xs uppercase tracking-wide text-plum">
                  {["Contato","Empresa","Segmento","UF","Etapa","Status","Orçamento","Próxima ação","Ações"].map((h) => <th key={h} className="px-3 py-2 font-bold">{h}</th>)}
                </tr></thead>
                <tbody>
                  {leads.map((l, i) => (
                    <tr key={i} className="border-b last:border-0 hover:bg-muted/60">
                      <td className="px-3 py-2.5"><p className="font-semibold">{l["Nome do Contato (Decisor)"]}</p><p className="text-xs text-muted-foreground">{l["Cargo do Decisor"]}</p></td>
                      <td className="px-3 py-2.5">{l["Empresa"]}</td>
                      <td className="px-3 py-2.5">{l["Segmento / Nicho"]}</td>
                      <td className="px-3 py-2.5">{l["Região (UF)"]}</td>
                      <td className="px-3 py-2.5">{l["Etapa Atual"]}</td>
                      <td className="px-3 py-2.5"><Status s={l["Job Fechado (Status)"] ?? ""} /></td>
                      <td className="px-3 py-2.5 whitespace-nowrap">{l["Valor do Orçamento (R$) — custo do evento"] || "—"}</td>
                      <td className="px-3 py-2.5 text-xs">{l["Próxima Ação (Data)"] && <b>{l["Próxima Ação (Data)"]} · </b>}{l["Próxima Ação (Descrição)"] || "—"}</td>
                      <td className="px-3 py-2.5"><div className="flex gap-1.5">
                        <button onClick={() => setEditing(l)} aria-label={`Editar ${l["Empresa"]}`} className="inline-flex items-center gap-1 rounded-lg border border-border bg-secondary px-2.5 py-1.5 text-xs font-bold text-plum hover:bg-secondary/70"><Pencil className="h-3.5 w-3.5" /><span className="hidden sm:inline">Editar</span></button>
                        <button onClick={() => setToDelete(l)} aria-label={`Excluir ${l["Empresa"]}`} className="inline-flex items-center gap-1 rounded-lg border border-destructive/30 bg-destructive/10 px-2.5 py-1.5 text-xs font-bold text-destructive hover:bg-destructive/15"><Trash2 className="h-3.5 w-3.5" /><span className="hidden sm:inline">Excluir</span></button>
                      </div></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>
        )}

        {tab === "Alertas" && (
          <Card title={`Follow-ups que pedem atenção (${alertas.length})`}>
            {alertas.length === 0 ? <p className="text-sm text-muted-foreground">Nenhum follow-up pendente. 🎉</p> : (
              <div className="grid gap-3 md:grid-cols-2">
                {alertas.map((l, i) => (
                  <div key={i} className="rounded-2xl border border-border p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div><p className="font-display font-bold text-plum-deep">{l["Empresa"]}</p><p className="text-xs text-muted-foreground">{l["Nome do Contato (Decisor)"]} · {l["Etapa Atual"]}</p></div>
                      <span className={`rounded-full px-3 py-1 text-xs font-bold text-primary-foreground ${l["Alerta de Follow-up"] === "Atrasado" ? "bg-destructive" : "bg-warning"}`}>{l["Alerta de Follow-up"]}</span>
                    </div>
                    <p className="mt-2 text-sm">{l["Próxima Ação (Descrição)"] || "Definir próxima ação"}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{l["Dias desde o Último Contato"] || "?"} dias sem contato{l["Próxima Ação (Data)"] ? ` · próxima ação ${l["Próxima Ação (Data)"]}` : ""}</p>
                    <button onClick={() => setEditing(l)} className="mt-3 rounded-lg bg-grad px-3 py-1.5 text-xs font-bold text-primary-foreground hover:opacity-90">Atualizar follow-up</button>
                  </div>
                ))}
              </div>
            )}
          </Card>
        )}

        </>)}

        <AlertDialog open={!!toDelete} onOpenChange={(o) => !o && setToDelete(null)}>
          <AlertDialogContent>
            <AlertDialogHeader>
              <AlertDialogTitle className="font-display text-plum-deep">Excluir este lead?</AlertDialogTitle>
              <AlertDialogDescription>{toDelete?.["Empresa"]} · {toDelete?.["Nome do Contato (Decisor)"]} será removido da planilha. Essa ação não pode ser desfeita.</AlertDialogDescription>
            </AlertDialogHeader>
            <AlertDialogFooter>
              <AlertDialogCancel>Cancelar</AlertDialogCancel>
              <AlertDialogAction onClick={onDelete} className="bg-destructive text-primary-foreground hover:bg-destructive/90">Excluir</AlertDialogAction>
            </AlertDialogFooter>
          </AlertDialogContent>
        </AlertDialog>

        <div className="panel-card flex items-center justify-between px-5 py-4 text-sm text-muted-foreground">
          <span className="flex items-center gap-2"><span className="h-2.5 w-2.5 rounded-full bg-success" />Dados lidos da planilha · {new Date(data.updatedAt).toLocaleTimeString("pt-BR", { timeZone: "America/Sao_Paulo", hour: "2-digit", minute: "2-digit" })}</span>
          <span className="rounded-full bg-secondary px-3 py-1 text-xs font-bold text-plum">{leads.length} leads · {k.ganhos} jobs</span>
        </div>
        <p className="text-center text-xs text-muted-foreground"><b className="text-magenta">Promoboo</b> · <b className="text-orange">O Salto</b> · Painel de Prospecção Comercial</p>
      </main>
    </div>
  );
}

const tip = { background: "var(--card)", border: "1px solid var(--border)", borderRadius: 12, fontSize: 12 };

function Filter({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <label className="flex flex-col gap-1.5">
      <span className="font-display text-xs font-extrabold uppercase text-plum">{label}</span>
      <select value={value} onChange={(e) => onChange(e.target.value)} className="h-11 w-44 rounded-xl border border-input bg-card px-3 text-sm">
        <option value="">Todos</option>
        {options.map((o) => <option key={o}>{o}</option>)}
      </select>
    </label>
  );
}
function Kpi({ label, value, highlight }: { label: string; value: string | number; highlight?: boolean }) {
  return (
    <div className={`panel-card p-5 ${highlight ? "bg-grad text-primary-foreground" : ""}`}>
      <p className={`text-xs font-bold uppercase tracking-wide ${highlight ? "" : "text-plum"}`}>{label}</p>
      <p className="mt-1 font-display text-2xl font-extrabold">{value}</p>
    </div>
  );
}
function Card({ title, children, action }: { title: string; children: React.ReactNode; action?: React.ReactNode }) {
  return (
    <section className="panel-card p-5">
      <div className="mb-4 flex items-center justify-between gap-3">
        <h2 className="flex items-center gap-2 text-base font-bold text-plum-deep"><span className="h-4 w-1.5 rounded-full bg-grad" />{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}
function Donut({ data }: { data: { name: string; value: number }[] }) {
  if (!data.length) return <p className="text-sm text-muted-foreground">Sem dados.</p>;
  return (
    <div className="flex items-center gap-4">
      <ResponsiveContainer width="55%" height={220}>
        <PieChart><Pie data={data} dataKey="value" nameKey="name" innerRadius={55} outerRadius={90} paddingAngle={3}>
          {data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}
        </Pie><Tooltip contentStyle={tip} /></PieChart>
      </ResponsiveContainer>
      <ul className="space-y-1.5 text-sm">{data.map((d, i) => (
        <li key={d.name} className="flex items-center gap-2"><span className="h-3 w-3 rounded-full" style={{ background: COLORS[i % COLORS.length] }} />{d.name} <b>{d.value}</b></li>
      ))}</ul>
    </div>
  );
}
function HBar({ data }: { data: { name: string; value: number }[] }) {
  if (!data.length) return <p className="text-sm text-muted-foreground">Sem dados.</p>;
  return (
    <ResponsiveContainer width="100%" height={Math.max(160, data.length * 38)}>
      <BarChart data={data} layout="vertical" margin={{ left: 20 }}>
        <XAxis type="number" allowDecimals={false} stroke="var(--muted-foreground)" fontSize={12} />
        <YAxis type="category" dataKey="name" width={140} stroke="var(--muted-foreground)" fontSize={12} />
        <Tooltip contentStyle={tip} />
        <Bar dataKey="value" name="Leads" radius={[0, 6, 6, 0]}>{data.map((_, i) => <Cell key={i} fill={COLORS[i % COLORS.length]} />)}</Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}
function Status({ s }: { s: string }) {
  const cls = s === "Fechado" ? "bg-success" : s === "Perdido" ? "bg-destructive" : "bg-chart-3";
  return <span className={`rounded-full px-2.5 py-1 text-xs font-bold text-primary-foreground ${cls}`}>{s || "—"}</span>;
}
