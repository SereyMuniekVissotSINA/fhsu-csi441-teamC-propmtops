"""Generate docs/Prompt-Ops-Demo-Script.pdf

A presenter's script: what to say, what to click, in order, with timings.
Same house style as the other guides in docs/ — see make-connect-pdf.py.

Only ASCII plus WinAnsiEncoding characters (em dash, curly quotes, bullet);
ReportLab's built-in fonts have no arrow glyphs and would draw black boxes.
"""

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import inch
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    KeepTogether,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)

OUT = (
    "/Users/kengsak/Desktop/Change/Fall2026_FHSU/Software Engineering/"
    "Prompt_Ops/docs/Prompt-Ops-Demo-Script.pdf"
)
APP = "https://fhsu-csi441-team-c-propmtops.vercel.app"
DOC_NAME = "Prompt Ops — Demo Script"

INK = colors.HexColor("#1a1a1a")
MUTED = colors.HexColor("#5f5f5f")
RULE = colors.HexColor("#c8c8c8")
HEADBG = colors.HexColor("#eeeeee")
CODEBG = colors.HexColor("#f4f4f4")
SAYBG = colors.HexColor("#f0f6f2")


def style(name, **kw):
    base = dict(fontName="Helvetica", fontSize=9.5, leading=13.5, textColor=INK,
                alignment=TA_LEFT, spaceAfter=6)
    base.update(kw)
    return ParagraphStyle(name, **base)


S = {
    "title": style("title", fontName="Helvetica-Bold", fontSize=19, leading=23, spaceAfter=4),
    "subtitle": style("subtitle", fontSize=11, leading=15, textColor=MUTED, spaceAfter=2),
    "team": style("team", fontSize=9, leading=12, textColor=MUTED, spaceAfter=14),
    "h1": style("h1", fontName="Helvetica-Bold", fontSize=13.5, leading=17,
                spaceBefore=15, spaceAfter=6),
    "h2": style("h2", fontName="Helvetica-Bold", fontSize=10.5, leading=14,
                spaceBefore=10, spaceAfter=4),
    "body": style("body"),
    "say": style("say", fontSize=9.5, leading=14, backColor=SAYBG, borderPadding=8,
                 spaceBefore=4, spaceAfter=8, leftIndent=2, rightIndent=2),
    "do": style("do", fontSize=9, leading=13, leftIndent=14, bulletIndent=3, spaceAfter=3),
    "cell": style("cell", fontSize=8.5, leading=11.5, spaceAfter=0),
    "cellb": style("cellb", fontSize=8.5, leading=11.5, spaceAfter=0, fontName="Helvetica-Bold"),
    "cellm": style("cellm", fontSize=8, leading=11.5, spaceAfter=0, fontName="Courier"),
    "code": style("code", fontName="Courier", fontSize=8.5, leading=12.5, backColor=CODEBG,
                  borderPadding=7, spaceBefore=4, spaceAfter=9, leftIndent=2, rightIndent=2),
    "note": style("note", fontSize=8.5, leading=12.5, textColor=MUTED, spaceAfter=8),
}


