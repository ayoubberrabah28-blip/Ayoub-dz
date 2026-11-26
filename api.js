export function getBackendUrl() {
  return (localStorage.getItem('pro_backend_url') || import.meta.env.VITE_BACKEND_URL || '').replace(/\/$/, '');
}

export function getGeminiKey() {
  return localStorage.getItem('pro_gemini_key') || '';
}

// Local Arabic/French Tafqeet fallback when backend isn't connected yet
export function localTafqeet(amount, currency = 'DZD', lang = 'ar') {
  const num = Math.floor(Number(amount) || 0);
  if (!num) return '';
  if (lang === 'fr') {
    const unit = currency === 'DZD' ? 'Dinars Algériens' : currency === 'USD' ? 'Dollars Américains' : 'Euros';
    return `${num.toLocaleString('fr-FR')} ${unit}`;
  }
  const ones = ['', 'واحد', 'اثنان', 'ثلاثة', 'أربعة', 'خمسة', 'ستة', 'سبعة', 'ثمانية', 'تسعة'];
  const teens = ['عشرة', 'أحد عشر', 'اثنا عشر', 'ثلاثة عشر', 'أربعة عشر', 'خمسة عشر', 'ستة عشر', 'سبعة عشر', 'ثمانية عشر', 'تسعة عشر'];
  const tens = ['', '', 'عشرون', 'ثلاثون', 'أربعون', 'خمسون', 'ستون', 'سبعون', 'ثمانون', 'تسعون'];
  const hundreds = ['', 'مائة', 'مائتان', 'ثلاثمائة', 'أربعمائة', 'خمسمائة', 'ستمائة', 'سبعمائة', 'ثمانمائة', 'تسعمائة'];
  const under1000 = (n) => {
    const parts = [];
    const h = Math.floor(n / 100), r = n % 100;
    if (h) parts.push(hundreds[h]);
    if (r >= 10 && r < 20) parts.push(teens[r - 10]);
    else {
      const o = r % 10, t = Math.floor(r / 10);
      if (o && t) parts.push(`${ones[o]} و${tens[t]}`);
      else if (o) parts.push(ones[o]);
      else if (t) parts.push(tens[t]);
    }
    return parts.join(' و');
  };
  const parts = [];
  const m = Math.floor(num / 1000000), k = Math.floor((num % 1000000) / 1000), rest = num % 1000;
  if (m) parts.push(m === 1 ? 'مليون' : m === 2 ? 'مليونان' : `${under1000(m)} ${m <= 10 ? 'ملايين' : 'مليون'}`);
  if (k) parts.push(k === 1 ? 'ألف' : k === 2 ? 'ألفان' : `${under1000(k)} ${k <= 10 ? 'آلاف' : 'ألف'}`);
  if (rest) parts.push(under1000(rest));
  const unit = currency === 'DZD' ? 'دينار جزائري' : currency === 'USD' ? 'دولار أمريكي' : 'يورو';
  return `${parts.join(' و')} ${unit}`;
}

export async function runMultiDocAudit({ files, company, procedureCode }) {
  const backendUrl = getBackendUrl();
  const geminiKey = getGeminiKey();

  // Route 1: Full FastAPI Enterprise Backend
  if (backendUrl) {
    const resp = await fetch(`${backendUrl}/api/v1/ocr/audit`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        files,
        company,
        procedure_code: procedureCode,
        gemini_api_key_override: geminiKey || null
      })
    });
    const data = await resp.json();
    if (!resp.ok) throw new Error(data.detail || 'فشل الاتصال بالخادم الخلفي');
    return data;
  }

  // Route 2: Direct Gemini 2.5 Flash Fallback (if backend not yet deployed)
  if (!geminiKey) {
    throw new Error('يرجى ضبط رابط خادم FastAPI أو مفتاح Gemini API من الإعدادات.');
  }

  const prompt = `أنت مدقق إداري وبنكي وجمركي جزائري خبير. حلل الوثائق المرفقة (${files.length} ملفات) للإجراء (${procedureCode}) وقارنها ببيانات الشركة (${company?.legal_name || ''}, NIF: ${company?.nif || ''}, RC: ${company?.rc_number || ''}).
أعد JSON صالح فقط بهذا الهيكل:
{
  "extracted_fields": {"doc_ref":"","doc_date":"YYYY-MM-DD","counterparty":"","amount":0,"currency":"DZD","hs_code":"","payment_terms":"","subject":"","subject_fr":""},
  "detected_documents": [{"filename":"","detected_type":"","key_summary":""}],
  "low_confidence_fields": [],
  "audit_findings": [{"severity":"ok","title":"","detail":""}]
}`;

  const parts = [{ text: prompt }];
  files.forEach(f => {
    parts.push({ text: `--- ملف: ${f.filename} ---` });
    parts.push({ inline_data: { mime_type: f.mime_type || 'image/jpeg', data: f.data_base64 } });
  });

  const resp = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(geminiKey)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [{ parts }],
        generationConfig: { responseMimeType: 'application/json', temperature: 0.1 }
      })
    }
  );
  const data = await resp.json();
  if (!resp.ok) throw new Error(data.error?.message || 'خطأ من Gemini API');
  return JSON.parse(data.candidates[0].content.parts[0].text);
}

export async function downloadNativeDocx(payload, fallbackHtml) {
  const backendUrl = getBackendUrl();
  if (backendUrl) {
    const resp = await fetch(`${backendUrl}/api/v1/documents/generate-docx`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    if (!resp.ok) {
      const err = await resp.json().catch(() => ({}));
      throw new Error(err.detail || 'تعذر توليد ملف Word من الخادم');
    }
    const blob = await resp.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `DZ_AdminFlow_${payload.template_code}_${payload.doc_ref || 'DOC'}.docx`;
    a.click();
    URL.revokeObjectURL(url);
    return 'native_docx';
  }

  // Graceful fallback if user hasn't connected Render backend yet
  const isAr = payload.language === 'ar';
  const html = `<html xmlns:o='urn:schemas-microsoft-com:office:office' xmlns:w='urn:schemas-microsoft-com:office:word' dir='${isAr ? 'rtl' : 'ltr'}'><head><meta charset='utf-8'></head><body>${fallbackHtml}</body></html>`;
  const blob = new Blob(['\ufeff', html], { type: 'application/msword' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `DZ_AdminFlow_${payload.template_code}_${payload.doc_ref || 'DOC'}.doc`;
  a.click();
  URL.revokeObjectURL(url);
  return 'fallback_doc';
}
