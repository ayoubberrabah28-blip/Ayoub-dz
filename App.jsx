import React, { useEffect, useMemo, useState } from 'react';
import {
  Building2, FileText, ScanLine, FolderKanban, ShieldCheck, AlertTriangle,
  CheckCircle2, Plus, Upload, Camera, Download, Printer, Settings, Search,
  Globe, Trash2, Sparkles, Landmark, Clock, FileCheck2, RefreshCw, Layers
} from 'lucide-react';
import {
  PILLARS, PROCEDURES_CATALOG, ALGERIAN_ADMINISTRATIONS, DOSSIER_TEMPLATES
} from './data/catalog.js';
import {
  getBackendUrl, getGeminiKey, localTafqeet, runMultiDocAudit, downloadNativeDocx
} from './services/api.js';
import { getSupabaseClient } from './services/supabaseClient.js';

const offsetDate = (days) => {
  const d = new Date();
  d.setDate(d.getDate() + days);
  return d.toISOString().split('T')[0];
};

const daysLeft = (dateStr) => {
  if (!dateStr) return 0;
  const diff = new Date(dateStr) - new Date(new Date().toISOString().split('T')[0]);
  return Math.ceil(diff / (1000 * 60 * 60 * 24));
};

const INITIAL_COMPANIES = [
  {
    id: 'comp-1',
    legal_name: 'شركة يافا العالمية للتجارة والتصدير',
    legal_name_fr: 'SARL YAFA GLOBAL TRADING & EXPORT',
    legal_form: 'SARL',
    capital_dzd: 2000000,
    rc_number: '28/00-0123456B25',
    activity_codes: ['405105', '607001'],
    nif: '002528056605964',
    nis: '002528050012345',
    ai: '28010456789',
    manager_name: 'أيوب برباح',
    manager_role: 'المسير القانوني / Gérant',
    address: 'المنطقة الصناعية، المسيلة',
    wilaya: 'المسيلة',
    bank_name: 'بنك الفلاحة والتنمية الريفية (BADR)',
    bank_rib: '003 00456 0001234567 89',
    logo_base64: '',
    stamp_base64: ''
  }
];

const INITIAL_COMPLIANCE = [
  { id: 'cm1', companyId: 'comp-1', name: 'مستخرج الضرائب (Extrait de rôles)', pillar: 'القطب الجبائي وشبه الجبائي', expiry: offsetDate(48) },
  { id: 'cm2', companyId: 'comp-1', name: 'شهادة التحيين CNAS', pillar: 'القطب الجبائي وشبه الجبائي', expiry: offsetDate(8) },
  { id: 'cm3', companyId: 'comp-1', name: 'شهادة التحيين CASNOS', pillar: 'القطب الجبائي وشبه الجبائي', expiry: offsetDate(120) },
  { id: 'cm4', companyId: 'comp-1', name: 'التصريح الجبائي الشهري G50', pillar: 'القطب الجبائي وشبه الجبائي', expiry: offsetDate(-1) },
  { id: 'cm5', companyId: 'comp-1', name: 'إيداع الحسابات الاجتماعية CNRC', pillar: 'القطب القانوني والتأسيسي', expiry: offsetDate(95) }
];

