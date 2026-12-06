"""PDF and XLSX building blocks for the Atelier Morel demo documents (all content is fictional)."""
import re
from pathlib import Path

from openpyxl import Workbook
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from reportlab.lib import colors
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfgen import canvas as rl_canvas
from reportlab.platypus import BaseDocTemplate, Frame, KeepTogether, PageTemplate, Paragraph, Spacer, Table, TableStyle

ROOT = Path(__file__).resolve().parents[2]
PUBLIC_DIR = ROOT / "public" / "demo-docs"
PRIVATE_DIR = ROOT / "private-docs"
BROWN = colors.HexColor("#5b3a29")
SAND = colors.HexColor("#f6efe8")

# ---- block constructors -------------------------------------------------------------------
def P(text): return ("p", text)
def UL(items): return ("ul", items)
def OL(items): return ("ol", items)
def H2(text): return ("h2", text)
def NOTE(text): return ("note", text)
def T(header, rows, widths=None): return ("table", header, rows, widths)
def SIGN(place_date, people): return ("sign", place_date, people)


def esc(text: str) -> str:
    text = text.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    return re.sub(r"&lt;(/?)(b|i)&gt;", r"<\1\2>", text).replace("&lt;br/&gt;", "<br/>")


def plain(text: str) -> str:
    return re.sub(r"</?(b|i)>|<br/>", " ", text).replace("  ", " ").strip()


def block_text(b) -> str:
    kind = b[0]
    if kind in ("p", "note"): return plain(b[1])
    if kind == "h2": return plain(b[1]) + " :"
    if kind == "ul": return "\n".join("- " + plain(i) for i in b[1])
    if kind == "ol": return "\n".join(f"{n}. {plain(i)}" for n, i in enumerate(b[1], 1))
    if kind == "table": return "\n".join(" | ".join(plain(str(c)) for c in row) for row in [b[1], *b[2]])
    if kind == "sign": return "Signataires : " + " ; ".join(f"{plain(r)} ({plain(n)})" for r, n in b[2])
    raise ValueError(kind)


# ---- PDF ----------------------------------------------------------------------------------
STY = {
    "body": ParagraphStyle("body", fontName="Helvetica", fontSize=10.5, leading=15, spaceAfter=7),
    "title": ParagraphStyle("title", fontName="Helvetica-Bold", fontSize=20, leading=24, textColor=BROWN, spaceAfter=4),
    "sub": ParagraphStyle("sub", fontName="Helvetica", fontSize=10, leading=13, textColor=colors.HexColor("#666666"), spaceAfter=8),
    "h1": ParagraphStyle("H1", fontName="Helvetica-Bold", fontSize=14, leading=17, textColor=BROWN, spaceBefore=16, spaceAfter=5, keepWithNext=1),
    "h2": ParagraphStyle("h2", fontName="Helvetica-Bold", fontSize=10.5, leading=13, spaceBefore=6, spaceAfter=3, keepWithNext=1),
    "cell": ParagraphStyle("cell", fontName="Helvetica", fontSize=9.5, leading=12.5),
    "cellh": ParagraphStyle("cellh", fontName="Helvetica-Bold", fontSize=9.5, leading=12.5, textColor=colors.white),
    "note": ParagraphStyle("note", fontName="Helvetica-Oblique", fontSize=9, leading=12.5, backColor=SAND, borderPadding=6, spaceBefore=4, spaceAfter=9, leftIndent=6, rightIndent=6),
    "li": ParagraphStyle("li", fontName="Helvetica", fontSize=10.5, leading=15, leftIndent=14, firstLineIndent=-10, spaceAfter=2),
}


class Heading(Paragraph):
    idx = 0


class NumberedCanvas(rl_canvas.Canvas):
    meta = ("", "")

    def __init__(self, *a, **k):
        super().__init__(*a, **k)
        self._saved = []

    def showPage(self):
        self._saved.append(dict(self.__dict__))
        self._startPage()

    def save(self):
        total = len(self._saved)
        for state in self._saved:
            self.__dict__.update(state)
            self.setFont("Helvetica", 7.5)
            self.setFillColor(colors.HexColor("#777777"))
            self.drawString(2 * cm, 28.1 * cm, "ATELIER MOREL  |  12 rue des Charpentiers, 59000 Lille")
            self.drawRightString(19 * cm, 28.1 * cm, self.meta[0])
            self.setStrokeColor(colors.HexColor("#cccccc"))
            self.line(2 * cm, 27.9 * cm, 19 * cm, 27.9 * cm)
            self.line(2 * cm, 1.7 * cm, 19 * cm, 1.7 * cm)
            self.drawString(2 * cm, 1.25 * cm, "Document fictif de demonstration : Atelier Morel est une entreprise imaginaire.")
            self.drawRightString(19 * cm, 1.25 * cm, f"Page {self._pageNumber} / {total}")
            super().showPage()
        super().save()


