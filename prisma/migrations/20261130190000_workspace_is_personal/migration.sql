-- AlterTable
ALTER TABLE "Workspace" ADD COLUMN     "isPersonal" BOOLEAN NOT NULL DEFAULT false;

-- Backfill: the Personal/Team split used to be guessed from the slug, which
-- only ever recognised workspaces made by `/api/register` (`workspace-<uuid>`).
-- Both conventions that have existed are marked here:
--   * `workspace-<uuid>` — created by registration
--   * `personal`         — created by `prisma/seed.ts`
-- Everything else was made by the dashboard form, which only makes team
-- workspaces, so the default of false is already right for them.
--
-- Hand-written rather than generated: `prisma migrate dev` writes the schema
-- change, never the data move that has to accompany one.
UPDATE "Workspace"
SET "isPersonal" = true
WHERE "slug" = 'personal'
   OR "slug" ~ '^workspace-[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$';
