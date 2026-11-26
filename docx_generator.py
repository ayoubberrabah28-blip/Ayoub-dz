import base64
import io
from datetime import date
from docx import Document
from docx.shared import Cm, Pt, RGBColor
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.oxml import OxmlElement, parse_xml
from docx.oxml.ns import qn, nsdecls
from app.models.schemas import GenerateDocxRequest
from app.data.algeria_procedures import PROCEDURES_CATALOG
from app.services.tafqeet import amount_to_arabic, amount_to_french

def _set_paragraph_rtl(paragraph, is_rtl: bool):
    if not is_rtl:
        return
    pPr = paragraph._p.get_or_add_pPr()
    bidi = OxmlElement("w:bidi")
    bidi.set(qn("w:val"), "1")
    pPr.append(bidi)
    for run in paragraph.runs:
        rPr = run._r.get_or_add_rPr()
        rtl = OxmlElement("w:rtl")
        rtl.set(qn("w:val"), "1")
        rPr.append(rtl)

def _set_table_rtl(table, is_rtl: bool):
    if not is_rtl:
        return
    tblPr = table._tbl.tblPr
    bidi = OxmlElement("w:bidiVisual")
    tblPr.append(bidi)

def _shade_cell(cell, fill_hex: str):
    shading = parse_xml(f'<w:shd {nsdecls("w")} w:fill="{fill_hex}"/>')
    cell._tc.get_or_add_tcPr().append(shading)

def _set_cell_borders(cell, color="CBD5E1", sz="4"):
    tcPr = cell._tc.get_or_add_tcPr()
    tcBorders = parse_xml(
        f'<w:tcBorders {nsdecls("w")}>'
        f'<w:top w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:bottom w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:left w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'<w:right w:val="single" w:sz="{sz}" w:space="0" w:color="{color}"/>'
        f'</w:tcBorders>'
    )
    tcPr.append(tcBorders)

def _decode_image(b64_str: str | None) -> io.BytesIO | None:
    if not b64_str:
        return None
    try:
        raw = b64_str.split(",")[-1]
        return io.BytesIO(base64.b64decode(raw))
    except Exception:
        return None

