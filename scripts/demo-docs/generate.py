"""Generates the fictional Atelier Morel demo documents.

Usage (from the repository root): python scripts/demo-docs/generate.py
Needs: pip install --user reportlab openpyxl
Outputs: public/demo-docs/ (company-wide documents), private-docs/ (department-only documents, served by
/api/kulsan/documents/<file>) and scripts/demo-docs/manifest.json (read by scripts/seed-kulsan-documents.ts).
"""
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))

import pdfs_hr, pdfs_private, pdfs_sales, xlsx_docs  # noqa: E402
from engine import build_pdf, build_xlsx  # noqa: E402

def main():
    manifest, bad = [], []
    for doc in [*pdfs_sales.DOCS, *pdfs_hr.DOCS, *pdfs_private.DOCS]:
        manifest.append(build_pdf(doc))
    for doc in xlsx_docs.DOCS:
        manifest.append(build_xlsx(doc))
    out = Path(__file__).with_name("manifest.json")
    out.write_text(json.dumps(manifest, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    for m in manifest:
        unit = "pages" if m["type"] == "pdf" else "sheets"
        if m["type"] == "pdf" and not 2 <= m["pages"] <= 6:
            bad.append(m["file"])
        print(f"{m['location']:7} {m['file']:42} {m['pages']} {unit}, {len(m.get('sections') or m.get('sheets'))} cards")
    if bad:
        raise SystemExit(f"Page count outside 2 to 6: {bad}")


if __name__ == "__main__":
    main()
