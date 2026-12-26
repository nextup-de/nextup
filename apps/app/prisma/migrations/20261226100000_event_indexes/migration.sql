-- Reads that ask the event log by kind ("every raise", "every yes", "idea.*") went through the whole company.
-- text_pattern_ops: the same index answers `type = 'x'` and `type LIKE 'idea.%'`, whatever the database's collation.
-- CreateIndex
CREATE INDEX "CaseEvent_companyId_type_seq_idx" ON "CaseEvent"("companyId", "type" text_pattern_ops, "seq");

-- The yes that opened or joined a project (lib/db/log-walk.ts), asked on every click. The expression is the one Prisma writes for
-- `payload: { path: ["projectId"], equals }`; Postgres uses the index only while the two agree (tests/db/event-indexes.test.ts).
CREATE INDEX "CaseEvent_yes_projectId_idx" ON "CaseEvent"("companyId", ("payload" #> '{projectId}'::text[]))
WHERE "type" IN ('case.decided', 'case.provisional');
