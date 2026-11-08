import type { Group } from "@prisma/client";
import { occurrencesFor, sumBy, type GroupData } from "./data.js";
import { currentMonthIdxBR, formatMonth, parseMonth, todayBR } from "./months.js";

/**
 * Saldo real da conta: parte do saldo inicial (no começo do mês-âncora) e soma só o que foi
 * MARCADO como recebido/pago. Meses fechados viram um saldo fixo; o mês atual mostra
 * "até agora" e "até o fim do mês" (contando o que ainda falta marcar).
 */

export interface BalanceMonth {
  month: string;
  closed: boolean;
  openingCents: number;
  receivedCents: number;
  paidCents: number;
  realizedNetCents: number;
  /** Saldo no fim do mês considerando só o marcado (mês atual: saldo de hoje) */
  closingCents: number;
  pendingIncomeCents: number;
  pendingExpenseCents: number;
  /** Fechamento se tudo do mês for marcado */
  projectedClosingCents: number;
}

export function balanceTimeline(data: GroupData, group: Pick<Group, "initialBalanceCents" | "initialBalanceMonth">, current = currentMonthIdxBR()) {
  const anchor = Math.min(group.initialBalanceMonth ? parseMonth(group.initialBalanceMonth) : current, current);
  const occs = occurrencesFor(data, anchor, current);

  const months: BalanceMonth[] = [];
  let opening = group.initialBalanceCents;
  let pastPendingIncome = 0, pastPendingExpense = 0, pastPendingCount = 0;
  for (let m = anchor; m <= current; m++) {
    const mo = occs.filter((o) => o.monthIdx === m);
    const received = sumBy(mo, (o) => o.tx.type === "INCOME" && o.paid);
    const paid = sumBy(mo, (o) => o.tx.type === "EXPENSE" && o.paid);
    const pendingIncome = sumBy(mo, (o) => o.tx.type === "INCOME" && !o.paid);
    const pendingExpense = sumBy(mo, (o) => o.tx.type === "EXPENSE" && !o.paid);
    if (m < current) {
      pastPendingIncome += pendingIncome;
      pastPendingExpense += pendingExpense;
      pastPendingCount += mo.filter((o) => !o.paid).length;
    }
    const closing = opening + received - paid;
    months.push({
      month: formatMonth(m),
      closed: m < current,
      openingCents: opening,
      receivedCents: received,
      paidCents: paid,
      realizedNetCents: received - paid,
      closingCents: closing,
      pendingIncomeCents: pendingIncome,
      pendingExpenseCents: pendingExpense,
      projectedClosingCents: closing + pendingIncome - pendingExpense,
    });
    opening = closing;
  }
  const now = months[months.length - 1];
  return {
    today: todayBR(),
    anchorMonth: formatMonth(anchor),
    initialBalanceCents: group.initialBalanceCents,
    balanceTodayCents: now.closingCents,
    projectedEndCents: now.projectedClosingCents,
    pastPending: { incomeCents: pastPendingIncome, expenseCents: pastPendingExpense, count: pastPendingCount },
    months,
  };
}

/**
 * Saldo no COMEÇO de um mês, coerente com o saldo real:
 * meses até o atual usam o realizado; depois do atual, o fechamento previsto do mês atual
 * mais o previsto dos meses seguintes. É de onde a Previsão parte.
 */
export function openingAt(data: GroupData, group: Pick<Group, "initialBalanceCents" | "initialBalanceMonth">, idx: number) {
  const t = balanceTimeline(data, group);
  const anchor = parseMonth(t.anchorMonth);
  const current = currentMonthIdxBR();
  if (idx <= anchor) return t.initialBalanceCents;
  if (idx <= current) return t.months[idx - anchor].openingCents;
  let acc = t.projectedEndCents;
  if (idx > current + 1) {
    const occs = occurrencesFor(data, current + 1, idx - 1);
    acc += sumBy(occs, (o) => o.tx.type === "INCOME") - sumBy(occs, (o) => o.tx.type === "EXPENSE");
  }
  return acc;
}