def header(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(0.9 * inch, letter[1] - 0.62 * inch, DOC_NAME)
    canvas.drawRightString(letter[0] - 0.9 * inch, letter[1] - 0.62 * inch, str(doc.page))
    canvas.setStrokeColor(RULE)
    canvas.setLineWidth(0.5)
    canvas.line(0.9 * inch, letter[1] - 0.72 * inch,
                letter[0] - 0.9 * inch, letter[1] - 0.72 * inch)
    canvas.restoreState()


def code(text):
    lines = []
    for line in text.replace("&", "&amp;").replace("<", "&lt;").split("\n"):
        stripped = line.lstrip(" ")
        lines.append("&nbsp;" * (len(line) - len(stripped)) + stripped)
    return KeepTogether(Paragraph("<br/>".join(lines), S["code"]))


def say(text):
    return Paragraph(f"<b>Say:</b> {text}", S["say"])


def do(items):
    return [Paragraph(f"• {i}", S["do"]) for i in items]


def table(rows, widths, head=True):
    data = []
    for i, row in enumerate(rows):
        rendered = []
        for cell in row:
            if isinstance(cell, tuple):
                rendered.append(Paragraph(cell[0].replace("<", "&lt;"), S["cellm"]))
            else:
                rendered.append(Paragraph(cell, S["cellb"] if (head and i == 0) else S["cell"]))
        data.append(rendered)
    t = Table(data, colWidths=widths, repeatRows=1 if head else 0)
    cmds = [
        ("GRID", (0, 0), (-1, -1), 0.4, RULE),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("LEFTPADDING", (0, 0), (-1, -1), 6),
        ("RIGHTPADDING", (0, 0), (-1, -1), 6),
        ("TOPPADDING", (0, 0), (-1, -1), 5),
        ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
    ]
    if head:
        cmds.append(("BACKGROUND", (0, 0), (-1, 0), HEADBG))
    t.setStyle(TableStyle(cmds))
    t.spaceBefore = 2
    t.spaceAfter = 10
    return t


story = []
A = story.append
E = story.extend

# ---- Title -----------------------------------------------------------------
A(Paragraph("Demo Script", S["title"]))
A(Paragraph("A 15-minute walkthrough of Prompt Ops, in the order it tells best",
            S["subtitle"]))
A(Paragraph("FHSU CSI 441 — Team C", S["team"]))

A(Paragraph(
    "Six acts, each with the line to open on and the actions to take. Timings are a guide — "
    "Acts 1 to 3 are the product, Act 4 and 5 are what makes it more than a CRUD app, Act 6 "
    f"closes. The demo runs against <font name='Courier' size='8.5'>{APP}</font>.", S["body"]))

# ---- Prep ------------------------------------------------------------------
A(Paragraph("Before you present", S["h1"]))
A(Paragraph(
    "Most of these exist because an empty workspace makes a working feature look broken. The "
    "library, the graph and the analytics page all render honest empty states, which is correct "
    "behaviour and a terrible demo.", S["body"]))
A(table([
    ["Do this first", "Why"],
    ["Create 3 or 4 prompts, with <b>overlapping tags</b>",
     "The library search and the relationship graph have nothing to show otherwise. Shared tags "
     "are what the graph draws edges from."],
    ["Save at least 2 versions of one prompt",
     "History, comparison and revert are the heart of Act 2 and need something to compare."],
    ["Push at least one agent run before the demo",
     "Act 5 is stronger showing an existing run than waiting for one. Record a second one live."],
    ["Have a second account in the workspace",
     "Roles and attribution (Act 3) need somebody other than you."],
    ["Confirm the CLI points at the deployment",
     "<font name='Courier' size='8'>pops auth status</font> should print the deployed URL, not "
     "localhost."],
    ["Decide about code generation",
     "Generating code is disabled outside development on purpose, so a hosted instance cannot "
     "spend API credit. To show it, run locally; otherwise skip it and say why — the reason is "
     "a good answer."],
    ["Open the tabs you need in advance",
     "Dashboard, Team, Token analytics, and a terminal. Switching tabs mid-sentence reads as "
     "hesitation."],
], [2.3 * inch, 4.35 * inch]))

# ---- The pitch -------------------------------------------------------------
A(Paragraph("The one-line pitch", S["h1"]))
A(say(
    "&ldquo;Teams version their code, but their prompts live in chat logs and sticky notes. "
    "Prompt Ops is version control for prompts &mdash; and for the code those prompts generate. "
    "Same prompt library in your browser, your terminal, and your editor.&rdquo;"))

# ---- Act 1 -----------------------------------------------------------------
A(Paragraph("Act 1 — The library (3 min)", S["h1"]))
A(say(
    "&ldquo;Everything lives in a workspace. A workspace holds prompts, their whole history, "
    "and the keys that reach them.&rdquo;"))
E(do([
    "Sign in. Land on the dashboard and point at the workspace switcher — personal vs team.",
    "Write a prompt in the <b>New prompt</b> form. Give it a title, a body with "
    "<b>{{variables}}</b>, and a tag.",
    "Stress the variables: &ldquo;this is a template, not one request &mdash; the parts that "
    "change are named.&rdquo;",
    "Open the prompt to show the editor, its tags, and its detected variables.",
]))
A(Paragraph(
    "<b>If asked &ldquo;why not a Google Doc?&rdquo;</b> — because a doc cannot tell you which "
    "version produced which output, and cannot be read by an agent in your editor. Both are "
    "coming up.", S["note"]))

# ---- Act 2 -----------------------------------------------------------------
A(Paragraph("Act 2 — Versioning and history (3 min)", S["h1"]))
A(say(
    "&ldquo;This is the part that makes it version control rather than storage. Editing a "
    "prompt never overwrites it &mdash; it appends a new version.&rdquo;"))
E(do([
    "Edit the prompt body and save. Point out that a new version appeared rather than the old "
    "one changing.",
    "Open <b>History</b> and compare two versions. Show the diff.",
    "Revert to the earlier version — then show that the revert <b>also became a new version</b>.",
    "Say the consequence out loud: &ldquo;history is append-only, so there is no undo, and "
    "nothing can be quietly rewritten.&rdquo;",
]))
A(Paragraph(
    "<b>The point to land:</b> an append-only log is the only reason comparison, blame and "
    "revert can be trusted. It is a deliberate constraint, not a missing feature.", S["note"]))

# ---- Act 3 -----------------------------------------------------------------
A(Paragraph("Act 3 — A team, not a person (3 min)", S["h1"]))
A(say(
    "&ldquo;Prompts are team assets, so the permissions have to be real.&rdquo;"))
E(do([
    "Open <b>Team</b>. Show members and roles: owner, editor, viewer.",
    "Explain the ladder in one line each: viewers read, editors write prompts, owners manage "
    "people and the workspace.",
    "Show the activity feed — who changed what, drawn from the version history itself.",
    "Generate an API key. Note that it is shown <b>once</b> and only its hash is stored.",
]))
A(say(
    "&ldquo;One design decision worth calling out: anything done with a key is credited to "
    "whoever created that key. So everyone mints their own &mdash; a shared key would make the "
    "whole team&rsquo;s history read as one person&rsquo;s work.&rdquo;"))
A(Paragraph(
    "<b>If asked about viewers:</b> a viewer cannot hold a key at all, because a key can write. "
    "Issuing a credential never grants authority the issuer does not already have.", S["note"]))

# ---- Act 4 -----------------------------------------------------------------
A(Paragraph("Act 4 — Out of the browser (4 min)", S["h1"]))
A(say(
    "&ldquo;The web app is one client. The same API serves a terminal client and an editor "
    "agent, so the library follows you to wherever you actually work.&rdquo;"))

A(Paragraph("The terminal", S["h2"]))
A(code(
    "pops whoami         # which key, which workspace, who writes are credited to\n"
    "pops prompts        # the same list as the dashboard\n"
    "pops show <prompt>  # body and variables\n"
    "pops               # the interactive shell"))
E(do([
    "Run <font name='Courier' size='8'>pops prompts</font> beside the browser so the two lists "
    "obviously match.",
    "Open the shell and use <font name='Courier' size='8'>\\dp</font> then "
    "<font name='Courier' size='8'>\\d &lt;prompt&gt;</font> — it browses a workspace the way "
    "psql browses a database.",
    "Mention the install story: one file, Node 20+, served by the app itself. No clone, no "
    "package manager.",
]))

A(Paragraph("The editor", S["h2"]))
A(say(
    "&ldquo;And this is the part I would actually use daily &mdash; the agent in my editor can "
    "read and write the library without me leaving it.&rdquo;"))
E(do([
    "Show the MCP config: a URL and an Authorization header. <b>Nothing to install.</b>",
    "In the editor, ask the agent to list the prompts, then to append a version.",
    "Switch to the browser and refresh — the new version is there, credited to the key's owner.",
    "Name the five tools: list, read, create, append, compose.",
]))
A(Paragraph(
    "<b>Why no &ldquo;run the prompt&rdquo; tool?</b> The calling agent already has its own "
    "model; spending ours would add nothing. Administration is absent for the same reason a key "
    "cannot mint another key.", S["note"]))

# ---- Act 5 -----------------------------------------------------------------
A(Paragraph("Act 5 — Agent runs, the part nothing else does (3 min)", S["h1"]))
A(say(
    "&ldquo;Last piece, and it is the one I am most pleased with. A prompt produces code. That "
    "code lands in some other project on my disk &mdash; so how do you version the <i>result</i> "
    "of a prompt?&rdquo;"))
A(code(
    "pops snapshot                      # name a branch, baseline this project's files\n"
    "# ...let the agent edit files...\n"
    "pops status --diff                 # what changed since the baseline\n"
    "pops push --prompt \"what I asked for\"\n"
    "pops agent claude \"the task\"       # or: run the agent and record it in one step"))
E(do([
    "Take a snapshot in a <b>different</b> project folder, to make the point that runs are about "
    "code elsewhere.",
    "Let an agent change a file (or change one yourself), then "
    "<font name='Courier' size='8'>pops status --diff</font>.",
    "Push the run. Open it in the browser: the diff, the files, the prompt that caused it.",
    "Show <b>restore</b> putting the pre-run files back — the undo that prompt history "
    "deliberately does not have.",
]))
A(Paragraph(
    "<b>The point to land:</b> pushing a run reaches no model, so it works against the "
    "deployment. The branch and its runs live in the workspace; the baseline stays in the "
    "project&rsquo;s <font name='Courier' size='8'>.pops</font> folder.", S["note"]))

# ---- Act 6 -----------------------------------------------------------------
A(Paragraph("Act 6 — Cost, and close (2 min)", S["h1"]))
E(do([
    "Open <b>Token analytics</b>: tokens per day, per provider, per model, per member.",
    "Note the permission rule — owners see the whole team, everyone else sees only their own.",
    "Mention where the numbers come from: code generation runs, and usage reported by external "
    "apps through a workspace key.",
]))
A(say(
    "&ldquo;So: prompts are versioned like code, the history cannot be rewritten, the same "
    "library reaches your browser, your terminal and your editor, the code a prompt generates is "
    "tracked back to the exact version that produced it &mdash; and you can see what it all "
    "cost.&rdquo;"))

# ---- Questions -------------------------------------------------------------
A(Paragraph("Questions you should expect", S["h1"]))
A(table([
    ["Question", "Answer"],
    ["Why can&rsquo;t I generate code on the live site?",
     "Deliberate. The generate route refuses outside development so a public instance cannot "
     "spend API credit. Reading past generated commits works everywhere."],
    ["What if I lose my API key?",
     "You mint a new one. Only a hash is stored, so it is unrecoverable by design — and "
     "revoking the old one takes effect immediately."],
    ["Can two people edit the same prompt at once?",
     "Yes. Both edits append; neither is lost. Generated-code commits use a per-prompt counter, "
     "and a run that loses the race re-reads the tip and appends behind the winner."],
    ["Is any of this tested?",
     "152 unit tests over the pure logic — roles, permissions, prompt composition, the "
     "append-only commit rules, diffing, and token aggregation."],
    ["What happens when someone leaves the team?",
     "Their key stops working. A key&rsquo;s authority is re-read from its creator&rsquo;s "
     "current membership on every request, so removing them ends their CLI and agent access at "
     "once rather than when an owner remembers to revoke it."],
], [2.2 * inch, 4.45 * inch]))

# ---- Failure modes ---------------------------------------------------------
A(Paragraph("If something breaks mid-demo", S["h1"]))
A(table([
    ["Symptom", "Say this, then move on"],
    ["A page looks empty",
     "&ldquo;This workspace has no prompts yet&rdquo; — switch to the prepared workspace. The "
     "empty state is correct, not a fault."],
    [("'pops' is not recognized",),
     "You are on a machine without it on the PATH. Use "
     "<font name='Courier' size='8'>node pops.mjs</font>, or switch to the prepared terminal."],
    [("API key is not valid",),
     "The key is from a different instance, or its workspace was deleted. Generate a fresh one "
     "from the dashboard — it takes five seconds and makes a good point about revocation."],
    ["Token analytics is empty",
     "No AI usage recorded in the window yet. Widen the window, or explain the two sources and "
     "move on — it is a reporting surface, not a live meter."],
    ["The editor agent will not connect",
     "Fall back to the terminal; it proves the same API. Say the editor is one client of it, "
     "which is the architectural point anyway."],
], [1.85 * inch, 4.8 * inch]))

A(Spacer(1, 4))
A(Paragraph(
    "<b>Closing advice:</b> if you are short on time, cut Act 6 and the graph view. Do not cut "
    "Act 2 or Act 5 — append-only history and agent runs are the two things that distinguish "
    "this from a notes app with a database behind it.", S["body"]))

# ---- Build -----------------------------------------------------------------
doc = BaseDocTemplate(OUT, pagesize=letter,
                      leftMargin=0.9 * inch, rightMargin=0.9 * inch,
                      topMargin=0.95 * inch, bottomMargin=0.85 * inch,
                      title="Prompt Ops — Demo Script",
                      author="FHSU CSI 441 — Team C",
                      subject="Presenter's walkthrough of Prompt Ops")
frame = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="body")
doc.addPageTemplates([PageTemplate(id="all", frames=[frame], onPage=header)])
doc.build(story)
print("wrote", OUT)
