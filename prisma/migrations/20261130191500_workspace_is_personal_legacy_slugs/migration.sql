-- Second pass of the Personal/Team backfill.
--
-- The first pass matched the two slug conventions. It missed workspaces made
-- by `/api/register` before the slug became `workspace-<uuid>`: those carry an
-- ordinary slug but still the name registration generates, `<name>'s workspace`.
--
-- Both conditions are required, so a team workspace someone happened to name
-- after a person is not swept up: the name must match registration's output
-- AND the workspace must still have exactly one member. A personal workspace
-- that has since been shared is left as Team rather than guessed at — flipping
-- the column by hand is the fix for those.
UPDATE "Workspace" w
SET "isPersonal" = true
WHERE w."isPersonal" = false
  AND w."name" LIKE '%''s workspace'
  AND (SELECT COUNT(*) FROM "Membership" m WHERE m."workspaceId" = w."id") = 1;