class _Doc(BaseDocTemplate):
    def __init__(self, path, **k):
        super().__init__(str(path), pagesize=A4, leftMargin=2 * cm, rightMargin=2 * cm, topMargin=2.2 * cm, bottomMargin=2.2 * cm, **k)
        self.add_page_templates([PageTemplate(id="p", frames=[Frame(2 * cm, 2.2 * cm, 17 * cm, 25.4 * cm, id="f", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)])])
        self.pages = {}

    def add_page_templates(self, t):
        self.addPageTemplates(t)

    def afterFlowable(self, f):
        if isinstance(f, Heading):
            self.pages[f.idx] = self.page


def _table(header, rows, widths):
    cols = len(header)
    fr = widths or [1] * cols
    total = sum(fr)
    data = [[Paragraph(esc(str(c)), STY["cellh"]) for c in header]] + [[Paragraph(esc(str(c)), STY["cell"]) for c in r] for r in rows]
    t = Table(data, colWidths=[17 * cm * w / total for w in fr], repeatRows=1)
    style = [("BACKGROUND", (0, 0), (-1, 0), BROWN), ("GRID", (0, 0), (-1, -1), 0.4, colors.HexColor("#c9b9ab")), ("VALIGN", (0, 0), (-1, -1), "TOP"),
             ("TOPPADDING", (0, 0), (-1, -1), 3), ("BOTTOMPADDING", (0, 0), (-1, -1), 3)]
    style += [("BACKGROUND", (0, i), (-1, i), SAND) for i in range(2, len(data), 2)]
    t.setStyle(TableStyle(style))
    return [t, Spacer(1, 7)]


def _flow(block):
    kind = block[0]
    if kind == "p": return [Paragraph(esc(block[1]), STY["body"])]
    if kind == "note": return [Paragraph(esc(block[1]), STY["note"])]
    if kind == "h2": return [Paragraph(esc(block[1]), STY["h2"])]
    if kind == "ul": return [Paragraph("&bull;&nbsp; " + esc(i), STY["li"]) for i in block[1]] + [Spacer(1, 4)]
    if kind == "ol": return [Paragraph(f"{n}.&nbsp; " + esc(i), STY["li"]) for n, i in enumerate(block[1], 1)] + [Spacer(1, 4)]
    if kind == "table": return _table(block[1], block[2], block[3])
    if kind == "sign":
        cells = [[Paragraph(f"<b>{esc(r)}</b><br/>{esc(n)}<br/><br/><br/>Signature :", STY["cell"]) for r, n in block[2]]]
        t = Table(cells, colWidths=[17 * cm / len(cells)] * len(cells), rowHeights=[2.6 * cm])
        t.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.5, colors.grey), ("INNERGRID", (0, 0), (-1, -1), 0.5, colors.grey), ("VALIGN", (0, 0), (-1, -1), "TOP")]))
        return [KeepTogether([Paragraph(esc(block[1]), STY["body"]), t, Spacer(1, 6)])]
    raise ValueError(kind)


def build_pdf(doc: dict) -> dict:
    """doc: file, title, subtitle, ref, version, date, owner, audience, location, sections[(heading, blocks, opts)]. Returns manifest entry."""
    out_dir = PUBLIC_DIR if doc["location"] == "public" else PRIVATE_DIR
    out_dir.mkdir(parents=True, exist_ok=True)
    path = out_dir / doc["file"]
    NumberedCanvas.meta = (f"{doc['ref']}  |  v{doc['version']}", "")
    d = _Doc(path, title=doc["title"], author="Atelier Morel (fictif)")
    story = [Paragraph(esc(doc["title"]), STY["title"]), Paragraph(esc(doc.get("subtitle", "")), STY["sub"])]
    meta = [["Référence", doc["ref"], "Version", doc["version"]], ["Date", doc["date"], "Propriétaire", doc["owner"]], ["Diffusion", doc["audience"], "Statut", "En vigueur"]]
    mt = Table([[Paragraph(f"<b>{esc(c)}</b>" if i % 2 == 0 else esc(c), STY["cell"]) for i, c in enumerate(r)] for r in meta], colWidths=[2.4 * cm, 6.1 * cm, 2.4 * cm, 6.1 * cm])
    mt.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.5, BROWN), ("INNERGRID", (0, 0), (-1, -1), 0.3, colors.HexColor("#c9b9ab")), ("BACKGROUND", (0, 0), (0, -1), SAND), ("BACKGROUND", (2, 0), (2, -1), SAND)]))
    story += [mt, Spacer(1, 6)]
    for i, sec in enumerate(doc["sections"], 1):
        heading, blocks = sec[0], sec[1]
        h = Heading(f"{i}. {esc(heading)}" if doc.get("numbered", True) else esc(heading), STY["h1"])
        h.idx = i
        story.append(h)
        for b in blocks:
            story += _flow(b)
    d.build(story, canvasmaker=NumberedCanvas)
    pages = d.page
    secs = []
    for i, sec in enumerate(doc["sections"], 1):
        opts = sec[2] if len(sec) > 2 else {}
        secs.append({"heading": sec[0], "page": d.pages[i], "text": "\n".join(block_text(b) for b in sec[1]),
                     "category": opts.get("category", doc["category"]), "kind": opts.get("kind", doc["kind"])})
    return entry(doc, pages, sections=secs)


