from typing import Any, Dict, List, Optional
from pydantic import BaseModel, Field

class CompanyProfile(BaseModel):
    legal_name: str
    legal_name_fr: Optional[str] = ""
    legal_form: str = "SARL"
    capital_dzd: Optional[float] = 100000
    rc_number: str = ""
    activity_codes: List[str] = Field(default_factory=list)
    nif: str = ""
    nis: str = ""
    ai: str = ""
    manager_name: str = ""
    manager_role: str = "المسير القانوني"
    address: str = ""
    wilaya: str = "الجزائر"
    phone: Optional[str] = ""
    email: Optional[str] = ""
    bank_name: str = ""
    bank_agency: Optional[str] = ""
    bank_rib: str = ""
    swift_code: Optional[str] = ""
    logo_base64: Optional[str] = None
    stamp_base64: Optional[str] = None

class GenerateDocxRequest(BaseModel):
    company: CompanyProfile
    template_code: str
    template_title: str
    language: str = "ar"  # 'ar' | 'fr'
    recipient: str
    doc_ref: str = "---"
    doc_date: str = ""
    counterparty: str = "---"
    amount: float = 0.0
    currency: str = "DZD"
    amount_words: Optional[str] = ""
    hs_code: Optional[str] = ""
    payment_terms: Optional[str] = ""
    subject: str = ""
    custom_body: Optional[str] = None
    extra_clauses: Optional[str] = ""
    include_stamp: bool = True

class OcrFilePayload(BaseModel):
    filename: str
    mime_type: str
    data_base64: str

class MultiOcrAuditRequest(BaseModel):
    files: List[OcrFilePayload]
    company: Optional[CompanyProfile] = None
    procedure_code: str = "bank_engagement"
    gemini_api_key_override: Optional[str] = None