const INITIAL_DOSSIERS = [
  {
    id: 'dos-1',
    companyId: 'comp-1',
    reference: 'IMP-2026-014',
    title: 'استيراد خط تجفيف الفواكه والتوضيب',
    type: 'import',
    counterparty: 'SHANGHAI INDUSTRIAL MACHINERY CO.',
    amount: 48500,
    currency: 'USD',
    hs_code: '8419.39.00',
    payment_terms: 'D/P at sight',
    status: 'in_progress',
    checklist: DOSSIER_TEMPLATES[0].defaultChecklist
  }
];

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [toast, setToast] = useState('');

  // Core Persisted Entities
  const [companies, setCompanies] = useState(() => JSON.parse(localStorage.getItem('pro_companies') || 'null') || INITIAL_COMPANIES);
  const [activeCompanyId, setActiveCompanyId] = useState(() => localStorage.getItem('pro_active_comp') || INITIAL_COMPANIES[0].id);
  const [complianceDocs, setComplianceDocs] = useState(() => JSON.parse(localStorage.getItem('pro_compliance') || 'null') || INITIAL_COMPLIANCE);
  const [dossiers, setDossiers] = useState(() => JSON.parse(localStorage.getItem('pro_dossiers') || 'null') || INITIAL_DOSSIERS);
  const [customTemplates, setCustomTemplates] = useState(() => JSON.parse(localStorage.getItem('pro_custom_tpls') || '[]'));
  const [transactions, setTransactions] = useState(() => JSON.parse(localStorage.getItem('pro_transactions') || '[]'));

  // Search & Library Filters
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPillar, setSelectedPillar] = useState('الكل');

  // OCR & Document Studio State
  const [studioStep, setStudioStep] = useState(1);
  const [selectedProcCode, setSelectedProcCode] = useState(PROCEDURES_CATALOG[0].code);
  const [docLang, setDocLang] = useState('ar');
  const [uploadedFiles, setUploadedFiles] = useState([]);
  const [isScanning, setIsScanning] = useState(false);
  const [auditReport, setAuditReport] = useState([]);
  const [detectedDocs, setDetectedDocs] = useState([]);
  const [lowConfFields, setLowConfFields] = useState([]);
  const [formFields, setFormFields] = useState({
    recipient: PROCEDURES_CATALOG[0].default_recipient_ar,
    doc_ref: 'REF-2026-001',
    doc_date: new Date().toISOString().split('T')[0],
    counterparty: '',
    amount: 0,
    currency: 'DZD',
    amount_words: '',
    hs_code: '',
    payment_terms: 'Virement / Remise',
    subject: '',
    extra_clauses: '',
    include_stamp: true
  });

  // Modals
  const [showSettings, setShowSettings] = useState(false);
  const [showNewDossier, setShowNewDossier] = useState(false);
  const [showNewTemplate, setShowNewTemplate] = useState(false);
  const [settingsForm, setSettingsForm] = useState({
    backendUrl: getBackendUrl(),
    geminiKey: getGeminiKey(),
    sbUrl: localStorage.getItem('pro_sb_url') || '',
    sbKey: localStorage.getItem('pro_sb_key') || ''
  });
  const [newDossierForm, setNewDossierForm] = useState({
    title: '', type: 'import', counterparty: '', amount: '', currency: 'USD', hs_code: '', payment_terms: 'D/P at sight'
  });
  const [newTplForm, setNewTplForm] = useState({
    title_ar: '', pillar: PILLARS[1], default_recipient_ar: '', body_ar: 'يشرفنا نحن شركة {legal_name} (NIF: {nif}) بخصوص المرجع {doc_ref} ومبلغ {amount_fmt} ({amount_words}) ما يلي:\n{subject}'
  });

  const activeCompany = useMemo(
    () => companies.find(c => c.id === activeCompanyId) || companies[0],
    [companies, activeCompanyId]
  );

  const allProcedures = useMemo(
    () => [...PROCEDURES_CATALOG, ...customTemplates],
    [customTemplates]
  );

  const selectedProcedure = useMemo(
    () => allProcedures.find(p => p.code === selectedProcCode) || allProcedures[0],
    [allProcedures, selectedProcCode]
  );

  useEffect(() => { localStorage.setItem('pro_companies', JSON.stringify(companies)); }, [companies]);
  useEffect(() => { localStorage.setItem('pro_active_comp', activeCompanyId); }, [activeCompanyId]);
  useEffect(() => { localStorage.setItem('pro_compliance', JSON.stringify(complianceDocs)); }, [complianceDocs]);
  useEffect(() => { localStorage.setItem('pro_dossiers', JSON.stringify(dossiers)); }, [dossiers]);
  useEffect(() => { localStorage.setItem('pro_custom_tpls', JSON.stringify(customTemplates)); }, [customTemplates]);
  useEffect(() => { localStorage.setItem('pro_transactions', JSON.stringify(transactions)); }, [transactions]);

  const notify = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3500);
  };

  // ==================== HANDLERS ====================
  const selectProcedure = (proc, langOverride) => {
    const lang = langOverride || proc.default_lang || 'ar';
    setSelectedProcCode(proc.code);
    setDocLang(lang);
    setFormFields(prev => ({
      ...prev,
      recipient: lang === 'ar' ? (proc.default_recipient_ar || '') : (proc.default_recipient_fr || proc.default_recipient_ar || ''),
      amount_words: localTafqeet(prev.amount, prev.currency, lang)
    }));
    setActiveTab('studio');
    setStudioStep(1);
  };

  const handleMultiFileUpload = (e) => {
    const list = Array.from(e.target.files || []);
    if (!list.length) return;
    list.forEach(file => {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = reader.result;
        setUploadedFiles(prev => [
          ...prev,
          {
            id: `${Date.now()}-${Math.random()}`,
            filename: file.name,
            mime_type: file.type || 'image/jpeg',
            data_base64: dataUrl.split(',')[1],
            previewUrl: file.type.startsWith('image/') ? dataUrl : null
          }
        ]);
      };
      reader.readAsDataURL(file);
    });
    notify(`✅ تمت إضافة ${list.length} ملف(ات) للمسح والتدقيق`);
  };

  const triggerAiAudit = async () => {
    if (!uploadedFiles.length) {
      notify('⚠️ يرجى رفع وثيقة واحدة على الأقل (أو استخدام التعبئة اليدوية)');
      return;
    }
    setIsScanning(true);
    try {
      const payloadFiles = uploadedFiles.map(({ filename, mime_type, data_base64 }) => ({ filename, mime_type, data_base64 }));
      const result = await runMultiDocAudit({
        files: payloadFiles,
        company: activeCompany,
        procedureCode: selectedProcCode
      });
      const ef = result.extracted_fields || {};
      const amt = Number(ef.amount) || 0;
      const curr = ['DZD', 'USD', 'EUR'].includes(ef.currency) ? ef.currency : 'DZD';
      setFormFields(prev => ({
        ...prev,
        doc_ref: ef.doc_ref || prev.doc_ref,
        doc_date: ef.doc_date || prev.doc_date,
        counterparty: ef.counterparty || prev.counterparty,
        amount: amt,
        currency: curr,
        amount_words: localTafqeet(amt, curr, docLang),
        hs_code: ef.hs_code || prev.hs_code,
        payment_terms: ef.payment_terms || prev.payment_terms,
        subject: docLang === 'ar' ? (ef.subject || prev.subject) : (ef.subject_fr || ef.subject || prev.subject)
      }));
      setDetectedDocs(result.detected_documents || []);
      setLowConfFields(result.low_confidence_fields || []);
      setAuditReport(result.audit_findings || []);
      setStudioStep(2);
      notify('✨ اكتمل المسح الضوئي والتدقيق المتقاطع بنجاح!');
    } catch (err) {
      notify(`❌ ${err.message}`);
    } finally {
      setIsScanning(false);
    }
  };

  const loadSimulatedMultiAudit = () => {
    setFormFields(prev => ({
      ...prev,
      doc_ref: 'PI-2026-8842',
      doc_date: new Date().toISOString().split('T')[0],
      counterparty: 'ALAN TRADE & MACHINERY LTD',
      amount: 48500,
      currency: 'USD',
      amount_words: localTafqeet(48500, 'USD', docLang),
      hs_code: '8419.39.00',
      payment_terms: 'D/P at sight',
      subject: docLang === 'ar'
        ? 'استيراد آلات تجفيف وتوضيب صناعية وفق الفاتورة الأولية المرفقة'
        : 'Importation de machines industrielles de séchage et conditionnement selon facture proforma'
    }));
    setDetectedDocs([
      { filename: 'Proforma_Invoice_8842.pdf', detected_type: 'فاتورة أولية Proforma', key_summary: '48,500 USD — D/P at sight' },
      { filename: 'RC_Electronique.jpg', detected_type: 'سجل تجاري إلكتروني', key_summary: activeCompany.rc_number }
    ]);
    setLowConfFields(['hs_code']);
    setAuditReport([
      { severity: 'ok', title: 'تطابق الهوية الجبائية والتجارية', detail: `رقم السجل (${activeCompany.rc_number}) و NIF (${activeCompany.nif}) متطابقان مع الفاتورة.` },
      { severity: 'warning', title: 'تحقق من رمز التعريفة الجمركية (Code SH)', detail: 'يرجى التأكد من الرمز 8419.39.00 على منصة PREDOM قبل فتح التوطين البنكي.' },
      { severity: 'error', title: 'تنبيه امتثال: التصريح الشهري G50', detail: 'يوجد تنبيه منتهي الصلاحية في خزنة الشركة؛ تأكد من تسوية مستخرج الضرائب قبل التوجه للبنك.' }
    ]);
    setStudioStep(2);
    notify('⚡ تم تشغيل محاكاة التدقيق الذكي متعدد الوثائق');
  };

  const buildRenderedBody = () => {
    const isAr = docLang === 'ar';
    const raw = isAr ? (selectedProcedure.body_ar || '') : (selectedProcedure.body_fr || selectedProcedure.body_ar || '');
    const compName = isAr ? activeCompany.legal_name : (activeCompany.legal_name_fr || activeCompany.legal_name);
    const amountFmt = `${Number(formFields.amount || 0).toLocaleString('en-US', { minimumFractionDigits: 2 })} ${formFields.currency}`;
    const map = {
      legal_name: compName,
      legal_form: activeCompany.legal_form,
      rc_number: activeCompany.rc_number,
      nif: activeCompany.nif,
      nis: activeCompany.nis,
      ai: activeCompany.ai,
      manager_name: activeCompany.manager_name,
      bank_rib: activeCompany.bank_rib,
      bank_name: activeCompany.bank_name,
      doc_ref: formFields.doc_ref || '---',
      doc_date: formFields.doc_date || '---',
      counterparty: formFields.counterparty || '---',
      amount_fmt: amountFmt,
      amount_words: formFields.amount_words || localTafqeet(formFields.amount, formFields.currency, docLang),
      hs_code: formFields.hs_code || '---',
      payment_terms: formFields.payment_terms || '---',
      subject: formFields.subject || selectedProcedure.title_ar
    };
    let out = raw;
    Object.entries(map).forEach(([k, v]) => {
      out = out.replaceAll(`{{${k}}}`, v).replaceAll(`{${k}}`, v);
    });
    return out;
  };

  const handleExportWord = async () => {
    try {
      const sheetHtml = document.getElementById('official-a4-sheet')?.innerHTML || '';
      const mode = await downloadNativeDocx({
        company: activeCompany,
        template_code: selectedProcedure.code,
        template_title: docLang === 'ar' ? selectedProcedure.title_ar : (selectedProcedure.title_fr || selectedProcedure.title_ar),
        language: docLang,
        recipient: formFields.recipient,
        doc_ref: formFields.doc_ref,
        doc_date: formFields.doc_date,
        counterparty: formFields.counterparty,
        amount: Number(formFields.amount) || 0,
        currency: formFields.currency,
        amount_words: formFields.amount_words,
        hs_code: formFields.hs_code,
        payment_terms: formFields.payment_terms,
        subject: formFields.subject,
        custom_body: selectedProcedure.is_custom ? selectedProcedure.body_ar : null,
        extra_clauses: formFields.extra_clauses,
        include_stamp: formFields.include_stamp
      }, sheetHtml);
      notify(mode === 'native_docx' ? '📄 تم توليد وتحميل ملف Word أصلي (.docx) من الخادم!' : '📄 تم تحميل ملف Word (.doc) — اربط خادم FastAPI للتوليد الأصلي .docx');
    } catch (err) {
      notify(`❌ ${err.message}`);
    }
  };

  const handleArchiveTransaction = async () => {
    const tx = {
      id: `tx-${Date.now()}`,
      companyId: activeCompany.id,
      companyName: activeCompany.legal_name,
      template_code: selectedProcedure.code,
      template_title: docLang === 'ar' ? selectedProcedure.title_ar : (selectedProcedure.title_fr || selectedProcedure.title_ar),
      language: docLang,
      reference_code: formFields.doc_ref || `TX-${Date.now().toString().slice(-4)}`,
      amount: formFields.amount,
      currency: formFields.currency,
      created_at: new Date().toISOString()
    };
    setTransactions(prev => [tx, ...prev]);

    const sb = getSupabaseClient();
    if (sb) {
      try {
        await sb.from('transactions').insert([{
          template_code: tx.template_code,
          template_title: tx.template_title,
          language: tx.language,
          reference_code: tx.reference_code,
          merged_data_json: formFields
        }]);
        notify('☁️ تم حفظ المعاملة ومزامنتها في سحابة Supabase');
        return;
      } catch (e) {}
    }
    notify('💾 تم حفظ المعاملة في أرشيف الشركة');
  };

  const handleCompanyImageUpload = (field, e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCompanies(prev => prev.map(c => c.id === activeCompany.id ? { ...c, [field]: reader.result } : c));
      notify(field === 'logo_base64' ? '🖼️ تم حفظ شعار الشركة الرسمي' : '✒️ تم حفظ الختم والتوقيع');
    };
    reader.readAsDataURL(file);
  };

  const updateActiveCompanyField = (field, val) => {
    setCompanies(prev => prev.map(c => c.id === activeCompany.id ? { ...c, [field]: val } : c));
  };

  const addNewCompany = () => {
    const id = `comp-${Date.now()}`;
    const nc = {
      ...INITIAL_COMPANIES[0],
      id,
      legal_name: `شركة جديدة ${companies.length + 1}`,
      legal_name_fr: `NOUVELLE SOCIETE ${companies.length + 1}`,
      rc_number: '', nif: '', nis: '', ai: '', bank_rib: '', logo_base64: '', stamp_base64: ''
    };
    setCompanies(prev => [...prev, nc]);
    setActiveCompanyId(id);
    notify('🏢 تم إنشاء ملف شركة جديد بنجاح');
  };

  const createDossier = () => {
    if (!newDossierForm.title.trim()) return notify('⚠️ أدخل عنوان الملف');
    const tpl = DOSSIER_TEMPLATES.find(t => t.type === newDossierForm.type) || DOSSIER_TEMPLATES[0];
    const nd = {
      id: `dos-${Date.now()}`,
      companyId: activeCompany.id,
      reference: `${newDossierForm.type.toUpperCase().slice(0, 3)}-2026-${Math.floor(100 + Math.random() * 900)}`,
      title: newDossierForm.title,
      type: newDossierForm.type,
      counterparty: newDossierForm.counterparty || '---',
      amount: Number(newDossierForm.amount) || 0,
      currency: newDossierForm.currency,
      hs_code: newDossierForm.hs_code,
      payment_terms: newDossierForm.payment_terms,
      status: 'in_progress',
      checklist: tpl.defaultChecklist.map(item => ({ ...item, id: `${Date.now()}-${item.id}` }))
    };
    setDossiers(prev => [nd, ...prev]);
    setShowNewDossier(false);
    setNewDossierForm({ title: '', type: 'import', counterparty: '', amount: '', currency: 'USD', hs_code: '', payment_terms: 'D/P at sight' });
    notify('📁 تم إنشاء ملف العملية بنجاح');
  };

  const toggleDossierCheck = (dossierId, checkId) => {
    setDossiers(prev => prev.map(d => {
      if (d.id !== dossierId) return d;
      const updated = d.checklist.map(c => c.id === checkId ? { ...c, done: !c.done } : c);
      const allDone = updated.every(c => c.done);
      return { ...d, checklist: updated, status: allDone ? 'ready' : 'in_progress' };
    }));
  };

  const createCustomTemplate = () => {
    if (!newTplForm.title_ar.trim()) return notify('⚠️ أدخل اسم القالب');
    const tpl = {
      code: `custom_${Date.now()}`,
      pillar: newTplForm.pillar,
      title_ar: newTplForm.title_ar,
      title_fr: newTplForm.title_ar,
      default_lang: 'ar',
      default_recipient_ar: newTplForm.default_recipient_ar || 'إلى السيد المدير',
      default_recipient_fr: newTplForm.default_recipient_ar || 'Monsieur le Directeur',
      required_docs: ['السجل التجاري', 'البطاقة الجبائية NIF'],
      sop_notes: 'قالب مخصص تم إنشاؤه من طرف المستخدم.',
      body_ar: newTplForm.body_ar,
      body_fr: newTplForm.body_ar,
      is_custom: true
    };
    setCustomTemplates(prev => [tpl, ...prev]);
    setShowNewTemplate(false);
    notify('✨ تم إضافة القالب المخصص إلى مكتبة الإجراءات');
  };

  const saveCloudSettings = () => {
    localStorage.setItem('pro_backend_url', settingsForm.backendUrl.trim());
    localStorage.setItem('pro_gemini_key', settingsForm.geminiKey.trim());
    localStorage.setItem('pro_sb_url', settingsForm.sbUrl.trim());
    localStorage.setItem('pro_sb_key', settingsForm.sbKey.trim());
    setShowSettings(false);
    notify('⚙️ تم حفظ إعدادات السحابة والخادم بنجاح');
  };

  const companyCompliance = complianceDocs.filter(d => d.companyId === activeCompany.id || !d.companyId);
  const companyDossiers = dossiers.filter(d => d.companyId === activeCompany.id);
  const filteredProcedures = allProcedures.filter(p => {
    const matchPillar = selectedPillar === 'الكل' || p.pillar === selectedPillar;
    const q = searchQuery.trim().toLowerCase();
    const matchQ = !q || p.title_ar.toLowerCase().includes(q) || (p.title_fr || '').toLowerCase().includes(q) || p.pillar.includes(q);
    return matchPillar && matchQ;
  });

  const navItems = [
    { id: 'dashboard', label: 'القيادة والامتثال', icon: ShieldCheck },
    { id: 'dossiers', label: 'ملفات العمليات', icon: FolderKanban },
    { id: 'studio', label: 'المسح والتدقيق AI', icon: ScanLine },
    { id: 'library', label: 'مكتبة الإجراءات (20+)', icon: Layers },
    { id: 'companies', label: 'خزنة الشركات', icon: Building2 },
    { id: 'admins', label: 'الإدارات الجزائرية', icon: Landmark }
  ];

  const isConnectedBackend = !!getBackendUrl();

  return (
    <div className="min-h-screen bg-slate-50 pb-20 lg:pb-6">
      {/* Top Bar */}
      <header className="sticky top-0 z-30 bg-slate-950 text-white border-b border-slate-800 shadow-lg">
        <div className="max-w-7xl mx-auto px-3 sm:px-5 py-3 flex items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <img src="./icon-192.png" alt="Pro" className="w-10 h-10 rounded-xl border border-emerald-500/50 shadow" />
            <div>
              <div className="flex items-center gap-2">
                <h1 className="font-black text-base sm:text-lg tracking-tight">DZ AdminFlow</h1>
                <span className="text-[10px] font-extrabold bg-emerald-500 text-slate-950 px-2 py-0.5 rounded-full">PRO v2.0</span>
              </div>
              <p className="text-[11px] text-slate-400">
                {isConnectedBackend ? '🟢 متصل بخادم FastAPI السحابي (.docx أصلي)' : '🟡 وضع مستقل — اربط خادم Render أو Gemini من الإعدادات'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Multi-Company Switcher */}
            <select
              value={activeCompany.id}
              onChange={e => setActiveCompanyId(e.target.value)}
              className="hidden sm:block bg-slate-900 border border-slate-700 text-xs font-bold rounded-xl px-3 py-2 text-emerald-300 max-w-[200px]"
            >
              {companies.map(c => (
                <option key={c.id} value={c.id}>{c.legal_name}</option>
              ))}
            </select>
            <button
              onClick={() => setShowSettings(true)}
              className="bg-slate-800 hover:bg-slate-700 border border-slate-700 px-3 py-2 rounded-xl text-xs font-bold flex items-center gap-1.5"
            >
              <Settings className="w-4 h-4 text-emerald-400" />
              <span className="hidden sm:inline">الإعدادات السحابية</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Grid */}
      <div className="max-w-7xl mx-auto px-3 sm:px-5 py-5 lg:grid lg:grid-cols-12 lg:gap-6">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block lg:col-span-3">
          <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3 space-y-1.5 sticky top-20">
            <div className="p-3 mb-2 rounded-xl bg-slate-900 text-white">
              <p className="text-[10px] text-emerald-400 font-bold">الشركة النشطة حالياً</p>
              <p className="font-extrabold text-xs mt-0.5 truncate">{activeCompany.legal_name}</p>
              <p className="text-[10px] text-slate-400 mt-1">NIF: {activeCompany.nif || '---'}</p>
            </div>
            {navItems.map(item => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full text-right px-3.5 py-3 rounded-xl font-bold text-xs flex items-center gap-2.5 transition ${
                    active ? 'bg-emerald-600 text-white shadow' : 'text-slate-700 hover:bg-slate-100'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </div>
        </aside>

        {/* Main Panel */}
        <main className="lg:col-span-9 space-y-5">

          {/* ===================== TAB 1: DASHBOARD ===================== */}
          {activeTab === 'dashboard' && (
            <div className="space-y-5">
              {/* Hero Command Bar */}
              <div className="bg-gradient-to-l from-emerald-800 via-slate-900 to-slate-950 rounded-3xl p-5 sm:p-6 text-white shadow-lg">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
                  <div>
                    <h2 className="text-lg sm:text-xl font-black">غرفة العمليات الإدارية والاقتصادية</h2>
                    <p className="text-xs text-emerald-200 mt-0.5">مسح متعدد الوثائق + تدقيق التطابق + توليد Word أصلي بالعربية والفرنسية</p>
                  </div>
                  <button
                    onClick={() => { setActiveTab('studio'); setStudioStep(1); }}
                    className="bg-amber-400 hover:bg-amber-300 text-slate-950 font-black text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow"
                  >
                    <ScanLine className="w-4 h-4" /> مسح وتدقيق فوري
                  </button>
                </div>

                {/* KPI Strip */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 mt-4">
                  <div className="bg-white/10 backdrop-blur rounded-2xl p-3">
                    <p className="text-[11px] text-emerald-200">الشركات المسجلة</p>
                    <p className="text-xl font-black mt-0.5">{companies.length}</p>
                  </div>
                  <div className="bg-white/10 backdrop-blur rounded-2xl p-3">
                    <p className="text-[11px] text-emerald-200">ملفات قيد المتابعة</p>
                    <p className="text-xl font-black mt-0.5">{companyDossiers.length}</p>
                  </div>
                  <div className="bg-white/10 backdrop-blur rounded-2xl p-3">
                    <p className="text-[11px] text-emerald-200">قوالب الإجراءات</p>
                    <p className="text-xl font-black mt-0.5">{allProcedures.length}</p>
                  </div>
                  <div className="bg-white/10 backdrop-blur rounded-2xl p-3">
                    <p className="text-[11px] text-emerald-200">وثائق منجزة</p>
                    <p className="text-xl font-black mt-0.5">{transactions.length}</p>
                  </div>
                </div>
              </div>

              {/* Compliance Traffic Lights */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <div className="flex items-center justify-between mb-3">
                  <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                    <Clock className="w-4 h-4 text-emerald-600" /> رزنامة الامتثال الجبائي وشبه الجبائي
                  </h3>
                  <span className="text-[11px] text-slate-500">تنبيه تلقائي قبل 15 يوماً</span>
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {companyCompliance.map(doc => {
                    const left = daysLeft(doc.expiry);
                    const stateCls = left < 0
                      ? 'border-rose-300 bg-rose-50/70 text-rose-800'
                      : left <= 15
                      ? 'border-amber-300 bg-amber-50/70 text-amber-900'
                      : 'border-emerald-200 bg-emerald-50/40 text-emerald-800';
                    return (
                      <div key={doc.id} className={`rounded-2xl border p-3.5 flex items-center justify-between gap-2 ${stateCls}`}>
                        <div>
                          <p className="font-extrabold text-xs text-slate-900">{doc.name}</p>
                          <p className="text-[11px] font-bold mt-1">
                            {left < 0 ? `🔴 منتهية منذ ${Math.abs(left)} يوم` : left <= 15 ? `🟠 تنتهي خلال ${left} يوم` : `🟢 سارية (${left} يوم)`}
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            setComplianceDocs(prev => prev.map(d => d.id === doc.id ? { ...d, expiry: offsetDate(90) } : d));
                            notify('✅ تم تجديد صلاحية الوثيقة 90 يوماً');
                          }}
                          className="bg-slate-900 hover:bg-emerald-700 text-white text-[11px] font-bold px-3 py-2 rounded-xl shrink-0"
                        >
                          تجديد
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Recent Archive */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm">
                <h3 className="font-black text-sm text-slate-900 mb-3">آخر المعاملات والوثائق الصادرة</h3>
                {transactions.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">لا توجد وثائق محفوظة بعد — ابدأ من "المسح والتدقيق AI" أو "مكتبة الإجراءات".</p>
                ) : (
                  <div className="space-y-2">
                    {transactions.slice(0, 6).map(tx => (
                      <div key={tx.id} className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between text-xs">
                        <div>
                          <p className="font-extrabold text-slate-900">{tx.template_title}</p>
                          <p className="text-[11px] text-slate-500">
                            {tx.companyName} • مرجع: {tx.reference_code} • {tx.language.toUpperCase()}
                          </p>
                        </div>
                        <span className="bg-emerald-100 text-emerald-800 font-bold px-2.5 py-1 rounded-lg">مؤرشفة</span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* ===================== TAB 2: DOSSIERS MANAGER ===================== */}
          {activeTab === 'dossiers' && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 bg-white rounded-2xl border border-slate-200 p-4">
                <div>
                  <h2 className="font-black text-base text-slate-900">مدير ملفات العمليات الاقتصادية (Dossiers)</h2>
                  <p className="text-xs text-slate-500">تتبع مراحل الاستيراد، التصدير، القروض البنكية، والصفقات في ملف واحد متكامل.</p>
                </div>
                <button
                  onClick={() => setShowNewDossier(true)}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold px-4 py-2.5 rounded-xl flex items-center gap-1.5"
                >
                  <Plus className="w-4 h-4" /> ملف عملية جديد
                </button>
              </div>

              <div className="space-y-4">
                {companyDossiers.map(dos => {
                  const doneCount = dos.checklist.filter(c => c.done).length;
                  const pct = Math.round((doneCount / Math.max(1, dos.checklist.length)) * 100);
                  return (
                    <div key={dos.id} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 space-y-3">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[11px] font-black bg-slate-900 text-emerald-300 px-2.5 py-0.5 rounded-lg">{dos.reference}</span>
                            <h3 className="font-black text-sm text-slate-900">{dos.title}</h3>
                          </div>
                          <p className="text-xs text-slate-500 mt-1">
                            الطرف الثاني: <strong>{dos.counterparty}</strong> • المبلغ: <strong>{Number(dos.amount).toLocaleString()} {dos.currency}</strong> {dos.hs_code ? `• Code SH: ${dos.hs_code}` : ''}
                          </p>
                        </div>
                        <button
                          onClick={() => {
                            setFormFields(prev => ({
                              ...prev,
                              doc_ref: dos.reference,
                              counterparty: dos.counterparty,
                              amount: dos.amount,
                              currency: dos.currency,
                              amount_words: localTafqeet(dos.amount, dos.currency, docLang),
                              hs_code: dos.hs_code || '',
                              payment_terms: dos.payment_terms || '',
                              subject: dos.title
                            }));
                            setActiveTab('studio');
                            setStudioStep(2);
                            notify('📂 تم سحب بيانات الملف إلى استوديو الوثائق');
                          }}
                          className="bg-emerald-50 hover:bg-emerald-100 text-emerald-800 border border-emerald-200 text-xs font-extrabold px-3 py-2 rounded-xl"
                        >
                          توليد وثائق هذا الملف ←
                        </button>
                      </div>

                      {/* Progress Bar */}
                      <div>
                        <div className="flex justify-between text-[11px] font-bold text-slate-600 mb-1">
                          <span>نسبة تقدم الملف ({doneCount} / {dos.checklist.length})</span>
                          <span>{pct}%</span>
                        </div>
                        <div className="w-full h-2.5 bg-slate-100 rounded-full overflow-hidden">
                          <div className="h-full bg-emerald-600 transition-all" style={{ width: `${pct}%` }} />
                        </div>
                      </div>

                      {/* Checklist */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-2 pt-1">
                        {dos.checklist.map(item => (
                          <label key={item.id} className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer ${item.done ? 'bg-emerald-50/70 border-emerald-200 text-emerald-900 line-through' : 'bg-slate-50 border-slate-200 text-slate-800'}`}>
                            <input type="checkbox" checked={item.done} onChange={() => toggleDossierCheck(dos.id, item.id)} className="w-4 h-4 accent-emerald-600" />
                            <span className="font-semibold">{item.label}</span>
                          </label>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* ===================== TAB 3: MULTI-DOC AI-OCR & AUDIT STUDIO ===================== */}
          {activeTab === 'studio' && (
            <div className="space-y-4">
              {/* Stepper */}
              <div className="bg-white rounded-2xl border border-slate-200 p-2.5 flex items-center gap-2 text-xs font-extrabold">
                {[
                  { n: 1, label: '1. اختيار الإجراء والمسح المتعدد' },
                  { n: 2, label: '2. التدقيق المتقاطع والمراجعة' },
                  { n: 3, label: '3. المعاينة وتصدير Word الأصلي' }
                ].map(s => (
                  <button
                    key={s.n}
                    onClick={() => setStudioStep(s.n)}
                    className={`flex-1 py-2.5 px-2 rounded-xl transition ${studioStep === s.n ? 'bg-emerald-600 text-white shadow' : studioStep > s.n ? 'bg-emerald-50 text-emerald-800' : 'bg-slate-100 text-slate-500'}`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {/* STEP 1 */}
              {studioStep === 1 && (
                <div className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 space-y-4">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="text-xs font-extrabold text-slate-700">الإجراء / الوثيقة المراد توليدها:</label>
                      <select
                        value={selectedProcCode}
                        onChange={e => {
                          const p = allProcedures.find(x => x.code === e.target.value);
                          if (p) selectProcedure(p);
                        }}
                        className="mt-1.5 w-full border border-slate-300 rounded-xl px-3 py-2.5 text-xs font-bold bg-slate-50"
                      >
                        {allProcedures.map(p => (
                          <option key={p.code} value={p.code}>[{p.pillar}] {p.title_ar}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="text-xs font-extrabold text-slate-700">لغة الوثيقة الرسمية:</label>
                      <div className="mt-1.5 grid grid-cols-2 gap-1.5">
                        <button
                          onClick={() => { setDocLang('ar'); setFormFields(f => ({ ...f, recipient: selectedProcedure.default_recipient_ar || f.recipient, amount_words: localTafqeet(f.amount, f.currency, 'ar') })); }}
                          className={`py-2.5 rounded-xl text-xs font-extrabold border ${docLang === 'ar' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-300'}`}
                        >
                          العربية (RTL)
                        </button>
                        <button
                          onClick={() => { setDocLang('fr'); setFormFields(f => ({ ...f, recipient: selectedProcedure.default_recipient_fr || f.recipient, amount_words: localTafqeet(f.amount, f.currency, 'fr') })); }}
                          className={`py-2.5 rounded-xl text-xs font-extrabold border ${docLang === 'fr' ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-white text-slate-600 border-slate-300'}`}
                        >
                          Français (LTR)
                        </button>
                      </div>
                    </div>
                  </div>

                  {/* SOP & Required Docs Banner */}
                  <div className="bg-slate-50 border border-slate-200 rounded-2xl p-3.5 text-xs space-y-2">
                    <p className="font-extrabold text-slate-800">الوثائق المطلوبة لهذا الإجراء:</p>
                    <div className="flex flex-wrap gap-1.5">
                      {(selectedProcedure.required_docs || []).map((d, i) => (
                        <span key={i} className="bg-white border border-slate-200 px-2.5 py-1 rounded-lg font-semibold text-slate-700">📌 {d}</span>
                      ))}
                    </div>
                    {selectedProcedure.sop_notes && (
                      <p className="text-[11px] text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-xl p-2">
                        💡 <strong>ملاحظة إجرائية (SOP):</strong> {selectedProcedure.sop_notes}
                      </p>
                    )}
                  </div>

                  {/* Multi-File Upload Zone */}
                  <div className="relative border-2 border-dashed border-emerald-300 bg-emerald-50/30 rounded-2xl p-5 text-center space-y-3 overflow-hidden">
                    {isScanning && (
                      <div className="absolute inset-0 z-20 bg-slate-950/75 flex flex-col items-center justify-center text-white">
                        <div className="absolute top-0 left-0 right-0 h-1 bg-amber-400 shadow-[0_0_20px_#f59e0b] animate-scan" />
                        <Sparkles className="w-8 h-8 text-amber-400 animate-pulse mb-2" />
                        <p className="font-black text-sm">جارٍ المسح الضوئي وتدقيق التطابق بين {uploadedFiles.length} وثيقة...</p>
                      </div>
                    )}
                    <p className="font-black text-sm text-slate-900">ارفع وثيقة أو عدة وثائق معاً للتدقيق المتقاطع (Proforma + RC + BL + PDF)</p>
                    <div className="flex flex-wrap justify-center gap-2">
                      <label className="cursor-pointer bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow">
                        <Camera className="w-4 h-4" /> تصوير بالكاميرا
                        <input type="file" accept="image/*" capture="environment" className="hidden" onChange={handleMultiFileUpload} />
                      </label>
                      <label className="cursor-pointer bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow">
                        <Upload className="w-4 h-4" /> رفع صور أو PDF (متعدد)
                        <input type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={handleMultiFileUpload} />
                      </label>
                      <button
                        type="button"
                        onClick={loadSimulatedMultiAudit}
                        className="bg-amber-100 hover:bg-amber-200 text-amber-950 text-xs font-extrabold px-4 py-2.5 rounded-xl"
                      >
                        ⚡ محاكاة تدقيق ملف استيراد
                      </button>
                    </div>

                    {uploadedFiles.length > 0 && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-3 text-right">
                        {uploadedFiles.map(f => (
                          <div key={f.id} className="bg-white border border-slate-200 rounded-xl p-2 flex items-center justify-between gap-2 text-xs">
                            <div className="flex items-center gap-2 truncate">
                              {f.previewUrl ? <img src={f.previewUrl} className="w-10 h-10 object-cover rounded-lg" alt="" /> : <FileText className="w-8 h-8 text-emerald-600 shrink-0" />}
                              <span className="font-bold truncate">{f.filename}</span>
                            </div>
                            <button onClick={() => setUploadedFiles(prev => prev.filter(x => x.id !== f.id))} className="text-rose-500 p-1">
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <button
                      onClick={triggerAiAudit}
                      disabled={isScanning}
                      className="flex-1 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white font-black py-3 rounded-xl text-sm flex items-center justify-center gap-2 shadow"
                    >
                      <Sparkles className="w-4 h-4" /> بدء المسح الضوئي والتدقيق الذكي (AI-OCR)
                    </button>
                    <button
                      onClick={() => setStudioStep(2)}
                      className="bg-slate-100 hover:bg-slate-200 text-slate-700 font-extrabold px-5 py-3 rounded-xl text-xs"
                    >
                      متابعة بالتعبئة اليدوية ←
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 2: CROSS-AUDIT & FORM */}
              {studioStep === 2 && (
                <div className="space-y-4">
                  {/* Cross-Audit Findings */}
                  {auditReport.length > 0 && (
                    <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-2.5">
                      <h3 className="font-black text-sm text-slate-900 flex items-center gap-2">
                        <FileCheck2 className="w-4 h-4 text-emerald-600" /> تقرير التدقيق التلقائي قبل الإرسال للإدارة
                      </h3>
                      <div className="space-y-2">
                        {auditReport.map((item, idx) => (
                          <div
                            key={idx}
                            className={`p-3 rounded-xl border text-xs flex items-start gap-2.5 ${
                              item.severity === 'error' ? 'bg-rose-50 border-rose-200 text-rose-900' :
                              item.severity === 'warning' ? 'bg-amber-50 border-amber-200 text-amber-950' :
                              'bg-emerald-50 border-emerald-200 text-emerald-900'
                            }`}
                          >
                            {item.severity === 'ok' ? <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" /> : <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />}
                            <div>
                              <p className="font-extrabold">{item.title}</p>
                              <p className="mt-0.5 opacity-90">{item.detail}</p>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Form */}
                  <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3 text-xs">
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label className="font-extrabold text-slate-700">الجهة المرسل إليها</label>
                        <input value={formFields.recipient} onChange={e => setFormFields({ ...formFields, recipient: e.target.value })} className="mt-1 w-full border rounded-xl px-3 py-2.5" />
                      </div>
                      <div>
                        <label className="font-extrabold text-slate-700">رقم المرجع / الفاتورة / العقد</label>
                        <input value={formFields.doc_ref} onChange={e => setFormFields({ ...formFields, doc_ref: e.target.value })} className={`mt-1 w-full border rounded-xl px-3 py-2.5 ${lowConfFields.includes('doc_ref') ? 'bg-amber-50 border-amber-400' : ''}`} />
                      </div>
                      <div>
                        <label className="font-extrabold text-slate-700">المورد / العميل / الطرف الثاني</label>
                        <input value={formFields.counterparty} onChange={e => setFormFields({ ...formFields, counterparty: e.target.value })} className="mt-1 w-full border rounded-xl px-3 py-2.5" />
                      </div>
                      <div>
                        <label className="font-extrabold text-slate-700">تاريخ الوثيقة</label>
                        <input type="date" value={formFields.doc_date} onChange={e => setFormFields({ ...formFields, doc_date: e.target.value })} className="mt-1 w-full border rounded-xl px-3 py-2.5" />
                      </div>
                      <div>
                        <label className="font-extrabold text-slate-700">المبلغ بالأرقام</label>
                        <input
                          type="number"
                          value={formFields.amount}
                          onChange={e => {
                            const v = e.target.value;
                            setFormFields(f => ({ ...f, amount: v, amount_words: localTafqeet(v, f.currency, docLang) }));
                          }}
                          className="mt-1 w-full border rounded-xl px-3 py-2.5 font-extrabold"
                        />
                      </div>
                      <div>
                        <label className="font-extrabold text-slate-700">العملة</label>
                        <select
                          value={formFields.currency}
                          onChange={e => {
                            const curr = e.target.value;
                            setFormFields(f => ({ ...f, currency: curr, amount_words: localTafqeet(f.amount, curr, docLang) }));
                          }}
                          className="mt-1 w-full border rounded-xl px-3 py-2.5"
                        >
                          <option value="DZD">دينار جزائري (DZD)</option>
                          <option value="USD">دولار أمريكي (USD)</option>
                          <option value="EUR">يورو (EUR)</option>
                        </select>
                      </div>
                      <div>
                        <label className="font-extrabold text-slate-700">الرمز الجمركي (Code SH)</label>
                        <input value={formFields.hs_code} onChange={e => setFormFields({ ...formFields, hs_code: e.target.value })} placeholder="مثال: 8419.39.00" className={`mt-1 w-full border rounded-xl px-3 py-2.5 ${lowConfFields.includes('hs_code') ? 'bg-amber-50 border-amber-400' : ''}`} />
                      </div>
                      <div>
                        <label className="font-extrabold text-slate-700">شروط الدفع (Payment Terms)</label>
                        <input value={formFields.payment_terms} onChange={e => setFormFields({ ...formFields, payment_terms: e.target.value })} placeholder="D/P at sight / L/C / Virement" className="mt-1 w-full border rounded-xl px-3 py-2.5" />
                      </div>
                    </div>

                    <div>
                      <label className="font-extrabold text-slate-700">المبلغ بالحروف (توليد تلقائي)</label>
                      <input value={formFields.amount_words} onChange={e => setFormFields({ ...formFields, amount_words: e.target.value })} className="mt-1 w-full border border-emerald-300 bg-emerald-50 font-bold text-emerald-900 rounded-xl px-3 py-2.5" />
                    </div>
                    <div>
                      <label className="font-extrabold text-slate-700">موضوع وتفاصيل العملية</label>
                      <textarea rows="2" value={formFields.subject} onChange={e => setFormFields({ ...formFields, subject: e.target.value })} className="mt-1 w-full border rounded-xl px-3 py-2.5" />
                    </div>
                    <div>
                      <label className="font-extrabold text-slate-700">بنود أو ملاحظات إضافية (اختياري)</label>
                      <textarea rows="2" value={formFields.extra_clauses} onChange={e => setFormFields({ ...formFields, extra_clauses: e.target.value })} className="mt-1 w-full border rounded-xl px-3 py-2.5" />
                    </div>

                    <button
                      onClick={() => setStudioStep(3)}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-black py-3 rounded-xl text-sm shadow"
                    >
                      ✅ اعتماد البيانات ومعاينة الوثيقة الرسمية
                    </button>
                  </div>
                </div>
              )}

              {/* STEP 3: A4 PREVIEW & NATIVE DOCX EXPORT */}
              {studioStep === 3 && (
                <div className="space-y-4">
                  <div className="bg-white rounded-2xl border border-slate-200 p-3 flex flex-wrap items-center justify-between gap-2">
                    <button onClick={() => setStudioStep(2)} className="bg-slate-100 text-slate-700 font-bold text-xs px-3 py-2 rounded-xl">→ تعديل الحقول</button>
                    <div className="flex flex-wrap gap-2">
                      <button onClick={handleExportWord} className="bg-blue-600 hover:bg-blue-700 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow">
                        <Download className="w-4 h-4" /> تصدير Word (.docx)
                      </button>
                      <button onClick={() => window.print()} className="bg-slate-900 hover:bg-slate-800 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl flex items-center gap-1.5 shadow">
                        <Printer className="w-4 h-4" /> طباعة / PDF
                      </button>
                      <button onClick={handleArchiveTransaction} className="bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-xs px-4 py-2.5 rounded-xl shadow">
                        💾 أرشفة المعاملة
                      </button>
                    </div>
                  </div>

                  {/* Official Bilingual A4 Sheet */}
                  <div
                    id="official-a4-sheet"
                    dir={docLang === 'ar' ? 'rtl' : 'ltr'}
                    className="bg-white rounded-2xl border border-slate-300 shadow-xl p-6 sm:p-10 max-w-3xl mx-auto text-slate-900"
                  >
                    <div className="border-b-4 border-emerald-600 pb-4 mb-5 flex items-start justify-between gap-4">
                      <div>
                        <h2 className="text-lg font-black text-emerald-950">
                          {docLang === 'ar' ? activeCompany.legal_name : (activeCompany.legal_name_fr || activeCompany.legal_name)} ({activeCompany.legal_form})
                        </h2>
                        <p className="text-xs text-slate-600 mt-1">{activeCompany.address} — {activeCompany.wilaya}</p>
                        <p className="text-[11px] text-slate-500 mt-1 font-mono">
                          RC: {activeCompany.rc_number} | NIF: {activeCompany.nif} | NIS: {activeCompany.nis} | AI: {activeCompany.ai}
                        </p>
                      </div>
                      {activeCompany.logo_base64 && (
                        <img src={activeCompany.logo_base64} alt="Logo" className="w-20 h-20 object-contain rounded-lg" />
                      )}
                    </div>

                    <div className="text-xs font-bold text-slate-600 mb-5 flex justify-between">
                      <span>{docLang === 'ar' ? `المرجع: ${formFields.doc_ref}` : `Réf : ${formFields.doc_ref}`}</span>
                      <span>{activeCompany.wilaya}, {formFields.doc_date}</span>
                    </div>

                    <p className="font-extrabold text-sm mb-4">
                      {docLang === 'ar' ? `إلى: ${formFields.recipient}` : `À : ${formFields.recipient}`}
                    </p>

                    <div className="bg-emerald-50 border-s-4 border-emerald-600 px-4 py-3 mb-5 font-black text-sm text-emerald-950">
                      {docLang === 'ar' ? `الموضوع: ${selectedProcedure.title_ar}` : `Objet : ${selectedProcedure.title_fr || selectedProcedure.title_ar}`}
                    </div>

                    <div className="text-sm leading-8 text-justify whitespace-pre-line">
                      {buildRenderedBody()}
                    </div>
                    {formFields.extra_clauses && (
                      <p className="text-sm leading-7 mt-3 text-slate-700 whitespace-pre-line">{formFields.extra_clauses}</p>
                    )}

                    <p className="text-sm mt-6">
                      {docLang === 'ar'
                        ? 'وتقبلوا منا، سيدي المدير، فائق عبارات التقدير والاحترام.'
                        : "Veuillez agréer, Monsieur le Directeur, l'expression de nos salutations distinguées."}
                    </p>

                    <div className="mt-10 pt-4 border-t border-slate-200 flex items-end justify-between gap-4">
                      <div className="text-[11px] text-slate-500">
                        <p>{activeCompany.bank_name}</p>
                        <p className="font-mono">RIB: {activeCompany.bank_rib}</p>
                      </div>
                      <div className="text-center min-w-[180px]">
                        <p className="font-extrabold text-xs mb-2">
                          {docLang === 'ar' ? 'المسير القانوني والختم' : 'Le Gérant & Cachet'}
                        </p>
                        {formFields.include_stamp && activeCompany.stamp_base64 ? (
                          <img src={activeCompany.stamp_base64} alt="Stamp" className="w-28 h-20 object-contain mx-auto my-1" />
                        ) : (
                          <div className="h-14" />
                        )}
                        <p className="text-xs font-bold border-t border-slate-300 pt-1">{activeCompany.manager_name}</p>
                      </div>
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* ===================== TAB 4: BILINGUAL PROCEDURES LIBRARY ===================== */}
          {activeTab === 'library' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="font-black text-base text-slate-900">مكتبة الإجراءات والقوالب الجزائرية ({allProcedures.length})</h2>
                    <p className="text-xs text-slate-500">قوالب رسمية ثنائية اللغة تغطي الأقطاب الخمسة + إمكانية بناء قوالبك الخاصة.</p>
                  </div>
                  <button
                    onClick={() => setShowNewTemplate(true)}
                    className="bg-slate-900 hover:bg-emerald-700 text-white text-xs font-extrabold px-4 py-2.5 rounded-xl flex items-center gap-1.5"
                  >
                    <Plus className="w-4 h-4" /> إنشاء قالب مخصص
                  </button>
                </div>

                <div className="relative">
                  <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-3" />
                  <input
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    placeholder="ابحث بالعربية أو الفرنسية: توطين، SWIFT، جمارك، DGI، CNAS، AAPI..."
                    className="w-full border border-slate-300 rounded-xl pr-10 pl-4 py-2.5 text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {PILLARS.map(p => (
                    <button
                      key={p}
                      onClick={() => setSelectedPillar(p)}
                      className={`text-[11px] font-bold px-3 py-1.5 rounded-full border ${selectedPillar === p ? 'bg-emerald-600 text-white border-emerald-600' : 'bg-slate-50 text-slate-700 border-slate-200'}`}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {filteredProcedures.map(proc => (
                  <div key={proc.code} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between gap-3">
                    <div>
                      <span className="text-[10px] font-extrabold bg-emerald-50 text-emerald-800 border border-emerald-200 px-2.5 py-0.5 rounded-full">
                        {proc.pillar}
                      </span>
                      <h3 className="font-black text-sm text-slate-900 mt-2">{proc.title_ar}</h3>
                      {proc.title_fr && <p className="text-[11px] text-slate-500 mt-0.5" dir="ltr">{proc.title_fr}</p>}
                      <p className="text-[11px] text-slate-600 mt-2 bg-slate-50 p-2 rounded-lg">{proc.sop_notes}</p>
                    </div>
                    <div className="flex gap-2">
                      <button onClick={() => selectProcedure(proc, 'ar')} className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold py-2 rounded-xl">
                        إنشاء بالعربية
                      </button>
                      <button onClick={() => selectProcedure(proc, 'fr')} className="flex-1 bg-slate-900 hover:bg-slate-800 text-white text-xs font-extrabold py-2 rounded-xl">
                        Générer en FR
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* ===================== TAB 5: MULTI-COMPANY VAULT ===================== */}
          {activeTab === 'companies' && (
            <div className="space-y-4">
              <div className="bg-white rounded-2xl border border-slate-200 p-4 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-black text-base text-slate-900">خزنة الشركات والهوية البصرية ({companies.length})</h2>
                  <p className="text-xs text-slate-500">أدر عدة شركات (SARL / EURL / SPA) وارفع الشعار والختم ليظهرا تلقائياً في ملفات Word.</p>
                </div>
                <button onClick={addNewCompany} className="bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-extrabold px-4 py-2.5 rounded-xl flex items-center gap-1.5">
                  <Plus className="w-4 h-4" /> إضافة شركة جديدة
                </button>
              </div>

              {/* Company Pills */}
              <div className="flex flex-wrap gap-2">
                {companies.map(c => (
                  <button
                    key={c.id}
                    onClick={() => setActiveCompanyId(c.id)}
                    className={`px-4 py-2 rounded-xl text-xs font-extrabold border ${c.id === activeCompany.id ? 'bg-slate-900 text-emerald-300 border-slate-900' : 'bg-white text-slate-700 border-slate-200'}`}
                  >
                    🏢 {c.legal_name}
                  </button>
                ))}
              </div>

              {/* Active Company Editor */}
              <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div><label className="font-bold text-slate-600">الاسم التجاري (عربي)</label><input value={activeCompany.legal_name} onChange={e => updateActiveCompanyField('legal_name', e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
                  <div><label className="font-bold text-slate-600">Raison Sociale (Français)</label><input value={activeCompany.legal_name_fr || ''} onChange={e => updateActiveCompanyField('legal_name_fr', e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2" dir="ltr" /></div>
                  <div><label className="font-bold text-slate-600">الشكل القانوني</label><input value={activeCompany.legal_form} onChange={e => updateActiveCompanyField('legal_form', e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
                  <div><label className="font-bold text-slate-600">السجل التجاري (RC)</label><input value={activeCompany.rc_number} onChange={e => updateActiveCompanyField('rc_number', e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
                  <div><label className="font-bold text-slate-600">الرقم الجبائي (NIF)</label><input value={activeCompany.nif} onChange={e => updateActiveCompanyField('nif', e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
                  <div><label className="font-bold text-slate-600">الرقم الإحصائي (NIS)</label><input value={activeCompany.nis} onChange={e => updateActiveCompanyField('nis', e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
                  <div><label className="font-bold text-slate-600">رقم المادة (AI)</label><input value={activeCompany.ai} onChange={e => updateActiveCompanyField('ai', e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
                  <div><label className="font-bold text-slate-600">اسم المسير القانوني</label><input value={activeCompany.manager_name} onChange={e => updateActiveCompanyField('manager_name', e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
                  <div><label className="font-bold text-slate-600">العنوان</label><input value={activeCompany.address} onChange={e => updateActiveCompanyField('address', e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
                  <div><label className="font-bold text-slate-600">الولاية</label><input value={activeCompany.wilaya} onChange={e => updateActiveCompanyField('wilaya', e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
                  <div><label className="font-bold text-slate-600">البنك والوكالة</label><input value={activeCompany.bank_name} onChange={e => updateActiveCompanyField('bank_name', e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
                  <div><label className="font-bold text-slate-600">رقم الحساب (RIB)</label><input value={activeCompany.bank_rib} onChange={e => updateActiveCompanyField('bank_rib', e.target.value)} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
                </div>

                {/* Logo & Stamp Upload */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-200">
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-extrabold text-slate-800">شعار الشركة (Logo)</p>
                      <p className="text-[11px] text-slate-500">يُدرج في ترويسة ملفات Word/PDF</p>
                      <label className="inline-block mt-2 cursor-pointer bg-slate-900 text-white px-3 py-1.5 rounded-lg font-bold">
                        رفع الشعار
                        <input type="file" accept="image/*" className="hidden" onChange={e => handleCompanyImageUpload('logo_base64', e)} />
                      </label>
                    </div>
                    {activeCompany.logo_base64 && <img src={activeCompany.logo_base64} alt="Logo" className="w-16 h-16 object-contain bg-white p-1 rounded-lg border" />}
                  </div>
                  <div className="p-3 rounded-xl bg-slate-50 border border-slate-200 flex items-center justify-between gap-3">
                    <div>
                      <p className="font-extrabold text-slate-800">الختم والتوقيع (Cachet)</p>
                      <p className="text-[11px] text-slate-500">صورة PNG شفافة للختم الاختياري</p>
                      <label className="inline-block mt-2 cursor-pointer bg-emerald-700 text-white px-3 py-1.5 rounded-lg font-bold">
                        رفع الختم
                        <input type="file" accept="image/*" className="hidden" onChange={e => handleCompanyImageUpload('stamp_base64', e)} />
                      </label>
                    </div>
                    {activeCompany.stamp_base64 && <img src={activeCompany.stamp_base64} alt="Stamp" className="w-16 h-16 object-contain bg-white p-1 rounded-lg border" />}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* ===================== TAB 6: ADMINISTRATIONS ===================== */}
          {activeTab === 'admins' && (
            <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-3">
              <h2 className="font-black text-base text-slate-900">دليل الإدارات والمنصات الرقمية الجزائرية</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {ALGERIAN_ADMINISTRATIONS.map(adm => (
                  <div key={adm.code} className="p-4 rounded-2xl border border-slate-200 bg-slate-50 flex flex-col justify-between gap-2">
                    <div>
                      <span className="text-[10px] font-extrabold bg-emerald-100 text-emerald-900 px-2.5 py-0.5 rounded-full">{adm.pillar}</span>
                      <h3 className="font-black text-sm text-slate-900 mt-1.5">{adm.name}</h3>
                      <p className="text-slate-600 mt-1">{adm.tasks}</p>
                    </div>
                    <a href={adm.url} target="_blank" rel="noopener noreferrer" className="text-emerald-700 font-extrabold hover:underline flex items-center gap-1">
                      <Globe className="w-3.5 h-3.5" /> فتح البوابة الرسمية ↗
                    </a>
                  </div>
                ))}
              </div>
            </div>
          )}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white border-t border-slate-200 flex justify-around py-2 shadow-xl">
        {navItems.slice(0, 5).map(item => {
          const Icon = item.icon;
          const active = activeTab === item.id;
          return (
            <button key={item.id} onClick={() => setActiveTab(item.id)} className={`flex flex-col items-center gap-0.5 text-[10px] font-extrabold ${active ? 'text-emerald-600' : 'text-slate-500'}`}>
              <Icon className="w-5 h-5" />
              <span>{item.label.split(' ')[0]}</span>
            </button>
          );
        })}
      </nav>

      {/* SETTINGS MODAL */}
      {showSettings && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 space-y-4 shadow-2xl text-xs">
            <div className="flex justify-between items-center">
              <h3 className="font-black text-base">⚙️ ربط الخادم الخلفي والسحابة</h3>
              <button onClick={() => setShowSettings(false)} className="font-bold text-slate-400 text-lg">✕</button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="font-extrabold text-slate-700">رابط خادم Python FastAPI (على Render)</label>
                <input value={settingsForm.backendUrl} onChange={e => setSettingsForm({ ...settingsForm, backendUrl: e.target.value })} placeholder="https://dz-adminflow-api.onrender.com" className="mt-1 w-full border rounded-xl px-3 py-2.5" dir="ltr" />
                <p className="text-[11px] text-slate-500 mt-0.5">يُفعّل التوليد الأصلي لملفات .docx بالختم والشعار والمسح متعدد الملفات.</p>
              </div>
              <div>
                <label className="font-extrabold text-slate-700">مفتاح Gemini API (احتياطي مباشر أو يُمرر للخادم)</label>
                <input type="password" value={settingsForm.geminiKey} onChange={e => setSettingsForm({ ...settingsForm, geminiKey: e.target.value })} placeholder="AIzaSy..." className="mt-1 w-full border rounded-xl px-3 py-2.5" dir="ltr" />
              </div>
              <hr />
              <div>
                <label className="font-extrabold text-slate-700">Supabase Project URL (للمزامنة السحابية)</label>
                <input value={settingsForm.sbUrl} onChange={e => setSettingsForm({ ...settingsForm, sbUrl: e.target.value })} placeholder="https://xxxx.supabase.co" className="mt-1 w-full border rounded-xl px-3 py-2.5" dir="ltr" />
              </div>
              <div>
                <label className="font-extrabold text-slate-700">Supabase Anon Key</label>
                <input type="password" value={settingsForm.sbKey} onChange={e => setSettingsForm({ ...settingsForm, sbKey: e.target.value })} placeholder="eyJhbGciOi..." className="mt-1 w-full border rounded-xl px-3 py-2.5" dir="ltr" />
              </div>
            </div>
            <div className="flex gap-2">
              <button onClick={saveCloudSettings} className="flex-1 bg-emerald-600 text-white font-extrabold py-2.5 rounded-xl">حفظ وتفعيل</button>
              <button onClick={() => setShowSettings(false)} className="bg-slate-100 text-slate-700 font-bold px-4 py-2.5 rounded-xl">إلغاء</button>
            </div>
          </div>
        </div>
      )}

      {/* NEW DOSSIER MODAL */}
      {showNewDossier && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-md w-full p-5 space-y-3 shadow-2xl text-xs">
            <h3 className="font-black text-base">📁 إنشاء ملف عملية اقتصادية جديد</h3>
            <div>
              <label className="font-bold">عنوان العملية</label>
              <input value={newDossierForm.title} onChange={e => setNewDossierForm({ ...newDossierForm, title: e.target.value })} placeholder="مثال: تصدير شحنة تمور دقلة نور" className="mt-1 w-full border rounded-xl px-3 py-2" />
            </div>
            <div>
              <label className="font-bold">نوع الملف</label>
              <select value={newDossierForm.type} onChange={e => setNewDossierForm({ ...newDossierForm, type: e.target.value })} className="mt-1 w-full border rounded-xl px-3 py-2">
                {DOSSIER_TEMPLATES.map(t => <option key={t.type} value={t.type}>{t.label}</option>)}
              </select>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="font-bold">المورد / العميل</label><input value={newDossierForm.counterparty} onChange={e => setNewDossierForm({ ...newDossierForm, counterparty: e.target.value })} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
              <div><label className="font-bold">المبلغ</label><input type="number" value={newDossierForm.amount} onChange={e => setNewDossierForm({ ...newDossierForm, amount: e.target.value })} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
              <div><label className="font-bold">العملة</label><select value={newDossierForm.currency} onChange={e => setNewDossierForm({ ...newDossierForm, currency: e.target.value })} className="mt-1 w-full border rounded-xl px-3 py-2"><option>USD</option><option>EUR</option><option>DZD</option></select></div>
              <div><label className="font-bold">Code SH</label><input value={newDossierForm.hs_code} onChange={e => setNewDossierForm({ ...newDossierForm, hs_code: e.target.value })} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
            </div>
            <div className="flex gap-2 pt-2">
              <button onClick={createDossier} className="flex-1 bg-emerald-600 text-white font-extrabold py-2.5 rounded-xl">إنشاء الملف</button>
              <button onClick={() => setShowNewDossier(false)} className="bg-slate-100 px-4 py-2.5 rounded-xl font-bold">إلغاء</button>
            </div>
          </div>
        </div>
      )}

      {/* NEW CUSTOM TEMPLATE MODAL */}
      {showNewTemplate && (
        <div className="fixed inset-0 z-50 bg-slate-950/70 flex items-center justify-center p-4">
          <div className="bg-white rounded-3xl max-w-lg w-full p-5 space-y-3 shadow-2xl text-xs">
            <h3 className="font-black text-base">✨ بناء قالب وثيقة مخصص</h3>
            <div><label className="font-bold">اسم القالب</label><input value={newTplForm.title_ar} onChange={e => setNewTplForm({ ...newTplForm, title_ar: e.target.value })} placeholder="مثال: طلب إعفاء جمركي للمواد الأولية" className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
            <div className="grid grid-cols-2 gap-2">
              <div><label className="font-bold">القطب الإداري</label><select value={newTplForm.pillar} onChange={e => setNewTplForm({ ...newTplForm, pillar: e.target.value })} className="mt-1 w-full border rounded-xl px-3 py-2">{PILLARS.slice(1).map(p => <option key={p}>{p}</option>)}</select></div>
              <div><label className="font-bold">الجهة المستقبلة الافتراضية</label><input value={newTplForm.default_recipient_ar} onChange={e => setNewTplForm({ ...newTplForm, default_recipient_ar: e.target.value })} className="mt-1 w-full border rounded-xl px-3 py-2" /></div>
            </div>
            <div>
              <label className="font-bold">نص القالب (استخدم المتغيرات: {'{legal_name} {nif} {rc_number} {doc_ref} {amount_fmt} {amount_words} {subject}'})</label>
              <textarea rows="4" value={newTplForm.body_ar} onChange={e => setNewTplForm({ ...newTplForm, body_ar: e.target.value })} className="mt-1 w-full border rounded-xl px-3 py-2" />
            </div>
            <div className="flex gap-2 pt-1">
              <button onClick={createCustomTemplate} className="flex-1 bg-emerald-600 text-white font-extrabold py-2.5 rounded-xl">حفظ القالب</button>
              <button onClick={() => setShowNewTemplate(false)} className="bg-slate-100 px-4 py-2.5 rounded-xl font-bold">إلغاء</button>
            </div>
          </div>
        </div>
      )}

      {/* TOAST */}
      {toast && (
        <div className="fixed top-16 left-1/2 -translate-x-1/2 z-50 bg-slate-900 text-white text-xs font-extrabold px-4 py-3 rounded-2xl shadow-2xl border border-emerald-500/40">
          {toast}
        </div>
      )}
    </div>
  );
}
