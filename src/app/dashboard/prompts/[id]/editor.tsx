"use client";

import { useActionState, useEffect, useMemo, useRef, useState } from "react";
import { History, Save, SlidersHorizontal } from "lucide-react";

import { composePrompt, variableNames } from "@/lib/prompts-core";
import {
  code,
  emptyIcon,
  emptyState,
  field,
  gutter,
  kbd,
  paneHeader,
  pill,
  pillOk,
  primary,
  sectionLabel,
  surface,
} from "@/lib/ui";

import { savePromptAction, type FormState } from "../../actions";

type Version = {
  id: string;
  title: string;
  body: string;
  tags: string;
  note: string;
  createdAt: string;
  authorName: string | null;
};

/** Borderless input for use inside a pane, which supplies the frame already. */
const bare =
  "w-full bg-transparent text-sm text-white outline-none placeholder:text-zinc-600";

export function PromptEditor({
  id,
  versions,
  editable,
}: {
  id: string;
  versions: Version[];
  editable: boolean;
}) {
  const latest = versions[0];
  const [body, setBody] = useState(latest.body);
  const [values, setValues] = useState<Record<string, string>>({});
  const [state, formAction, pending] = useActionState<FormState, FormData>(
    savePromptAction,
    {},
  );

  // Shared with the CLI rather than reimplemented — both are pure functions
  // with no browser dependency (src/lib/prompts-core.ts).
  const variables = useMemo(() => variableNames(body), [body]);
  const preview = useMemo(() => composePrompt(body, values), [body, values]);

  const formRef = useRef<HTMLFormElement>(null);
  const gutterRef = useRef<HTMLDivElement>(null);

  // ⌘S / Ctrl-S saves, because the button says it does. Bound on the window so
  // it works wherever the caret is in the form, and only when editing is
  // allowed — a viewer pressing it should get the browser's own dialog.
  useEffect(() => {
    if (!editable) return;

    function onKeyDown(event: KeyboardEvent) {
      if (event.key !== "s" || !(event.metaKey || event.ctrlKey)) return;
      event.preventDefault();
      formRef.current?.requestSubmit();
    }

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [editable]);

  const lines = body.split("\n").length;

  return (
    <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_320px] lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="min-w-0 space-y-6">
        <form ref={formRef} action={formAction} className={surface}>
          <input type="hidden" name="id" value={id} />

          {/* Name left, save right — the two things you reach for most, at the
              two ends of the strip that frames the text you are editing. */}
          <div className={paneHeader}>
            <input
              className={`${bare} min-w-0 flex-1 font-medium`}
              name="title"
              defaultValue={latest.title}
              required
              maxLength={120}
              disabled={!editable}
              aria-label="Title"
            />

            {editable ? (
              <button className={primary} type="submit" disabled={pending}>
                <Save size={14} aria-hidden="true" />
                {pending ? "Saving…" : "Save as new version"}
                <kbd className={kbd}>⌘S</kbd>
              </button>
            ) : (
              <span className={pill}>view only</span>
            )}
          </div>

          {/* Line numbers make a long prompt navigable and make a diff in the
              history pane something you can point at. The gutter is scrolled
              from the textarea rather than sharing its scrollbar, so the two
              cannot drift apart. */}
          <div className="flex max-h-[32rem] min-h-64">
            <div
              ref={gutterRef}
              aria-hidden="true"
              className={`${gutter} overflow-hidden`}
            >
              {Array.from({ length: lines }, (_, index) => (
                <div key={index}>{index + 1}</div>
              ))}
            </div>

            <textarea
              className="min-w-0 flex-1 resize-none bg-transparent px-3 py-3 font-mono text-xs leading-6 text-zinc-200 outline-none"
              name="body"
              value={body}
              onChange={(event) => setBody(event.target.value)}
              onScroll={(event) => {
                if (gutterRef.current) {
                  gutterRef.current.scrollTop = event.currentTarget.scrollTop;
                }
              }}
              required
              disabled={!editable}
              aria-label="Prompt body"
            />
          </div>

          {/* Metadata about the save, kept below the text it describes. */}
          <div className="grid gap-2 border-t border-zinc-800 bg-zinc-900/30 p-3 sm:grid-cols-2">
            <input
              className={field}
              name="tags"
              defaultValue={latest.tags}
              placeholder="Tags, comma separated"
              disabled={!editable}
              aria-label="Tags"
            />
            <input
              className={field}
              name="note"
              placeholder="What changed? (saved with this version)"
              maxLength={240}
              disabled={!editable}
              aria-label="Change note"
            />
          </div>

          {state.error ? (
            <p
              role="alert"
              className="border-t border-zinc-800 px-4 py-2.5 text-sm text-red-400"
            >
              {state.error}
            </p>
          ) : null}
        </form>

        {/* The preview pane keeps its place whether or not the prompt has
            variables yet, so the layout does not jump as one is typed. */}
        <section className={surface} aria-label="Preview">
          <div className={paneHeader}>
            <h2 className={sectionLabel}>Preview</h2>
            {variables.length > 0 ? (
              <span className="font-mono text-xs text-zinc-600">
                {variables.length} variable{variables.length === 1 ? "" : "s"}
              </span>
            ) : null}
          </div>

          {variables.length === 0 ? (
            <div className={emptyState}>
              <div className={emptyIcon}>
                <SlidersHorizontal size={18} aria-hidden="true" />
              </div>
              <p className="text-sm text-zinc-300">No variables yet</p>
              <p className="max-w-sm text-sm text-zinc-500">
                Write <code className="font-mono text-zinc-400">{"{{name}}"}</code> in
                the prompt and a field appears here to fill it in.
              </p>
            </div>
          ) : (
            <>
              <div className="grid gap-2 p-3 sm:grid-cols-2">
                {variables.map((name) => (
                  <label key={name} className="block">
                    <span className="mb-1 block font-mono text-xs text-zinc-500">
                      {name}
                    </span>
                    <input
                      className={field}
                      value={values[name] ?? ""}
                      onChange={(event) =>
                        setValues((previous) => ({
                          ...previous,
                          [name]: event.target.value,
                        }))
                      }
                    />
                  </label>
                ))}
              </div>

              <pre className={`${code} border-t border-zinc-800`}>{preview}</pre>
            </>
          )}
        </section>
      </div>

      <aside aria-label="Prompt history" className="min-w-0">
        <section className={`${surface} wrap-anywhere`}>
          <div className={paneHeader}>
            <History size={14} aria-hidden="true" className="text-zinc-500" />
            <h2 className={sectionLabel}>History</h2>
            <span className="ml-auto font-mono text-xs text-zinc-600">
              {versions.length}
            </span>
          </div>

          {/* Rows rather than a bordered timeline: the version number already
              carries the ordering, and the divider does the rest. */}
          <ol className="divide-y divide-zinc-800/60">
            {versions.map((version, index) => (
              <li key={version.id} className="px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-xs text-emerald-400">
                    v{versions.length - index}
                  </span>
                  {index === 0 ? <span className={pillOk}>current</span> : null}

                  {index !== 0 && editable ? (
                    <button
                      type="button"
                      onClick={() => setBody(version.body)}
                      className="ml-auto text-xs text-zinc-500 underline transition hover:text-zinc-200"
                    >
                      Load into editor
                    </button>
                  ) : null}
                </div>

                <p className="mt-1.5 text-sm text-zinc-300">{version.note}</p>
                <p className="mt-1 text-xs text-zinc-600">
                  {version.authorName ?? "Unknown"} · {version.createdAt.slice(0, 10)}
                </p>
              </li>
            ))}
          </ol>
        </section>
      </aside>
    </div>
  );
}