def build_official_docx(req: GenerateDocxRequest) -> bytes:
    is_ar = req.language.lower() == "ar"
    font_name = "Arial" if is_ar else "Calibri"
    c = req.company

    doc = Document()
    section = doc.sections[0]
    section.page_width = Cm(21.0)
    section.page_height = Cm(29.7)
    section.top_margin = Cm(1.8)
    section.bottom_margin = Cm(1.8)
    section.left_margin = Cm(2.0)
    section.right_margin = Cm(2.0)

    # Normal style
    normal_style = doc.styles["Normal"]
    normal_style.font.name = font_name
    normal_style.font.size = Pt(11.5)
    normal_style.font.color.rgb = RGBColor(15, 23, 42)

    # ===== LETTERHEAD TABLE =====
    header_tbl = doc.add_table(rows=1, cols=2)
    header_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    _set_table_rtl(header_tbl, is_ar)
    header_tbl.autofit = False
    header_tbl.columns[0].width = Cm(12.5)
    header_tbl.columns[1].width = Cm(4.5)

    cell_info = header_tbl.cell(0, 0)
    cell_logo = header_tbl.cell(0, 1)
    _shade_cell(cell_info, "F8FAFC")
    _shade_cell(cell_logo, "F8FAFC")
    _set_cell_borders(cell_info, color="059669", sz="6")
    _set_cell_borders(cell_logo, color="059669", sz="6")

    p_title = cell_info.paragraphs[0]
    p_title.alignment = WD_ALIGN_PARAGRAPH.RIGHT if is_ar else WD_ALIGN_PARAGRAPH.LEFT
    comp_display = c.legal_name if is_ar else (c.legal_name_fr or c.legal_name)
    r_name = p_title.add_run(f"{comp_display} ({c.legal_form})")
    r_name.bold = True
    r_name.font.size = Pt(15)
    r_name.font.color.rgb = RGBColor(6, 78, 59)
    _set_paragraph_rtl(p_title, is_ar)

    p_addr = cell_info.add_paragraph()
    p_addr.alignment = WD_ALIGN_PARAGRAPH.RIGHT if is_ar else WD_ALIGN_PARAGRAPH.LEFT
    r_addr = p_addr.add_run(f"{c.address} — {c.wilaya}")
    r_addr.font.size = Pt(9.5)
    r_addr.font.color.rgb = RGBColor(51, 65, 85)
    _set_paragraph_rtl(p_addr, is_ar)

    p_ids = cell_info.add_paragraph()
    p_ids.alignment = WD_ALIGN_PARAGRAPH.RIGHT if is_ar else WD_ALIGN_PARAGRAPH.LEFT
    r_ids = p_ids.add_run(f"RC: {c.rc_number} | NIF: {c.nif} | NIS: {c.nis} | AI: {c.ai}")
    r_ids.font.size = Pt(8.5)
    r_ids.font.color.rgb = RGBColor(71, 85, 105)
    _set_paragraph_rtl(p_ids, is_ar)

    # Logo or Date Badge on second cell
    logo_io = _decode_image(c.logo_base64)
    p_logo = cell_logo.paragraphs[0]
    p_logo.alignment = WD_ALIGN_PARAGRAPH.CENTER
    if logo_io:
        p_logo.add_run().add_picture(logo_io, width=Cm(3.2))
    else:
        r_badge = p_logo.add_run("DZ ADMINFLOW\nOFFICIAL DOC")
        r_badge.bold = True
        r_badge.font.size = Pt(9)
        r_badge.font.color.rgb = RGBColor(5, 150, 105)

    doc.add_paragraph()

    # ===== DATE & REFERENCE LINE =====
    today_str = req.doc_date or date.today().isoformat()
    p_meta = doc.add_paragraph()
    p_meta.alignment = WD_ALIGN_PARAGRAPH.LEFT if is_ar else WD_ALIGN_PARAGRAPH.RIGHT
    meta_txt = f"{c.wilaya} في: {today_str}   |   المرجع: {req.doc_ref}" if is_ar else f"{c.wilaya}, le {today_str}   |   Réf : {req.doc_ref}"
    r_meta = p_meta.add_run(meta_txt)
    r_meta.bold = True
    r_meta.font.size = Pt(10.5)
    _set_paragraph_rtl(p_meta, is_ar)

    # ===== RECIPIENT =====
    p_rec = doc.add_paragraph()
    p_rec.alignment = WD_ALIGN_PARAGRAPH.RIGHT if is_ar else WD_ALIGN_PARAGRAPH.LEFT
    r_rec = p_rec.add_run(f"{'إلى: ' if is_ar else 'À : '}{req.recipient}")
    r_rec.bold = True
    r_rec.font.size = Pt(12)
    _set_paragraph_rtl(p_rec, is_ar)

    # ===== SUBJECT BANNER =====
    subj_tbl = doc.add_table(rows=1, cols=1)
    subj_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    _set_table_rtl(subj_tbl, is_ar)
    scell = subj_tbl.cell(0, 0)
    _shade_cell(scell, "ECFDF5")
    _set_cell_borders(scell, color="059669", sz="8")
    p_subj = scell.paragraphs[0]
    p_subj.alignment = WD_ALIGN_PARAGRAPH.RIGHT if is_ar else WD_ALIGN_PARAGRAPH.LEFT
    r_subj = p_subj.add_run(f"{'الموضوع: ' if is_ar else 'Objet : '}{req.template_title}")
    r_subj.bold = True
    r_subj.font.size = Pt(12.5)
    r_subj.font.color.rgb = RGBColor(6, 78, 59)
    _set_paragraph_rtl(p_subj, is_ar)

    doc.add_paragraph()

    # ===== BODY TEXT =====
    amount_fmt = f"{req.amount:,.2f} {req.currency}" if req.amount else f"0.00 {req.currency}"
    amount_words = req.amount_words or (
        amount_to_arabic(req.amount, req.currency) if is_ar else amount_to_french(req.amount, req.currency)
    )

    tpl = next((t for t in PROCEDURES_CATALOG if t["code"] == req.template_code), None)
    raw_body = req.custom_body or (
        tpl["body_ar" if is_ar else "body_fr"] if tpl else "{subject}"
    )

    fmt_vars = {
        "legal_name": comp_display,
        "legal_form": c.legal_form,
        "rc_number": c.rc_number,
        "nif": c.nif,
        "nis": c.nis,
        "ai": c.ai,
        "manager_name": c.manager_name,
        "bank_rib": c.bank_rib,
        "bank_name": c.bank_name,
        "doc_ref": req.doc_ref,
        "doc_date": today_str,
        "counterparty": req.counterparty,
        "amount_fmt": amount_fmt,
        "amount_words": amount_words,
        "hs_code": req.hs_code or "---",
        "payment_terms": req.payment_terms or "---",
        "subject": req.subject or req.template_title,
    }
    # Safe variable replacement supporting both {var} and {{var}}
    body_text = raw_body
    for k, v in fmt_vars.items():
        body_text = body_text.replace("{{" + k + "}}", str(v)).replace("{" + k + "}", str(v))

    for para_line in body_text.split("\n"):
        if not para_line.strip():
            continue
        p_body = doc.add_paragraph()
        p_body.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        p_body.paragraph_format.line_spacing = 1.45
        r_body = p_body.add_run(para_line.strip())
        r_body.font.size = Pt(11.5)
        _set_paragraph_rtl(p_body, is_ar)

    if req.extra_clauses and req.extra_clauses.strip():
        p_extra = doc.add_paragraph()
        p_extra.alignment = WD_ALIGN_PARAGRAPH.JUSTIFY
        r_extra = p_extra.add_run(req.extra_clauses.strip())
        r_extra.font.size = Pt(11)
        _set_paragraph_rtl(p_extra, is_ar)

    # ===== SUMMARY DATA BOX =====
    doc.add_paragraph()
    summary_rows = [
        ("رقم المرجع / Référence" if is_ar else "Référence", req.doc_ref),
        ("الطرف المعني / Contrepartie" if is_ar else "Contrepartie", req.counterparty),
        ("المبلغ الإجمالي / Montant" if is_ar else "Montant Total", f"{amount_fmt} ({amount_words})"),
    ]
    if req.hs_code:
        summary_rows.append(("الرمز الجمركي Code SH" if is_ar else "Code SH", req.hs_code))
    if req.payment_terms:
        summary_rows.append(("شروط الدفع" if is_ar else "Conditions de paiement", req.payment_terms))

    stbl = doc.add_table(rows=len(summary_rows), cols=2)
    stbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    _set_table_rtl(stbl, is_ar)
    for idx, (label, val) in enumerate(summary_rows):
        c0, c1 = stbl.cell(idx, 0), stbl.cell(idx, 1)
        _shade_cell(c0, "F1F5F9")
        _set_cell_borders(c0)
        _set_cell_borders(c1)
        p0 = c0.paragraphs[0]
        p0.alignment = WD_ALIGN_PARAGRAPH.RIGHT if is_ar else WD_ALIGN_PARAGRAPH.LEFT
        r0 = p0.add_run(label)
        r0.bold = True
        r0.font.size = Pt(10)
        _set_paragraph_rtl(p0, is_ar)

        p1 = c1.paragraphs[0]
        p1.alignment = WD_ALIGN_PARAGRAPH.RIGHT if is_ar else WD_ALIGN_PARAGRAPH.LEFT
        r1 = p1.add_run(str(val))
        r1.font.size = Pt(10)
        _set_paragraph_rtl(p1, is_ar)

    # ===== CLOSING & SIGNATURE =====
    doc.add_paragraph()
    p_close = doc.add_paragraph()
    p_close.alignment = WD_ALIGN_PARAGRAPH.RIGHT if is_ar else WD_ALIGN_PARAGRAPH.LEFT
    closing_line = (
        "وتقبلوا منا، سيدي المدير، فائق عبارات التقدير والاحترام."
        if is_ar else
        "Veuillez agréer, Monsieur le Directeur, l'expression de nos salutations distinguées."
    )
    r_close = p_close.add_run(closing_line)
    r_close.font.size = Pt(11.5)
    _set_paragraph_rtl(p_close, is_ar)

    doc.add_paragraph()
    sig_tbl = doc.add_table(rows=1, cols=2)
    sig_tbl.alignment = WD_TABLE_ALIGNMENT.CENTER
    _set_table_rtl(sig_tbl, is_ar)

    left_cell = sig_tbl.cell(0, 0)
    right_cell = sig_tbl.cell(0, 1)

    p_bank = left_cell.paragraphs[0]
    p_bank.alignment = WD_ALIGN_PARAGRAPH.RIGHT if is_ar else WD_ALIGN_PARAGRAPH.LEFT
    r_bank = p_bank.add_run(f"{'البنك: ' if is_ar else 'Banque : '}{c.bank_name}\nRIB : {c.bank_rib}")
    r_bank.font.size = Pt(9)
    r_bank.font.color.rgb = RGBColor(100, 116, 139)
    _set_paragraph_rtl(p_bank, is_ar)

    p_sig = right_cell.paragraphs[0]
    p_sig.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r_sig = p_sig.add_run(f"{'المسير القانوني والختم' if is_ar else 'Le Gérant & Cachet'}\n{c.manager_name}")
    r_sig.bold = True
    r_sig.font.size = Pt(11)
    _set_paragraph_rtl(p_sig, is_ar)

    if req.include_stamp:
        stamp_io = _decode_image(c.stamp_base64)
        if stamp_io:
            p_st = right_cell.add_paragraph()
            p_st.alignment = WD_ALIGN_PARAGRAPH.CENTER
            p_st.add_run().add_picture(stamp_io, width=Cm(3.6))

    buf = io.BytesIO()
    doc.save(buf)
    return buf.getvalue()
