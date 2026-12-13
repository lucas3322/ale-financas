-- Convites passam a guardar só o hash do código. Convites ativos (validade de
-- 7 dias) são apagados: quem tiver um código pendente gera outro depois do deploy.
DELETE FROM "Invite";
ALTER TABLE "Invite" RENAME COLUMN "token" TO "tokenHash";
