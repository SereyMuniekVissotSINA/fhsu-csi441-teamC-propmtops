import { NextResponse } from "next/server";

import { failure, invalid, readJson } from "@/lib/api";
import { generateApiKey } from "@/lib/api-keys";
import { AuthzError, requireMember } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import { KEY_ROLE, ownKeysOnly } from "@/lib/roles";
import { createApiKeySchema } from "@/lib/validations";

// Keys are per-person: every member who can write gets their own, because a
// key's creator is who its writes are attributed to. Minting therefore needs
// only the authority the key itself carries (`KEY_ROLE`), while seeing and
// revoking *other people's* keys stays with owners.
//
// All three handlers go through `requireMember`, which needs a session — that
// is what stops a key from minting another key, and it has to stay that way.

export async function GET(_request: Request, { params }: RouteContext<"/api/workspaces/[id]/keys">) {
  try {
    const { id } = await params;
    const { session, role } = await requireMember(id, KEY_ROLE);

    // `hashedKey` is deliberately never selected — there is nothing useful a
    // caller can do with it, and it should not travel over the wire.
    const keys = await prisma.apiKey.findMany({
      where: {
        workspaceId: id,
        ...ownKeysOnly(role, session.user.id),
      },
      orderBy: { createdAt: "desc" },
      select: {
        id: true,
        name: true,
        prefix: true,
        lastUsedAt: true,
        revokedAt: true,
        createdAt: true,
      },
    });

    return NextResponse.json(keys);
  } catch (error) {
    return failure(error);
  }
}

export async function POST(request: Request, { params }: RouteContext<"/api/workspaces/[id]/keys">) {
  try {
    const { id } = await params;
    // `KEY_ROLE`, not OWNER: you may issue a credential that carries exactly
    // the authority you already hold, and no more. A viewer is refused.
    const { session } = await requireMember(id, KEY_ROLE);

    const parsed = createApiKeySchema.safeParse(await readJson(request));
    if (!parsed.success) return invalid(parsed.error);

    const { key, hashedKey, prefix } = generateApiKey();

    const created = await prisma.apiKey.create({
      // The creator is recorded so requests made with this key have an author
      // to attribute writes to (see `requireAuthorId` in src/lib/api-auth.ts).
      data: {
        workspaceId: id,
        name: parsed.data.name,
        hashedKey,
        prefix,
        createdById: session.user.id,
      },
      select: { id: true, name: true, prefix: true, createdAt: true },
    });

    // The only time the plaintext is ever returned. It cannot be recovered
    // later, so the UI has to make the user copy it now.
    return NextResponse.json({ ...created, key }, { status: 201 });
  } catch (error) {
    return failure(error);
  }
}

export async function DELETE(request: Request, { params }: RouteContext<"/api/workspaces/[id]/keys">) {
  try {
    const { id } = await params;
    const { session, role } = await requireMember(id, KEY_ROLE);

    const keyId = new URL(request.url).searchParams.get("keyId");
    if (!keyId) throw new AuthzError(404, "Which key? Pass ?keyId=.");

    // Revoked rather than deleted, so an audit of past keys survives.
    //
    // Ownership is part of the `where`, not a check before it: a member trying
    // to revoke someone else's key matches no row and gets the same "not
    // found" a stale id gets, so the attempt cannot confirm the key exists.
    const { count } = await prisma.apiKey.updateMany({
      where: {
        id: keyId,
        workspaceId: id,
        revokedAt: null,
        ...ownKeysOnly(role, session.user.id),
      },
      data: { revokedAt: new Date() },
    });
    if (count === 0) throw new AuthzError(404, "Key not found or already revoked.");

    return NextResponse.json({ revoked: keyId });
  } catch (error) {
    return failure(error);
  }
}
