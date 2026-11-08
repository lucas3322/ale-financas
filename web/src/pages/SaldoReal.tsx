import { useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowDownRight, ArrowUpRight, Lock, Pencil } from "lucide-react";
import { motion, useReducedMotion } from "motion/react";
import { useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { Bar, CartesianGrid, Cell, ComposedChart, Line, ReferenceLine, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { AppIcon } from "../components/AppIcon";
import { CountUp } from "../components/dash/WidgetView";
import { MonthInput } from "../components/DateInput";
import { Field, Modal, MoneyInput, PageHeader, PageLoading, Segmented, cx, useMonth } from "../components/ui";
import { api } from "../lib/api";
import { money, moneyShort, monthLabel, monthTitle } from "../lib/format";
import { useAction, useMe } from "../lib/queries";
import { useFormValidation } from "../lib/validation";

interface BalanceMonth {
  month: string; closed: boolean; openingCents: number; receivedCents: number; paidCents: number; realizedNetCents: number;
  closingCents: number; pendingIncomeCents: number; pendingExpenseCents: number; projectedClosingCents: number;
}
interface Balance {
  today: string; anchorMonth: string; initialBalanceCents: number; balanceTodayCents: number; projectedEndCents: number;
  pastPending: { incomeCents: number; expenseCents: number; count: number }; months: BalanceMonth[];
}

const EASE = [0.23, 1, 0.32, 1] as const;
const GREEN = "#16A34A", RED = "#E11D48", BRAND = "#820AD1";

export default function SaldoReal() {
  const q = useQuery({ queryKey: ["balance"], queryFn: () => api.get<Balance>("/balance") });
  const [editing, setEditing] = useState(false);
  if (q.isLoading || !q.data) return <PageLoading />;
  const b = q.data;
  const now = b.months[b.months.length - 1];
  const lastClosed = [...b.months].reverse().find((m) => m.closed);

  return (
    <div>
      <PageHeader title="Saldo real" subtitle="Quanto tem na conta hoje — contando só o que foi marcado como pago/recebido — e quanto pode ter no fim do mês." />

      <div className="grid gap-4 lg:grid-cols-5">
        <Hero b={b} now={now} />
        <EndOfMonth b={b} now={now} lastClosed={lastClosed} />
      </div>

      {b.pastPending.count > 0 && (
        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }}
          className="mt-4 flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
          <AppIcon icon="ph:warning-duotone" size={20} className="mt-0.5 shrink-0 text-amber-600" />
          <p>
            <b>{b.pastPending.count} {b.pastPending.count === 1 ? "lançamento" : "lançamentos"} de meses fechados</b> não {b.pastPending.count === 1 ? "foi marcado" : "foram marcados"}
            {b.pastPending.expenseCents > 0 && <> ({money(b.pastPending.expenseCents)} em saídas</>}
            {b.pastPending.incomeCents > 0 && <>{b.pastPending.expenseCents > 0 ? ", " : " ("}{money(b.pastPending.incomeCents)} em entradas</>}
            {(b.pastPending.expenseCents > 0 || b.pastPending.incomeCents > 0) && ")"}. Se já aconteceram, marque em <Link to="/app/lancamentos" className="font-bold underline">Lançamentos</Link> para o saldo ficar exato.
          </p>
        </motion.div>
      )}

      <section className="card mt-4 p-5">
        <div className="mb-1 flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="font-bold">Mês a mês</h2>
            <p className="text-xs text-ink-faint">Barras: o que entrou (acima) e o que saiu (abaixo). Hachurado: ainda não marcado. Linha: saldo no fim de cada mês.</p>
          </div>
          <Legend />
        </div>
        <MonthsChart months={b.months} />
      </section>

      <div className="mt-6 mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-lg font-extrabold tracking-tight">Meses</h2>
        <button onClick={() => setEditing(true)} className="rounded-xl px-3 py-1.5 text-left text-xs font-semibold text-ink-soft transition-colors duration-150 hover:bg-brand-50 hover:text-brand-700">
          Saldo inicial <b className="tabular text-ink">{money(b.initialBalanceCents)}</b> no começo de {monthLabel(b.anchorMonth)}
          <Pencil size={13} className="ml-1.5 inline align-[-2px]" />
        </button>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {[...b.months].reverse().map((m, i) => <MonthCard key={m.month} m={m} index={i} />)}
      </div>

      <Totals b={b} />

      {editing && <InitialBalanceModal b={b} onClose={() => setEditing(false)} />}
    </div>
  );
}

/* ---------- Destaque: na conta hoje + trilha do mês ---------- */
function Hero({ b, now }: { b: Balance; now: BalanceMonth }) {
  const todayLabel = new Date(`${b.today}T12:00:00`).toLocaleDateString("pt-BR", { day: "2-digit", month: "long" });
  return (
    <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-brand-950 p-5 text-white shadow-[0_24px_48px_-24px_rgba(130,10,209,.8)] sm:p-6 lg:col-span-3">
      <div className="pointer-events-none absolute -right-24 -top-24 h-72 w-72 rounded-full bg-fuchsia-400/20 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-28 left-10 h-64 w-64 rounded-full bg-indigo-400/20 blur-3xl" />
      <div className="relative">
        <p className="flex items-center gap-1.5 text-sm font-medium text-white/75">
          <AppIcon icon="ph:bank-duotone" size={16} /> Na conta hoje · {todayLabel}
        </p>
        <p className={cx("mt-1 text-[clamp(2.4rem,7vw,3.5rem)] font-extrabold leading-none tracking-tight tabular", b.balanceTodayCents < 0 && "text-rose-200")}>
          <CountUp value={b.balanceTodayCents} format={money} />
        </p>
        <p className="mt-2 text-sm text-white/70">
          {monthTitle(now.month, { year: false })} até agora: <b className="text-white">{now.realizedNetCents >= 0 ? "+" : "−"} {money(Math.abs(now.realizedNetCents))}</b>
          {" "}({money(now.receivedCents)} recebido · {money(now.paidCents)} pago)
        </p>
        <MonthTrack opening={now.openingCents} today={b.balanceTodayCents} end={b.projectedEndCents} month={now.month} />
      </div>
    </section>
  );
}

/** Trilha do mês: começo → hoje → fim do mês, numa mesma régua. */
function MonthTrack({ opening, today, end, month }: { opening: number; today: number; end: number; month: string }) {
  const reduce = useReducedMotion();
  const lo = Math.min(opening, today, end, 0);
  const hi = Math.max(opening, today, end, 1);
  const pos = (v: number) => `${((v - lo) / (hi - lo)) * 100}%`;
  const points = [
    { key: "start", label: "Começo do mês", v: opening, cls: "bg-white/50" },
    { key: "today", label: "Hoje", v: today, cls: "bg-white ring-4 ring-white/25" },
    { key: "end", label: "Fim do mês (previsto)", v: end, cls: end >= today ? "bg-emerald-300" : "bg-rose-300" },
  ];
  const from = Math.min(today, end), to = Math.max(today, end);
  return (
    <div className="mt-6" aria-label={`Trilha de ${monthLabel(month)}`}>
      <div className="relative h-2 rounded-full bg-white/15">
        {lo < 0 && <span className="absolute top-1/2 h-4 w-px -translate-y-1/2 bg-white/40" style={{ left: pos(0) }} title="R$ 0" />}
        {/* trecho que ainda depende do que falta marcar */}
        <motion.div
          className={cx("absolute inset-y-0 rounded-full", end >= today ? "bg-emerald-300/50" : "bg-rose-300/50")}
          style={{ left: pos(from), width: `calc(${pos(to)} - ${pos(from)})`, backgroundImage: "repeating-linear-gradient(45deg, rgba(255,255,255,.35) 0 4px, transparent 4px 8px)" }}
          initial={reduce ? { opacity: 0 } : { opacity: 0, transform: "scaleX(0.6)" }}
          animate={{ opacity: 1, transform: "scaleX(1)" }}
          transition={{ duration: 0.5, ease: EASE, delay: 0.15 }}
        />
        {points.map((p, i) => (
          <motion.span key={p.key}
            className={cx("absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rounded-full", p.cls)}
            style={{ left: pos(p.v) }}
            initial={reduce ? { opacity: 0 } : { opacity: 0, scale: 0.6 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.3, ease: EASE, delay: 0.1 + i * 0.08 }}
            title={`${p.label}: ${money(p.v)}`} />
        ))}
      </div>
      <div className="mt-3 grid grid-cols-3 gap-2 text-[11px]">
        {points.map((p) => (
          <div key={p.key} className={cx(p.key === "today" ? "text-center" : p.key === "end" ? "text-right" : "")}>
            <p className="text-white/60">{p.label}</p>
            <p className="font-bold tabular">{money(p.v)}</p>
          </div>
        ))}
      </div>
    </div>
  );
}

/* ---------- Até o fim do mês ---------- */
function EndOfMonth({ b, now, lastClosed }: { b: Balance; now: BalanceMonth; lastClosed?: BalanceMonth }) {
  const delta = b.projectedEndCents - b.balanceTodayCents;
  return (
    <section className="card flex flex-col p-5 lg:col-span-2">
      <p className="text-xs font-semibold text-ink-faint">Até o fim de {monthLabel(now.month, { year: false })} pode ter</p>
      <p className={cx("mt-1 text-3xl font-extrabold tracking-tight tabular", b.projectedEndCents < 0 ? "text-rose-600" : "text-ink")}>
        <CountUp value={b.projectedEndCents} format={money} />
      </p>
      <p className={cx("mt-1 text-xs font-semibold", delta >= 0 ? "text-emerald-600" : "text-rose-600")}>
        {delta >= 0 ? "+" : "−"} {money(Math.abs(delta))} em relação a hoje, se tudo for marcado
      </p>

      <div className="mt-4 space-y-2">
        <Row icon={<ArrowUpRight size={15} />} tone="text-emerald-600 bg-emerald-50" label="Falta receber" value={now.pendingIncomeCents} />
        <Row icon={<ArrowDownRight size={15} />} tone="text-rose-600 bg-rose-50" label="Falta pagar" value={now.pendingExpenseCents} />
      </div>

      {lastClosed && (
        <div className="mt-auto pt-4">
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 rounded-2xl bg-brand-950/[0.03] px-3 py-2.5 text-sm">
            <span className="flex min-w-0 items-center gap-1.5 whitespace-nowrap text-ink-soft"><Lock size={14} className="shrink-0" /> {monthTitle(lastClosed.month, { year: false })} fechou em</span>
            <b className={cx("tabular", lastClosed.closingCents < 0 && "text-rose-600")}>{money(lastClosed.closingCents)}</b>
          </div>
        </div>
      )}
    </section>
  );
}

function Row({ icon, tone, label, value }: { icon: React.ReactNode; tone: string; label: string; value: number }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className={cx("grid h-7 w-7 place-items-center rounded-lg", tone)}>{icon}</span>
      <span className="flex-1 text-sm text-ink-soft">{label}</span>
      <span className="text-sm font-bold tabular">{money(value)}</span>
    </div>
  );
}

