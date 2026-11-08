-- AlterTable
ALTER TABLE "Group" ADD COLUMN     "initialBalanceMonth" TEXT;

-- Grupos existentes: o saldo inicial era "quanto temos hoje" e a previsão partia do mês atual.
-- Ancorar no mês atual mantém a previsão exatamente igual; dá para mudar na tela Saldo real.
UPDATE "Group" SET "initialBalanceMonth" = to_char(now() AT TIME ZONE 'America/Sao_Paulo', 'YYYY-MM') WHERE "initialBalanceMonth" IS NULL;
