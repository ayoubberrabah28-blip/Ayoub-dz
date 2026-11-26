import json
import httpx
from typing import Any, Dict
from app.config import settings
from app.models.schemas import MultiOcrAuditRequest

async def run_multi_document_audit(req: MultiOcrAuditRequest) -> Dict[str, Any]:
    api_key = req.gemini_api_key_override or settings.GEMINI_API_KEY
    if not api_key:
        raise ValueError("مفتاح Gemini API غير مضبوط في الخادم ولا في إعدادات التطبيق.")

    company_ctx = ""
    if req.company:
        c = req.company
        company_ctx = (
            f"بيانات الشركة المسجلة في الخزنة للمقارنة والتدقيق:\n"
            f"- الاسم: {c.legal_name} ({c.legal_form})\n"
            f"- السجل التجاري RC: {c.rc_number}\n"
            f"- رموز النشاط: {', '.join(c.activity_codes)}\n"
            f"- NIF: {c.nif} | NIS: {c.nis} | AI: {c.ai}\n"
            f"- البنك/RIB: {c.bank_name} - {c.bank_rib}\n"
        )

    prompt = f"""أنت مدقق إداري وبنكي وجمركي خبير في البيئة القانونية والاقتصادية الجزائرية.
المستخدم رفع لك {len(req.files)} وثيقة/وثائق لإتمام الإجراء التالي: ({req.procedure_code}).
{company_ctx}

المطلوب منك بدقة عالية:
1. قراءة كل الوثائق المرفقة (عربية، فرنسية، إنجليزية، جداول، وأختام) ودمج البيانات المستخرجة في حقول موحدة.
2. إجراء تدقيق تطابق (Cross-Audit) بين الوثائق المرفوعة وبين بيانات خزنة الشركة (مثل: اختلاف الـ NIF أو السجل التجاري، تناقض المبلغ بين الفاتورة والبوليصة، غياب رمز Code SH في الاستيراد/التصدير، انتهاء صلاحية مستخرج الضرائب أو CNAS، أو تعارض شروط الدفع).

أعد النتيجة حصراً بصيغة JSON صالحة مطابقة تماماً لهذا الهيكل بدون أي نص خارجه:
{{
  "extracted_fields": {{
    "doc_ref": "رقم الفاتورة أو العقد أو المرجع الرئيسي",
    "doc_date": "YYYY-MM-DD",
    "counterparty": "اسم المورد أو العميل أو الإدارة",
    "amount": 0.0,
    "currency": "DZD أو USD أو EUR",
    "hs_code": "الرمز الجمركي Code SH إن وجد وإلا فراغ",
    "payment_terms": "طريقة الدفع إن وجدت مثل D/P at sight أو L/C أو Virement",
    "subject": "وصف مهني دقيق ومختصر لموضوع العملية أو البضاعة باللغة العربية",
    "subject_fr": "Description professionnelle précise en français"
  }},
  "detected_documents": [
    {{
      "filename": "اسم الملف",
      "detected_type": "نوع الوثيقة المكتشفة (مثلاً: فاتورة أولية، سجل تجاري، بوليصة شحن)",
      "key_summary": "أهم رقم أو تاريخ مستخرج منها"
    }}
  ],
  "low_confidence_fields": ["أسماء الحقول غير الواضحة فقط إن وجدت"],
  "audit_findings": [
    {{
      "severity": "error أو warning أو ok",
      "title": "عنوان نقطة التدقيق بالعربية",
      "detail": "توضيح عملي دقيق للمشكلة أو التطابق وما يجب فعله قبل التوجه للإدارة/البنك"
    }}
  ]
}}"""

    parts = [{"text": prompt}]
    for f in req.files:
        parts.append({"text": f"--- بداية الملف: {f.filename} ---"})
        parts.append({
            "inline_data": {
                "mime_type": f.mime_type or "image/jpeg",
                "data": f.data_base64
            }
        })

    url = f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={api_key}"
    payload = {
        "contents": [{"parts": parts}],
        "generationConfig": {
            "responseMimeType": "application/json",
            "temperature": 0.1
        }
    }

    async with httpx.AsyncClient(timeout=90.0) as client:
        resp = await client.post(url, json=payload)
        data = resp.json()
        if resp.status_code != 200:
            err_msg = data.get("error", {}).get("message", "Gemini API Error")
            raise RuntimeError(err_msg)

        raw_text = data["candidates"][0]["content"]["parts"][0]["text"]
        return json.loads(raw_text)