def entry(doc, pages, **extra):
    return {"file": doc["file"], "title": doc["short"], "type": doc["file"].rsplit(".", 1)[1], "location": doc["location"], "visibility": doc["visibility"],
            "author": doc["author"], "department": doc.get("department"), "pages": pages, **extra}


# ---- XLSX ---------------------------------------------------------------------------------
class Fm:
    """A formula with the value it evaluates to (used for the readable card text)."""
    def __init__(self, formula, value): self.formula, self.value = formula, value


def fr_num(v, decimals=0):
    s = f"{v:,.{decimals}f}".replace(",", " ").replace(".", ",")
    return s


FORMATS = {
    "eur0": ('#,##0 "€"', lambda v: fr_num(v) + " €"),
    "eur2": ('#,##0.00 "€"', lambda v: fr_num(v, 2) + " €"),
    "pct1": ("0.0%", lambda v: fr_num(v * 100, 1) + " %"),
    "pct0": ("0%", lambda v: fr_num(v * 100) + " %"),
    "int": ("#,##0", lambda v: fr_num(v)),
    "num1": ("#,##0.0", lambda v: fr_num(v, 1)),
    "date": ("dd/mm/yyyy", lambda v: v.strftime("%d/%m/%Y")),
    "text": ("@", lambda v: str(v)),
}


def build_xlsx(doc: dict) -> dict:
    """doc sheets: name, title, summary (text lines), columns [(label, fmt, width)], rows, total (optional row of cells), note."""
    out_dir = PUBLIC_DIR if doc["location"] == "public" else PRIVATE_DIR
    out_dir.mkdir(parents=True, exist_ok=True)
    wb = Workbook()
    wb.remove(wb.active)
    thin = Side(style="thin", color="C9B9AB")
    sheets = []
    for sh in doc["sheets"]:
        ws = wb.create_sheet(sh["name"])
        ws["A1"] = sh["title"]
        ws["A1"].font = Font(bold=True, size=13, color="5B3A29")
        ws["A2"] = sh.get("note", "Données fictives de démonstration : Atelier Morel est une entreprise imaginaire.")
        ws["A2"].font = Font(italic=True, size=9, color="777777")
        cols = sh["columns"]
        for c, (label, _, width) in enumerate(cols, 1):
            cell = ws.cell(row=4, column=c, value=label)
            cell.font = Font(bold=True, color="FFFFFF")
            cell.fill = PatternFill("solid", fgColor="5B3A29")
            cell.alignment = Alignment(wrap_text=True, vertical="center")
            ws.column_dimensions[get_column_letter(c)].width = width
        all_rows = list(sh["rows"]) + ([sh["total"]] if sh.get("total") else [])
        text_rows = [[label for label, _, _ in cols]]
        for r, row in enumerate(all_rows, 5):
            trow = []
            for c, v in enumerate(row, 1):
                fmt = cols[c - 1][1]
                val = v.value if isinstance(v, Fm) else v
                cell = ws.cell(row=r, column=c, value=v.formula if isinstance(v, Fm) else v)
                cell.number_format = FORMATS[fmt][0]
                cell.border = Border(top=thin, bottom=thin, left=thin, right=thin)
                if sh.get("total") and r == 4 + len(all_rows):
                    cell.font = Font(bold=True)
                    cell.fill = PatternFill("solid", fgColor="F6EFE8")
                trow.append("" if val is None else FORMATS[fmt][1](val))
            text_rows.append(trow)
        ws.freeze_panes = "A5"
        ws.auto_filter.ref = f"A4:{get_column_letter(len(cols))}{4 + len(all_rows)}"
        text = "\n".join(sh.get("summary", [])) + ("\n\n" if sh.get("summary") else "") + "\n".join(" | ".join(r) for r in text_rows)
        sheets.append({"name": sh["name"], "text": text, "category": sh.get("category", doc["category"]), "kind": sh.get("kind", doc["kind"])})
    wb.save(out_dir / doc["file"])
    return entry(doc, len(sheets), sheets=sheets)
