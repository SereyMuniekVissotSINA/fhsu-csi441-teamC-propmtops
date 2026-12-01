-- AlterTable
ALTER TABLE "User" ADD COLUMN     "setupCompletedAt" TIMESTAMP(3);

-- Backfill: the column means "has been shown the setup guide", so accounts that
-- were already using the product must not be sent back to it. Anyone who has
-- written a prompt, pushed a run, or created an API key has self-evidently
-- finished setting up; everyone else is left NULL and sees the guide once.
--
-- Hand-written rather than generated: `prisma migrate dev` writes the schema
-- change, never the data move that has to accompany one.
UPDATE "User" u
SET "setupCompletedAt" = CURRENT_TIMESTAMP
WHERE EXISTS (SELECT 1 FROM "Prompt" p WHERE p."authorId" = u."id")
   OR EXISTS (SELECT 1 FROM "AgentRun" r WHERE r."authorId" = u."id")
   OR EXISTS (SELECT 1 FROM "ApiKey" k WHERE k."createdById" = u."id");
