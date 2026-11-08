import assert from "node:assert/strict";
import { test } from "node:test";
import { balanceTimeline } from "./balance.js";
import type { GroupData } from "./data.js";
import type { TxWithRefs } from "./engine.js";
import { parseMonth } from "./months.js";

function tx(p: Partial<TxWithRefs>): TxWithRefs {
  return {
    id: Math.random().toString(36), groupId: "g", personId: null, createdById: "u", type: "EXPENSE", description: "x",
    categoryId: null, amountMode: "FIXED", amountCents: 0, percentBp: null, percentBase: null, percentBaseTxId: null, seriesId: null,
    paymentMethod: "PIX", cardId: null, date: new Date("2026-11-05T00:00:00Z"), recurrence: "ONCE", totalMonths: null,
    installmentStart: 1, isSalary: false, notes: null, createdAt: new Date(), updatedAt: new Date(), card: null, category: null, person: null, ...p,
  } as TxWithRefs;
}
const paid = (t: TxWithRefs, month: string) => ({ id: t.id + month, transactionId: t.id, month, paid: true, paidAt: null, amountCents: null, skipped: false });

test("saldo real: novembro fecha em R$ 500, dezembro 'por enquanto' R$ 3.500 e previsão até o fim do mês", () => {
  const salNov = tx({ type: "INCOME", amountCents: 300000, date: new Date("2026-11-05T00:00:00Z"), paymentMethod: null });
  const contaNov = tx({ amountCents: 250000, date: new Date("2026-11-10T00:00:00Z") });
  const esquecidaNov = tx({ amountCents: 9900, date: new Date("2026-11-20T00:00:00Z") }); // não marcada: fica fora
  const salDez = tx({ type: "INCOME", amountCents: 300000, date: new Date("2026-12-05T00:00:00Z"), paymentMethod: null });
  const contaDez = tx({ amountCents: 120000, date: new Date("2026-12-15T00:00:00Z") }); // ainda não paga
  const data = { txs: [salNov, contaNov, esquecidaNov, salDez, contaDez], states: [paid(salNov, "2026-11"), paid(contaNov, "2026-11"), paid(salDez, "2026-12")], cards: [], members: [] } as unknown as GroupData;

  const b = balanceTimeline(data, { initialBalanceCents: 0, initialBalanceMonth: "2026-11" }, parseMonth("2026-12"));
  assert.equal(b.months[0].closed, true);
  assert.equal(b.months[0].closingCents, 50000); // novembro fechado: 3.000 − 2.500
  assert.equal(b.balanceTodayCents, 350000); // dezembro até agora: 500 + 3.000 recebido
  assert.equal(b.projectedEndCents, 230000); // se pagar a conta de 1.200: 3.500 − 1.200
  assert.deepEqual(b.pastPending, { incomeCents: 0, expenseCents: 9900, count: 1 }); // conta de novembro não marcada
});
