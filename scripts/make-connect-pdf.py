"""Generate docs/Prompt-Ops-Connecting-A-New-User.pdf

Matches the house style of the existing guides in docs/: running header with the
document name and page number, a title block with a one-line subtitle and the
team line, prose, bordered tables with a grey header row, and Note callouts.

Only ASCII plus characters present in WinAnsiEncoding (em dash, curly quotes,
bullet) are used — ReportLab's built-in fonts have no glyph for arrows, which
would render as solid black boxes.
"""

from reportlab.lib import colors
from reportlab.lib.enums import TA_LEFT
from reportlab.lib.pagesizes import letter
from reportlab.lib.styles import ParagraphStyle, getSampleStyleSheet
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
    "Prompt_Ops/docs/Prompt-Ops-Connecting-A-New-User.pdf"
)
APP = "https://fhsu-csi441-team-c-propmtops.vercel.app"
DOC_NAME = "Prompt Ops — Connecting a New User"

INK = colors.HexColor("#1a1a1a")
MUTED = colors.HexColor("#5f5f5f")
RULE = colors.HexColor("#c8c8c8")
HEADBG = colors.HexColor("#eeeeee")
CODEBG = colors.HexColor("#f4f4f4")
ACCENT = colors.HexColor("#0b7a4c")

ss = getSampleStyleSheet()


def style(name, **kw):
    base = dict(fontName="Helvetica", fontSize=9.5, leading=13.5, textColor=INK,
                alignment=TA_LEFT, spaceAfter=6)
    base.update(kw)
    return ParagraphStyle(name, **base)


S = {
    "title": style("title", fontName="Helvetica-Bold", fontSize=19, leading=23,
                   spaceAfter=4),
    "subtitle": style("subtitle", fontSize=11, leading=15, textColor=MUTED, spaceAfter=2),
    "team": style("team", fontSize=9, leading=12, textColor=MUTED, spaceAfter=14),
    "h1": style("h1", fontName="Helvetica-Bold", fontSize=13.5, leading=17,
                spaceBefore=16, spaceAfter=7),
    "h2": style("h2", fontName="Helvetica-Bold", fontSize=11, leading=14,
                spaceBefore=11, spaceAfter=5),
    "body": style("body"),
    "cell": style("cell", fontSize=8.5, leading=11.5, spaceAfter=0),
    "cellb": style("cellb", fontSize=8.5, leading=11.5, spaceAfter=0,
                   fontName="Helvetica-Bold"),
    "cellm": style("cellm", fontSize=8, leading=11.5, spaceAfter=0, fontName="Courier"),
    "code": style("code", fontName="Courier", fontSize=8.5, leading=12.5,
                  backColor=CODEBG, borderPadding=7, spaceBefore=4, spaceAfter=9,
                  leftIndent=2, rightIndent=2),
    "note": style("note", fontSize=9, leading=13, backColor=colors.HexColor("#f0f6f2"),
                  borderPadding=8, spaceBefore=6, spaceAfter=10),
    "bullet": style("bullet", leftIndent=13, bulletIndent=3, spaceAfter=3),
}


