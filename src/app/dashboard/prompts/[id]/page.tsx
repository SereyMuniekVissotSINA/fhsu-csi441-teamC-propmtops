import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ChevronRight, FileText, TrendingUp } from "lucide-react";

import { canEdit, requireSessionPage } from "@/lib/authz";
import { prisma } from "@/lib/prisma";
import {
  action,
  container,
  crumb,
  crumbs,
  entityHeader,
  entityIcon,
  entityTitle,
  pill,
  sectionLabel,
} from "@/lib/ui";

import { DeletePrompt } from "./delete-prompt";
import { PromptEditor } from "./editor";

export const metadata: Metadata = {
  title: "Prompt | PromptOps",
};

export default async function PromptPage({
  params,
}: PageProps<"/dashboard/prompts/[id]">) {
  const { id } = await params;
  const session = await requireSessionPage(`/dashboard/prompts/${id}`);

  const prompt = await prisma.prompt.findFirst({
    // Scoped by membership in the same query: a prompt in someone else's
    // workspace is indistinguishable from one that does not exist.
    where: {
      id,
      workspace: { members: { some: { userId: session.user.id } } },
    },
    include: {
      workspace: {
        select: {
          id: true,
          name: true,
          slug: true,
          members: { where: { userId: session.user.id }, select: { role: true } },
        },
      },
      versions: {
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        include: { author: { select: { name: true } } },
      },
    },
  });

  if (!prompt || prompt.versions.length === 0) notFound();

  const role = prompt.workspace.members[0]?.role ?? "VIEWER";

  return (
    <main className={`${container} py-8`}>
      {/* A trail rather than a back arrow: it names where you are as well as
          where you came from, which matters once a prompt is reachable from
          the library and the graph too. */}
      <nav aria-label="Breadcrumb" className={`${crumbs} mb-4`}>
        <Link className={crumb} href={`/dashboard?workspace=${prompt.workspace.slug}`}>
          {prompt.workspace.name}
        </Link>
        <ChevronRight size={14} aria-hidden="true" className="text-zinc-700" />
        <span className="truncate text-zinc-300">{prompt.title}</span>
      </nav>

      <header className={`${entityHeader} mb-8`}>
        <div className={entityIcon}>
          <FileText size={18} aria-hidden="true" />
        </div>
        <h1 className={entityTitle}>{prompt.title}</h1>

        {/* Which version you are about to append to. Saving writes v+1, so the
            number shown is the one you are editing from, not the one you get. */}
        <span className={pill}>Editing v{prompt.versions.length}</span>

        <Link
          className={`${action} ml-auto`}
          href={`/dashboard/prompts/${id}/analytics`}
        >
          <TrendingUp size={14} aria-hidden="true" />
          Token usage &amp; savings
        </Link>
      </header>

      <PromptEditor
        id={prompt.id}
        editable={canEdit(role)}
        versions={prompt.versions.map((version) => ({
          id: version.id,
          title: version.title,
          body: version.body,
          tags: version.tags,
          note: version.note,
          // Dates cannot cross the server/client boundary as Date objects.
          createdAt: version.createdAt.toISOString(),
          authorName: version.author?.name ?? null,
        }))}
      />

      {canEdit(role) && (
        <section className="mt-10 border-t border-zinc-800 pt-6">
          <h2 className={`${sectionLabel} mb-1`}>Danger zone</h2>
          <p className="mb-4 text-xs text-zinc-500">
            Removes this prompt and its history from the database.
          </p>
          <DeletePrompt id={prompt.id} title={prompt.title} />
        </section>
      )}
    </main>
  );
}
