from fastapi import FastAPI, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import Response
from app.config import settings
from app.data.algeria_procedures import PROCEDURES_CATALOG
from app.models.schemas import GenerateDocxRequest, MultiOcrAuditRequest
from app.services.docx_generator import build_official_docx
from app.services.ocr_auditor import run_multi_document_audit
from app.services.tafqeet import amount_to_arabic, amount_to_french

app = FastAPI(
    title="DZ AdminFlow Pro API",
    version="2.0.0",
    description="Enterprise Backend for Algerian Administrative & Economic Automation"
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.CORS_ORIGINS if settings.CORS_ORIGINS != ["*"] else ["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

@app.get("/health")
async def health():
    return {"status": "ok", "service": "DZ AdminFlow Pro Backend", "version": "2.0.0", "procedures_count": len(PROCEDURES_CATALOG)}

@app.get("/api/v1/procedures")
async def list_procedures():
    return {"procedures": PROCEDURES_CATALOG}

@app.get("/api/v1/tafqeet")
async def convert_tafqeet(amount: float, currency: str = "DZD", lang: str = "ar"):
    text = amount_to_arabic(amount, currency) if lang == "ar" else amount_to_french(amount, currency)
    return {"amount": amount, "currency": currency, "lang": lang, "words": text}

@app.post("/api/v1/ocr/audit")
async def multi_ocr_audit(req: MultiOcrAuditRequest):
    if not req.files:
        raise HTTPException(status_code=400, detail="يجب رفع وثيقة واحدة على الأقل.")
    try:
        result = await run_multi_document_audit(req)
        return result
    except Exception as exc:
        raise HTTPException(status_code=500, detail=str(exc))

@app.post("/api/v1/documents/generate-docx")
async def generate_docx_endpoint(req: GenerateDocxRequest):
    try:
        docx_bytes = build_official_docx(req)
        safe_ref = "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in (req.doc_ref or "DOC"))
        filename = f"DZ_AdminFlow_{req.template_code}_{safe_ref}.docx"
        return Response(
            content=docx_bytes,
            media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
            headers={"Content-Disposition": f'attachment; filename="{filename}"'}
        )
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"تعذر توليد ملف Word: {exc}")