def header(canvas, doc):
    canvas.saveState()
    canvas.setFont("Helvetica", 7.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(0.9 * inch, letter[1] - 0.62 * inch, DOC_NAME)
    canvas.drawRightString(letter[0] - 0.9 * inch, letter[1] - 0.62 * inch, str(doc.page))
    canvas.setStrokeColor(RULE)
    canvas.setLineWidth(0.5)
    canvas.line(0.9 * inch, letter[1] - 0.72 * inch, letter[0] - 0.9 * inch,
                letter[1] - 0.72 * inch)
    canvas.restoreState()


def code(text):
    # Paragraph collapses leading whitespace, which flattens indented JSON into
    # a left-aligned blob. These blocks get copied, so the shape has to survive:
    # turn each line's leading spaces into non-breaking ones.
    lines = []
    for line in text.replace("&", "&amp;").replace("<", "&lt;").split("\n"):
        stripped = line.lstrip(" ")
        lines.append("&nbsp;" * (len(line) - len(stripped)) + stripped)
    para = Paragraph("<br/>".join(lines), S["code"])
    # KeepTogether, because half a JSON object at a page break is unusable —
    # these blocks are all short enough to move whole to the next page.
    return KeepTogether(para)


def table(rows, widths, head=True):
    data = []
    for i, row in enumerate(rows):
        rendered = []
        for cell in row:
            if isinstance(cell, tuple):  # (text, "mono")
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


def bullets(items):
    return [Paragraph(f"\u2022 {i}", S["bullet"]) for i in items]


story = []
A = story.append

# ---- Title ------------------------------------------------------------------
A(Paragraph("Connecting a New User", S["title"]))
A(Paragraph("Three ways to reach a deployed Prompt Ops, and what each one costs to set up",
            S["subtitle"]))
A(Paragraph("FHSU CSI 441 — Team C", S["team"]))

A(Paragraph(
    "Prompt Ops is version control for prompts and for the code they generate. This guide is "
    "for someone who wants to use an instance that is already running — not to develop the app "
    "itself. Everything below is against the deployment at "
    f"<font name='Courier' size='8.5'>{APP}</font>.", S["body"]))

A(Paragraph(
    "Pick one route. The first needs nothing installed at all; the last is only for people "
    "working on Prompt Ops itself.", S["body"]))

# ---- Routes -----------------------------------------------------------------
A(Paragraph("Which route", S["h1"]))
A(table([
    ["Route", "You install", "What you get"],
    ["<b>A. Editor (MCP)</b>", "Nothing",
     "An editor agent can list, read, create and version prompts without leaving the editor."],
    ["<b>B. Terminal (CLI)</b>", "Node 20+ and one downloaded file",
     "The full <font name='Courier' size='8'>pops</font> command: prompts, snapshots, agent "
     "runs, restore, and an interactive shell."],
    ["<b>C. Checkout</b>", "Bun, Git, and a clone",
     "Everything, plus the app and its source. Only needed to change Prompt Ops."],
], [1.15 * inch, 1.75 * inch, 3.75 * inch]))

A(Paragraph(
    "Routes A and B both need an API key, so start there. They can be used together.", S["body"]))

# ---- Step 1: key ------------------------------------------------------------
A(Paragraph("First: get your own API key", S["h1"]))
A(Paragraph(
    f"Sign in at <font name='Courier' size='8.5'>{APP}</font>, then use "
    "<b>Generate API key</b> on your dashboard. The key is shown once — only a hash of it is "
    "stored — so copy it before closing the panel.", S["body"]))
A(Paragraph(
    "<b>Mint your own rather than borrowing one.</b> Everything done with a key is credited to "
    "the person who created it, so a shared key makes the whole team's history read as one "
    "person's work. Editors and owners can create their own; a viewer cannot, because a key can "
    "write.", S["note"]))
A(Paragraph("What a key can and cannot do", S["h2"]))
A(table([
    ["A key can", "A key cannot"],
    ["Read and write prompts in exactly one workspace, acting as an editor there.",
     "Manage members, create another key, or delete a prompt."],
], [3.3 * inch, 3.3 * inch]))
A(Paragraph(
    "A key is only valid on the instance that issued it. A key from another deployment answers "
    "<font name='Courier' size='8.5'>API key is not valid</font>.", S["body"]))

# ---- Route A ----------------------------------------------------------------
A(Paragraph("Route A — Connect your editor (nothing to install)", S["h1"]))
A(Paragraph(
    "The deployment hosts the MCP server itself, so your editor talks to it over HTTPS. There "
    "is no package to install and nothing to keep up to date.", S["body"]))
A(Paragraph("Add this to your MCP client's configuration:", S["body"]))
A(code(
    '{\n'
    '  "mcpServers": {\n'
    '    "prompt-ops": {\n'
    '      "type": "http",\n'
    f'      "url": "{APP}/api/mcp",\n'
    '      "headers": { "Authorization": "Bearer pops_your_key_here" }\n'
    '    }\n'
    '  }\n'
    '}'))
A(Paragraph(
    "Two values are the actual contract: the URL above and an "
    "<font name='Courier' size='8.5'>Authorization: Bearer</font> header carrying your key. "
    "The JSON around them varies by client — the top-level key especially, and a wrong one "
    "fails silently with no error.", S["body"]))
A(table([
    ["Client", "Configuration file", "Top-level key"],
    ["VS Code (Copilot)", ".vscode/mcp.json, or MCP: Open User Configuration", ("servers",)],
    ["Cursor", ".cursor/mcp.json or ~/.cursor/mcp.json", ("mcpServers",)],
    ["Claude Desktop", "claude_desktop_config.json", ("mcpServers",)],
    ["Claude Code", ".mcp.json in the project root, or claude mcp add", ("mcpServers",)],
], [1.4 * inch, 3.7 * inch, 1.55 * inch]))
A(Paragraph(
    "If your client rejects the shape, the <b>How to connect</b> page inside the app generates "
    "the exact configuration with your URL and key already filled in. Restart the editor, then "
    "ask the agent to list your prompts. An empty list means it connected and the workspace has "
    "no prompts yet — that is not an error.", S["body"]))
A(Paragraph("The five tools the agent gets", S["h2"]))
A(table([
    ["Tool", "What it does"],
    [("list_prompts",), "id, title, version count, workspace"],
    [("get_prompt",), "current body, tags, variables, version history"],
    [("create_prompt",), "saves a new prompt"],
    [("append_version",), "appends a version; omitted fields carry forward"],
    [("compose",), "fills in variables and returns the text — stores nothing"],
], [1.5 * inch, 5.15 * inch]))
A(Paragraph(
    "Prompt history is append-only. <font name='Courier' size='8.5'>append_version</font> never "
    "edits a version in place, and there is no undo. Running a prompt against a model and "
    "anything administrative are deliberately absent.", S["body"]))

# ---- Route B ----------------------------------------------------------------
A(Paragraph("Route B — Use the pops CLI (Node 20+)", S["h1"]))
A(Paragraph(
    "The whole CLI is one file, served by the app itself, so it always matches the deployment. "
    "There is nothing to install from a package manager and no clone.", S["body"]))
A(Paragraph("macOS and Linux", S["h2"]))
A(code(
    f"curl -L -o pops.mjs {APP}/pops.mjs\n"
    "node pops.mjs auth login --key pops_your_key_here \\\n"
    f"  --url {APP}\n"
    "node pops.mjs whoami"))
A(Paragraph("Windows (PowerShell)", S["h2"]))
A(code(
    f"curl.exe -L -o pops.mjs {APP}/pops.mjs\n"
    "node pops.mjs auth login --key pops_your_key_here `\n"
    f"  --url {APP}\n"
    "node pops.mjs whoami"))
A(Paragraph(
    "Use <font name='Courier' size='8.5'>curl.exe</font>, not "
    "<font name='Courier' size='8.5'>curl</font>. PowerShell 5.1 aliases "
    "<font name='Courier' size='8.5'>curl</font> to Invoke-WebRequest, which takes entirely "
    "different flags and fails with a confusing parameter error.", S["note"]))
A(Paragraph(
    "<font name='Courier' size='8.5'>auth login</font> stores the key and the URL together in "
    "your home directory, owner-readable only, so later commands need no arguments. To make "
    "<font name='Courier' size='8.5'>pops</font> read as a command:", S["body"]))
A(code(
    "# macOS / Linux\n"
    "alias pops='node /path/to/pops.mjs'\n\n"
    "# Windows PowerShell\n"
    "function pops { node C:\\path\\to\\pops.mjs @args }"))
A(Paragraph(
    f"Re-download the file when the app is updated. <font name='Courier' size='8.5'>{APP}/"
    "pops.mjs</font> always serves the current build.", S["body"]))

# ---- Route C ----------------------------------------------------------------
A(Paragraph("Route C — Work from a checkout", S["h1"]))
A(Paragraph(
    "Only for changing Prompt Ops itself. Needs Bun, because the CLI's entry point is "
    "TypeScript with path aliases that only Bun resolves.", S["body"]))
A(code(
    "git clone https://github.com/SereyMuniekVissotSINA/\\\n"
    "  fhsu-csi441-teamC-propmtops.git\n"
    "cd fhsu-csi441-teamC-propmtops\n"
    "bun run pops auth login --key pops_your_key_here \\\n"
    f"  --url {APP}"))
A(Paragraph(
    "<font name='Courier' size='8.5'>bun install</font> is not required for the CLI — its "
    "imports are Node built-ins and local modules only. It is required to run the web app. "
    "Running <font name='Courier' size='8.5'>bun link</font> inside the clone creates a global "
    "<font name='Courier' size='8.5'>pops</font> command, but it is a symlink into that folder: "
    "move or delete the clone and the command breaks.", S["body"]))

# ---- Troubleshooting --------------------------------------------------------
A(Paragraph("Troubleshooting", S["h1"]))
A(table([
    ["What you see", "Why", "What to do"],
    [("'pops' is not recognized",),
     "There is no installable <font name='Courier' size='8'>pops</font>. It exists only as the "
     "downloaded file, or inside a checkout.",
     "Use Route B, or <font name='Courier' size='8'>bun run pops</font> from a clone."],
    [("API key is not valid",),
     "The key was issued by a different instance, or its workspace was deleted — deleting a "
     "workspace revokes its keys.",
     "Create a new key on the instance you are connecting to."],
    [("You must be signed in",),
     "A key was sent to a route that requires a browser session, such as creating another key.",
     "These actions are intentionally unavailable to a key. Use the dashboard."],
    ["No prompts listed, but no error",
     "A key reaches exactly one workspace. That workspace has no prompts yet.",
     "Run <font name='Courier' size='8'>whoami</font> to see which workspace, then create a "
     "prompt there."],
    ["Your work is credited to someone else",
     "You are using a key another person created. Writes are attributed to a key's creator.",
     "Create your own key and sign in with that."],
    ["The editor's server fails to start, with no message",
     "Its <font name='Courier' size='8'>command</font> is not on the PATH the editor sees. GUI "
     "apps do not inherit a shell PATH, so Node installed via nvm is often missing.",
     "Give an absolute path, or install Node system-wide."],
], [1.55 * inch, 2.55 * inch, 2.55 * inch]))

A(Paragraph(
    "Everything in this guide was checked against the live deployment. Prompt versioning, "
    "history, comparison, agent runs, team management and analytics all work against it; "
    "generating code from a prompt is deliberately disabled outside development so a hosted "
    "instance cannot spend API credit.", S["note"]))

# ---- Build ------------------------------------------------------------------
doc = BaseDocTemplate(OUT, pagesize=letter,
                      leftMargin=0.9 * inch, rightMargin=0.9 * inch,
                      topMargin=0.95 * inch, bottomMargin=0.85 * inch,
                      title="Prompt Ops — Connecting a New User",
                      author="FHSU CSI 441 — Team C",
                      subject="How to connect to a deployed Prompt Ops instance")
frame = Frame(doc.leftMargin, doc.bottomMargin, doc.width, doc.height, id="body")
doc.addPageTemplates([PageTemplate(id="all", frames=[frame], onPage=header)])
doc.build(story)
print("wrote", OUT)