/* ---------- Gráfico de barras divididas ---------- */
function Legend() {
  const item = (cls: string, label: string, style?: React.CSSProperties) => (
    <span className="inline-flex items-center gap-1.5"><span className={cx("h-2.5 w-2.5 rounded-sm", cls)} style={style} /> {label}</span>
  );
  const hatch = (c: string) => ({ backgroundImage: `repeating-linear-gradient(45deg, ${c} 0 2px, transparent 2px 4px)` });
  return (
    <div className="flex flex-wrap gap-3 text-[11px] text-ink-soft">
      {item("bg-emerald-500", "Recebido")}
      {item("", "A receber", hatch(GREEN))}
      {item("bg-rose-500", "Pago")}
      {item("", "A pagar", hatch(RED))}
      {item("bg-brand-600 !h-0.5 !w-4 !rounded-full", "Saldo")}
    </div>
  );
}

function MonthsChart({ months }: { months: BalanceMonth[] }) {
  const reduce = useReducedMotion();
  const anim = { isAnimationActive: !reduce, animationDuration: 600, animationEasing: "ease-out" as const };
  const rows = useMemo(() => months.map((m, i) => ({
    label: monthLabel(m.month, { short: true }),
    received: m.receivedCents,
    pendingIn: m.pendingIncomeCents,
    paid: -m.paidCents,
    pendingOut: -m.pendingExpenseCents,
    closing: m.closingCents,
    // Linha tracejada: do fechamento do mês anterior até o fechamento previsto do mês atual.
    projected: !m.closed ? m.projectedClosingCents : i === months.length - 2 ? m.closingCents : null,
    closed: m.closed,
  })), [months]);
  return (
    <div className="h-[300px]">
      <ResponsiveContainer>
        <ComposedChart data={rows} margin={{ top: 10, right: 6, left: 0, bottom: 0 }} stackOffset="sign">
          <defs>
            <pattern id="hatch-in" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill={GREEN} opacity="0.12" /><rect width="2.5" height="6" fill={GREEN} opacity="0.55" />
            </pattern>
            <pattern id="hatch-out" width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
              <rect width="6" height="6" fill={RED} opacity="0.12" /><rect width="2.5" height="6" fill={RED} opacity="0.55" />
            </pattern>
          </defs>
          <CartesianGrid vertical={false} stroke="#EEE9F5" />
          <XAxis dataKey="label" tickLine={false} axisLine={false} tick={{ fontSize: 11, fill: "#9A94AD" }} />
          <YAxis tickLine={false} axisLine={false} width={56} tick={{ fontSize: 11, fill: "#9A94AD" }} tickFormatter={(v: number) => moneyShort(v).replace("R$ ", "")} />
          <ReferenceLine y={0} stroke="#D9D3E6" />
          <Tooltip
            cursor={{ fill: "rgba(130,10,209,.05)" }}
            contentStyle={{ borderRadius: 12, border: "1px solid #EEE9F5", fontSize: 12, boxShadow: "0 8px 24px -8px rgba(37,3,63,.2)" }}
            formatter={(v: number, name: string) => {
              const labels: Record<string, string> = { received: "Recebido", pendingIn: "A receber", paid: "Pago", pendingOut: "A pagar", closing: "Saldo (marcado)", projected: "Saldo previsto no fim do mês" };
              return [money(Math.abs(v)), labels[name] ?? name];
            }}
          />
          <Bar dataKey="received" stackId="in" fill={GREEN} maxBarSize={34} {...anim} />
          <Bar dataKey="pendingIn" stackId="in" fill="url(#hatch-in)" radius={[6, 6, 0, 0]} maxBarSize={34} {...anim} />
          <Bar dataKey="paid" stackId="in" fill={RED} maxBarSize={34} {...anim} />
          <Bar dataKey="pendingOut" stackId="in" fill="url(#hatch-out)" radius={[6, 6, 0, 0]} maxBarSize={34} {...anim}>
            {rows.map((r) => <Cell key={r.label} />)}
          </Bar>
          <Line dataKey="closing" type="monotone" stroke={BRAND} strokeWidth={2.5} dot={{ r: 3.5, fill: BRAND }} activeDot={{ r: 6 }} {...anim} />
          <Line dataKey="projected" stroke={BRAND} strokeDasharray="5 4" strokeWidth={2} dot={{ r: 4, fill: "#fff", stroke: BRAND, strokeWidth: 2 }} {...anim} />
        </ComposedChart>
      </ResponsiveContainer>
    </div>
  );
}

