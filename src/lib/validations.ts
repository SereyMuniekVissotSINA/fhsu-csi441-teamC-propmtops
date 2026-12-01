import { z } from "zod";

import {
  MAX_SNAPSHOT_NAME_CHARS,
  MAX_RUN_FILES,
  MAX_RUN_FILE_CHARS,
  MAX_RUN_TEXT_CHARS,
  MAX_TOOL_EVENTS_CHARS,
} from "@/lib/agent-runs";

export const loginSchema = z.object({
  email: z.email(),
  password: z.string().min(8, "Password must be at least 8 characters"),
});

export const registerSchema = loginSchema.extend({
  name: z.string().min(2, "Name must be at least 2 characters"),
});

export const updateProfileSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80, "Name must be 80 characters or fewer"),
  email: z.string().trim().pipe(z.email("Enter a valid email address")),
  // Required by the action only when the email changes on a password account.
  currentPassword: z.string().default(""),
});

// bcrypt only reads the first 72 bytes, so a longer password would silently
// stop mattering past that point; refuse it instead.
const newPassword = z.string()
  .min(8, "New password must be at least 8 characters")
  .max(72, "New password must be 72 characters or fewer");

export const changePasswordSchema = z.object({
  currentPassword: z.string().default(""),
  newPassword,
  confirmPassword: z.string(),
}).refine((data) => data.newPassword === data.confirmPassword, {
  path: ["confirmPassword"],
  message: "The new passwords do not match",
}).refine((data) => data.newPassword !== data.currentPassword, {
  path: ["newPassword"],
  message: "Choose a password different from your current one",
});

export const promptSchema = z.object({
  title: z.string().min(1, "Title is required").max(120),
  body: z.string().min(1, "Body is required"),
  tags: z.string().default(""),
});

export const workspaceRoles = ["OWNER", "EDITOR", "VIEWER"] as const;

export const createWorkspaceSchema = z.object({
  name: z.string().trim().min(1, "Name is required").max(60),
});

// Deleting a workspace takes every prompt, version, commit, run, snapshot and
// key with it, so the confirmation is the workspace's own name rather than a
// second click. The action compares it against the stored name; the schema only
// insists that something was typed.
export const deleteWorkspaceSchema = z.object({
  workspaceId: z.string().min(1),
  confirm: z.string().trim().min(1, "Type the workspace name to confirm."),
});

export const memberSchema = z.object({
  email: z.email("Enter the member's email address"),
  role: z.enum(workspaceRoles),
});

// Removing a member is a role of `null`, which the last-owner guard in
// `src/lib/authz.ts` understands.
export const updateMemberSchema = z.object({
  userId: z.string().min(1),
  role: z.enum(workspaceRoles).nullable(),
});

export const createApiKeySchema = z.object({
  name: z.string().trim().min(1, "Give the key a name").max(60),
});

// Creating a prompt needs a workspace; editing one only appends a version.
export const createPromptSchema = promptSchema.extend({
  workspaceId: z.string().min(1, "Choose a workspace"),
});

export const promptListQuerySchema = z.object({
  offset: z.string().regex(/^\d+$/).transform(Number)
    .pipe(z.number().int().min(0).max(2_147_483_647)).default(0),
});

export const updatePromptSchema = promptSchema.extend({
  note: z.string().trim().max(240).default("Updated prompt"),
});

// A code-generation run: the composed prompt to send, plus an optional commit
// message for the code it produces. The input cap matches the run routes.
export const generateCodeSchema = z.object({
  input: z.string().trim().min(1, "Nothing to send").max(16000),
  message: z.string().trim().max(240).default(""),
  promptVersionId: z.string().min(1).optional(),
});

// A `pops push`: one agent run, with both sides of every file it touched.
//
// `before`/`after` are nullable because that is what tells an added file from
// an empty one — null means the file was not on disk at that point. The caps
// come from `agent-runs.ts` so the CLI, the route and this schema agree on one
// set of limits; the server still classifies and re-normalizes what arrives,
// so nothing here is trusted as a verdict about what changed.
export const runFileSchema = z.object({
  path: z.string().min(1).max(200),
  before: z.string().max(MAX_RUN_FILE_CHARS).nullable(),
  after: z.string().max(MAX_RUN_FILE_CHARS).nullable(),
});

// A snapshot is a branch inside a workspace, so creating one needs the
// workspace first — there is nowhere else for it to belong.
export const createSnapshotSchema = z.object({
  workspaceId: z.string().min(1, "Choose a workspace"),
  name: z.string().trim().min(1, "Name the snapshot").max(MAX_SNAPSHOT_NAME_CHARS),
  // Reported by the CLI when it creates the branch while taking a baseline.
  // A snapshot made on the website has none until a machine baselines it.
  baselinedAt: z.iso.datetime().nullable().default(null),
});

// Renaming, retiring, and bringing back. Retiring is the only way a snapshot
// with runs under it leaves the pickers, because its runs are a record and
// deleting them is not on the table.
export const updateSnapshotSchema = z.union([
  z.object({ name: z.string().trim().min(1, "Name the snapshot").max(MAX_SNAPSHOT_NAME_CHARS) }),
  z.object({ action: z.enum(["archive", "unarchive"]) }),
  z.object({ baselinedAt: z.iso.datetime() }),
]);

export const createRunSchema = z.object({
  workspaceId: z.string().min(1, "Choose a workspace"),
  // The branch this run belongs to. Optional for one reason only: a push from
  // a CLI that predates workspace-owned snapshots sends `category` instead,
  // and the route finds or creates the snapshot from it.
  snapshotId: z.string().min(1).optional(),
  // Blank is allowed and means unfiled: a run pushed without a snapshot name
  // is still a run worth keeping.
  category: z.string().trim().max(MAX_SNAPSHOT_NAME_CHARS).default(""),
  baselineAt: z.iso.datetime().nullable().default(null),
  agent: z.string().trim().max(120).default(""),
  root: z.string().trim().max(400).default(""),
  prompt: z.string().max(MAX_RUN_TEXT_CHARS).default(""),
  response: z.string().max(MAX_RUN_TEXT_CHARS).default(""),
  toolEvents: z.string().max(MAX_TOOL_EVENTS_CHARS).default("[]"),
  files: z.array(runFileSchema).min(1, "Nothing changed, so there is no run to push").max(MAX_RUN_FILES),
});

// The three moves in the restore handshake: the website asks, the website
// withdraws, or the CLI reports that it has applied one.
export const restoreRunSchema = z.object({
  action: z.enum(["request", "cancel", "applied"]),
});

export type LoginInput = z.infer<typeof loginSchema>;
export type RegisterInput = z.infer<typeof registerSchema>;
export type UpdateProfileInput = z.infer<typeof updateProfileSchema>;
export type ChangePasswordInput = z.infer<typeof changePasswordSchema>;
export type PromptInput = z.infer<typeof promptSchema>;
export type CreateWorkspaceInput = z.infer<typeof createWorkspaceSchema>;
export type DeleteWorkspaceInput = z.infer<typeof deleteWorkspaceSchema>;
export type CreatePromptInput = z.infer<typeof createPromptSchema>;
export type UpdatePromptInput = z.infer<typeof updatePromptSchema>;
export type GenerateCodeInput = z.infer<typeof generateCodeSchema>;
export type CreateRunInput = z.infer<typeof createRunSchema>;
export type RestoreRunInput = z.infer<typeof restoreRunSchema>;
export type CreateSnapshotInput = z.infer<typeof createSnapshotSchema>;
export type UpdateSnapshotInput = z.infer<typeof updateSnapshotSchema>;
