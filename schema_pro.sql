-- ==============================================================================
-- DZ AdminFlow Pro v2.0 — Enterprise PostgreSQL Schema (Supabase)
-- ==============================================================================
CREATE EXTENSION IF NOT EXISTS "uuid-ossp";

-- 1. Multi-Company Vault (Supports SARL, EURL, SPA, SNC, Auto-Entrepreneur)
CREATE TABLE IF NOT EXISTS companies (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    legal_name TEXT NOT NULL,
    legal_name_fr TEXT,
    legal_form TEXT DEFAULT 'SARL',
    capital_dzd NUMERIC DEFAULT 100000,
    rc_number TEXT,
    activity_codes TEXT[],
    nif TEXT,
    nis TEXT,
    ai TEXT,
    manager_name TEXT,
    manager_role TEXT DEFAULT 'المسير القانوني / Gérant',
    address TEXT,
    wilaya TEXT DEFAULT 'المسيلة',
    phone TEXT,
    email TEXT,
    bank_name TEXT,
    bank_agency TEXT,
    bank_rib TEXT,
    swift_code TEXT,
    logo_base64 TEXT,
    stamp_base64 TEXT,
    is_default BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 2. Economic Dossiers (Import, Export, Bank Credit, Tenders, Tax Regularization)
CREATE TABLE IF NOT EXISTS dossiers (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    reference_code TEXT NOT NULL,
    title TEXT NOT NULL,
    dossier_type TEXT NOT NULL, -- 'import' | 'export' | 'bank_credit' | 'tender' | 'tax_social'
    status TEXT DEFAULT 'in_progress', -- 'draft' | 'in_progress' | 'audit_warning' | 'ready' | 'archived'
    counterparty_name TEXT,
    total_amount NUMERIC DEFAULT 0,
    currency TEXT DEFAULT 'DZD',
    hs_code TEXT,
    payment_terms TEXT, -- e.g., 'D/P at sight', 'L/C', 'Remise Documentaire', 'Virement'
    checklist_json JSONB DEFAULT '[]'::jsonb,
    audit_findings_json JSONB DEFAULT '[]'::jsonb,
    notes TEXT,
    created_at TIMESTAMPTZ DEFAULT NOW(),
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 3. Company Compliance & Dossier Documents
CREATE TABLE IF NOT EXISTS company_documents (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    dossier_id UUID REFERENCES dossiers(id) ON DELETE SET NULL,
    doc_type TEXT NOT NULL,
    doc_name TEXT NOT NULL,
    category TEXT DEFAULT 'periodic', -- 'foundational' | 'periodic' | 'operational'
    issue_date DATE,
    expiry_date DATE,
    status TEXT DEFAULT 'valid', -- 'valid' | 'warning' | 'expired'
    file_path TEXT,
    extracted_json JSONB DEFAULT '{}'::jsonb,
    updated_at TIMESTAMPTZ DEFAULT NOW()
);

-- 4. Algerian Administrations (5 Functional Pillars)
CREATE TABLE IF NOT EXISTS administrations (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code TEXT UNIQUE NOT NULL,
    name_ar TEXT NOT NULL,
    name_fr TEXT NOT NULL,
    pillar TEXT NOT NULL,
    portal_url TEXT,
    description_ar TEXT
);

-- 5. Dynamic Procedure Templates (Built-in + User Custom Templates)
CREATE TABLE IF NOT EXISTS custom_templates (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    code TEXT UNIQUE NOT NULL,
    pillar TEXT NOT NULL,
    title_ar TEXT NOT NULL,
    title_fr TEXT,
    language TEXT DEFAULT 'ar', -- 'ar' | 'fr'
    default_recipient TEXT,
    body_template TEXT NOT NULL, -- Supports {{company_name}}, {{nif}}, {{rc}}, {{ref}}, {{amount}}, {{amount_words}}, {{counterparty}}, {{subject}}
    required_docs JSONB DEFAULT '[]'::jsonb,
    sop_notes TEXT,
    is_custom BOOLEAN DEFAULT TRUE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 6. Generated Transactions & Official Documents Archive
CREATE TABLE IF NOT EXISTS transactions (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    dossier_id UUID REFERENCES dossiers(id) ON DELETE SET NULL,
    template_code TEXT NOT NULL,
    template_title TEXT NOT NULL,
    language TEXT DEFAULT 'ar',
    reference_code TEXT NOT NULL,
    status TEXT DEFAULT 'completed',
    merged_data_json JSONB DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- 7. Compliance Alerts Calendar
CREATE TABLE IF NOT EXISTS compliance_alerts (
    id UUID PRIMARY KEY DEFAULT uuid_generate_v4(),
    company_id UUID REFERENCES companies(id) ON DELETE CASCADE,
    title TEXT NOT NULL,
    pillar TEXT NOT NULL,
    due_date DATE NOT NULL,
    recurrence TEXT DEFAULT 'monthly', -- 'monthly' | 'quarterly' | 'annual' | 'once'
    is_resolved BOOLEAN DEFAULT FALSE,
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Enable RLS with permissive personal-workspace policy (upgradeable to auth.uid() for multi-tenant SaaS)
DO $$
DECLARE
    tbl TEXT;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['companies','dossiers','company_documents','administrations','custom_templates','transactions','compliance_alerts']
    LOOP
        EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY;', tbl);
        EXECUTE format('DROP POLICY IF EXISTS "allow_all_%I" ON %I;', tbl, tbl);
        EXECUTE format('CREATE POLICY "allow_all_%I" ON %I FOR ALL USING (true) WITH CHECK (true);', tbl, tbl);
    END LOOP;
END $$;

-- Seed Algerian Administrations
INSERT INTO administrations (code, name_ar, name_fr, pillar, portal_url, description_ar) VALUES
('CNRC', 'المركز الوطني للسجل التجاري', 'CNRC - Sidjilcom', 'القطب القانوني والتأسيسي', 'https://sidjilcom.cnrc.dz', 'استخراج وتعديل السجل التجاري الإلكتروني وإيداع الحسابات الاجتماعية وBOAL.'),
('DGI', 'المديرية العامة للضرائب (جبايتك)', 'DGI - Jibaya''tic', 'القطب الجبائي وشبه الجبائي', 'https://jibayatic.mfdgi.gov.dz', 'تصريح G50 الشهري، مستخرج الضرائب، الميزانية الجبائية، والرقم الجبائي NIF.'),
('CNAS', 'الصندوق الوطني للتأمينات الاجتماعية', 'CNAS - Teledeclaration', 'القطب الجبائي وشبه الجبائي', 'https://teledeclaration.cnas.dz', 'التصريح بالعمال الأجراء، الاشتراكات الشهرية، وشهادة التحيين.'),
('CASNOS', 'الضمان الاجتماعي لغير الأجراء', 'CASNOS - Damancom', 'القطب الجبائي وشبه الجبائي', 'https://damancom.casnos.dz', 'التصريح السنوي بالمداخيل ودفع اشتراكات المسيرين قبل 30 جوان.'),
('BANKS', 'البنوك التجارية وبنك الجزائر', 'Domiciliation & SWIFT', 'القطب المالي والبنكي', 'https://www.bank-of-algeria.dz', 'التوطين البنكي للاستيراد والتصدير، التحويلات SWIFT، وتوطين عائدات التصدير.'),
('TRADE', 'وزارة التجارة وترقية الصادرات', 'Ministère du Commerce / PREDOM', 'القطب التجاري والجمركي', 'https://www.commerce.gov.dz', 'التوطين القبلي PREDOM، رخص التصدير، وشهادات احترام الشروط.'),
('DOUANE', 'المديرية العامة للجمارك (ALCES)', 'Douanes Algériennes - ALCES', 'القطب التجاري والجمركي', 'https://alces.douane.gov.dz', 'التصريح الجمركي D10، التعريفة الجمركية Code SH، ورفع البضائع.'),
('CACI', 'الغرفة الجزائرية للتجارة والصناعة', 'CACI', 'القطب التجاري والجمركي', 'https://www.caci.dz', 'شهادات المنشأ EUR1 وCO، والمصادقة على الفواتير التجارية للتصدير.'),
('AAPI', 'الوكالة الجزائرية لترقية الاستثمار', 'AAPI', 'قطب الاستثمار والتمويل', 'https://aapi.dz', 'تسجيل المشاريع الاستثمارية والاستفادة من المزايا الجبائية والجمركية.'),
('NESDA', 'الوكالة الوطنية لدعم وتنمية المقاولاتية', 'NESDA (ex-ANADE)', 'قطب الاستثمار والتمويل', 'https://www.nesda.dz', 'مرافقة وتمويل المشاريع المصغرة ودراسات الجدوى التقنية والاقتصادية.')
ON CONFLICT (code) DO NOTHING;