/* ---------- Cartões de mês ---------- */
function MonthCard({ m, index }: { m: BalanceMonth; index: number }) {
  const reduce = useReducedMotion();
  const { setMonth } = useMonth();
  const total = m.receivedCents + m.paidCents + m.pendingIncomeCents + m.pendingExpenseCents || 1;
  const seg = (v: number) => `${(v / total) * 100}%`;
  const hatch = (c: string) => ({ backgroundImage: `repeating-linear-gradient(45deg, ${c} 0 3px, transparent 3px 6px)`, backgroundColor: `${c}22` });
  return (
    <motion.article
      initial={reduce ? { opacity: 0 } : { opacity: 0, transform: "translateY(8px)" }}
      animate={reduce ? { opacity: 1 } : { opacity: 1, transform: "translateY(0px)" }}
      transition={{ duration: 0.32, ease: EASE, delay: Math.min(index, 8) * 0.05 }}
      className={cx("card p-4", !m.closed && "ring-2 ring-brand-300/60")}
    >
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold">{monthTitle(m.month)}</p>
        {m.closed ? (
          <span className="chip bg-brand-950/[0.05] text-ink-soft"><Lock size={11} /> Fechado</span>
        ) : (
          <span className="chip bg-brand-50 text-brand-700"><span className="relative mr-0.5 flex h-1.5 w-1.5"><span className="absolute inline-flex h-full w-full rounded-full bg-brand-500 opacity-60 motion-safe:animate-ping" /><span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-brand-600" /></span> Em andamento</span>
        )}
      </div>

      <div className="mt-3 flex items-end justify-between gap-2">
        <div>
          <p className="text-[11px] text-ink-faint">{m.closed ? "Fechou em" : "Por enquanto"}</p>
          <p className={cx("text-xl font-extrabold tracking-tight tabular", m.closingCents < 0 && "text-rose-600")}>{money(m.closingCents)}</p>
        </div>
        <span className={cx("chip", m.realizedNetCents >= 0 ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-700")}>
          {m.realizedNetCents >= 0 ? "+" : "−"} {moneyShort(Math.abs(m.realizedNetCents))} no mês
        </span>
      </div>

      {/* Barra dividida: recebido | a receber | pago | a pagar */}
      <div className="mt-3 flex h-2.5 w-full overflow-hidden rounded-full bg-brand-950/[0.05]" aria-hidden>
        <span className="h-full bg-emerald-500 transition-[width] duration-500" style={{ width: seg(m.receivedCents) }} />
        <span className="h-full transition-[width] duration-500" style={{ width: seg(m.pendingIncomeCents), ...hatch(GREEN) }} />
        <span className="h-full bg-rose-500 transition-[width] duration-500" style={{ width: seg(m.paidCents) }} />
        <span className="h-full transition-[width] duration-500" style={{ width: seg(m.pendingExpenseCents), ...hatch(RED) }} />
      </div>
      <div className="mt-2 grid grid-cols-2 gap-x-3 gap-y-1 text-xs tabular">
        <span className="text-ink-soft">Abriu com</span><span className="text-right font-semibold">{money(m.openingCents)}</span>
        <span className="text-emerald-700">Recebido</span><span className="text-right font-semibold text-emerald-700">+ {money(m.receivedCents)}</span>
        <span className="text-rose-700">Pago</span><span className="text-right font-semibold text-rose-700">− {money(m.paidCents)}</span>
        {(m.pendingIncomeCents > 0 || m.pendingExpenseCents > 0) && (
          <>
            <span className="text-ink-faint">{m.closed ? "Não marcado" : "Falta marcar"}</span>
            <span className="text-right text-ink-faint">+{moneyShort(m.pendingIncomeCents)} / −{moneyShort(m.pendingExpenseCents)}</span>
          </>
        )}
      </div>
      {!m.closed && (
        <p className="mt-2 rounded-xl bg-brand-50 px-2.5 py-1.5 text-[11px] text-brand-800">
          Se tudo for marcado, fecha em <b className="tabular">{money(m.projectedClosingCents)}</b>
        </p>
      )}
      <Link to="/app/lancamentos" onClick={() => setMonth(m.month)} className="mt-2 inline-block text-[11px] font-semibold text-brand-600 hover:underline">
        Ver lançamentos →
      </Link>
    </motion.article>
  );
}

function Totals({ b }: { b: Balance }) {
  const received = b.months.reduce((s, m) => s + m.receivedCents, 0);
  const paid = b.months.reduce((s, m) => s + m.paidCents, 0);
  return (
    <section className="card mt-4 grid gap-4 p-5 sm:grid-cols-4">
      <div>
        <p className="text-xs text-ink-faint">Saldo inicial ({monthLabel(b.anchorMonth, { short: true })})</p>
        <p className="text-lg font-extrabold tabular">{money(b.initialBalanceCents)}</p>
      </div>
      <div>
        <p className="text-xs text-ink-faint">Recebido desde então</p>
        <p className="text-lg font-extrabold tabular text-emerald-600">+ {money(received)}</p>
      </div>
      <div>
        <p className="text-xs text-ink-faint">Pago desde então</p>
        <p className="text-lg font-extrabold tabular text-rose-600">− {money(paid)}</p>
      </div>
      <div className="rounded-2xl bg-brand-50 p-3 sm:-m-1">
        <p className="text-xs font-semibold text-brand-700">Total na conta hoje</p>
        <p className="text-lg font-extrabold tabular text-brand-800">{money(b.balanceTodayCents)}</p>
      </div>
    </section>
  );
}

/* ---------- Ajustar saldo inicial ---------- */
function InitialBalanceModal({ b, onClose }: { b: Balance; onClose: () => void }) {
  const qc = useQueryClient();
  const { data: me } = useMe();
  const [f, setF] = useState({ cents: Math.abs(b.initialBalanceCents), negative: b.initialBalanceCents < 0, month: b.anchorMonth });
  const v = useFormValidation(f, {
    month: (m) => (!m ? "Escolha o mês" : m > b.today.slice(0, 7) ? "Use o mês atual ou um anterior" : null),
  });
  const save = useAction(
    () => api.patch("/group", { initialBalanceCents: f.negative ? -f.cents : f.cents, initialBalanceMonth: f.month }),
    "Saldo inicial atualizado",
    () => { qc.invalidateQueries({ queryKey: ["me"] }); onClose(); },
    v.applyServerError,
  );
  return (
    <Modal open onClose={onClose} title="Saldo inicial">
      <form ref={v.formRef} noValidate className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (v.validate()) save.mutate(undefined); }}>
        <p className="text-sm text-ink-soft">
          Quanto {me && me.members.length > 1 ? "vocês tinham" : "você tinha"} na conta no <b>começo</b> de um mês. A partir daí, o saldo real soma o que for marcado como recebido e pago.
        </p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Valor">
            <MoneyInput value={f.cents} onChange={(c) => setF({ ...f, cents: c })} />
          </Field>
          <Field label="No começo de" error={v.error("month")}>
            <MonthInput {...v.bind("month")} value={f.month} onChange={(m) => setF({ ...f, month: m })} />
          </Field>
        </div>
        <Segmented size="sm" value={f.negative ? "neg" : "pos"} onChange={(x) => setF({ ...f, negative: x === "neg" })}
          options={[{ value: "pos", label: "Positivo" }, { value: "neg", label: "Negativo (no vermelho)" }]} />
        <p className="rounded-xl bg-brand-50 px-3 py-2 text-xs text-brand-800">
          A Previsão também parte desse saldo. Meses antes de {monthLabel(f.month || b.anchorMonth)} ficam fora do saldo real.
        </p>
        <div className="flex justify-end">
          <button type="submit" className="btn-primary sm:min-w-[140px]" disabled={save.isPending}>{save.isPending ? "Salvando…" : "Salvar"}</button>
        </div>
      </form>
    </Modal>
  );
}
