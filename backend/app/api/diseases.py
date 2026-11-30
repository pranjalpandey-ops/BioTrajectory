"""
BioTrajectory On-Demand Live Disease Library & Surveillance API
Fetches live, medically verified data on-demand from documented public medical data sources:
1. U.S. National Library of Medicine (NIH / MedlinePlus Web Service)
   - Docs: https://medlineplus.gov/xml.html & https://wsearch.nlm.nih.gov/ws/
2. World Health Organization (WHO) Global Health Observatory (GHO) OData API
   - Docs: https://www.who.int/data/gho/info/gho-odata-api

Transient execution in memory only - no persistent storage or application-level result caching.
"""

import html
import logging
import re
import xml.etree.ElementTree as ET
from typing import Any, Dict, List, Optional

import httpx
from fastapi import APIRouter, HTTPException, Query, status

logger = logging.getLogger("biotrajectory.diseases")

router = APIRouter(prefix="/api/diseases", tags=["Disease Library"])

NLM_SEARCH_URL = "https://wsearch.nlm.nih.gov/ws/query"
WHO_GHO_BASE_URL = "https://ghoapi.azureedge.net/api"
USER_AGENT = "BioTrajectory-Healthcare-Intelligence/1.0 (+https://biotrajectory.com; clinical-explorer@biotrajectory.com)"

# Map of common conditions to verified WHO GHO indicator codes
WHO_INDICATOR_MAPPINGS: Dict[str, List[Dict[str, str]]] = {
    "malaria": [
        {"code": "MALARIA_EST_CASES", "title": "Estimated Malaria Cases", "metric": "Estimated Cases"},
        {"code": "MALARIA_CONF_CASES", "title": "Reported Confirmed Malaria Cases", "metric": "Reported Cases"},
    ],
    "tuberculosis": [
        {"code": "TB_e_inc_num", "title": "Incidence of Tuberculosis (Estimated Number)", "metric": "Estimated Cases"},
        {"code": "MDG_0000000017", "title": "Tuberculosis Prevalence Rate per 100,000", "metric": "Prevalence Rate"},
    ],
    "hiv": [
        {"code": "HIV_0000000001", "title": "Estimated Number of People Living with HIV", "metric": "Prevalence"},
    ],
    "aids": [
        {"code": "HIV_0000000001", "title": "Estimated Number of People Living with HIV/AIDS", "metric": "Prevalence"},
    ],
    "dengue": [
        {"code": "WHS3_40", "title": "Arboviral & Dengue Surveillance Observations", "metric": "Reported Cases"},
    ],
    "hypertension": [
        {"code": "NCD_HYP_PREVALENCE_A", "title": "Prevalence of Hypertension among Adults (Age-standardized)", "metric": "Prevalence Rate"},
    ],
    "diabetes": [
        {"code": "NCD_GLUC_04", "title": "Prevalence of Raised Fasting Blood Glucose", "metric": "Prevalence Rate"},
    ],
    "measles": [
        {"code": "WHS3_49", "title": "Measles Reported Cases", "metric": "Reported Cases"},
    ],
    "cholera": [
        {"code": "WHS3_41", "title": "Cholera Reported Cases", "metric": "Reported Cases"},
    ],
}

COUNTRY_ISO_MAPPINGS: Dict[str, str] = {
    "india": "IND",
    "ind": "IND",
    "united states": "USA",
    "usa": "USA",
    "us": "USA",
    "united kingdom": "GBR",
    "uk": "GBR",
    "brazil": "BRA",
    "south africa": "ZAF",
    "kenya": "KEN",
}


def clean_html_spans(raw_text: Optional[str]) -> str:
    """Strip search highlight span tags, any HTML formatting tags, and unescape entities."""
    if not raw_text:
        return ""
    cleaned = re.sub(r"<[^>]+>", "", raw_text)
    cleaned = html.unescape(cleaned)
    return cleaned.strip()


def strip_all_tags(raw_html: str) -> str:
    """Convert HTML paragraphs and lists into plain textual representations."""
    if not raw_html:
        return ""
    s = re.sub(r"<li[^>]*>", "\n• ", raw_html)
    s = re.sub(r"</(p|div|ul|li|h1|h2|h3|h4)>", "\n", s)
    s = re.sub(r"<br\s*/?>", "\n", s)
    s = re.sub(r"<[^>]+>", "", s)
    s = html.unescape(s)
    lines = [line.strip() for line in s.split("\n") if line.strip()]
    return "\n".join(lines).strip()


def extract_bullet_points(raw_html: str) -> List[str]:
    """Extract individual bullet items from <li> tags or distinct lines."""
    if not raw_html:
        return []
    items = re.findall(r"<li[^>]*>(.*?)</li>", raw_html, re.DOTALL)
    if items:
        bullets = []
        for it in items:
            cleaned = strip_all_tags(it)
            cleaned = re.sub(r"^[•\-\*\s]+", "", cleaned).strip()
            if cleaned:
                bullets.append(cleaned)
        return bullets

    text = strip_all_tags(raw_html)
    lines = [l.strip() for l in text.split("\n") if l.strip()]
    return [re.sub(r"^[•\-\*\s]+", "", l).strip() for l in lines if l]


def parse_medline_full_summary(full_summary_html: str, disease_title: str) -> Dict[str, Any]:
    """
    Parse MedlinePlus FullSummary into the 8 clinical sections of BioTrajectory.
    Sections are extracted strictly from source content. If the source does not provide
    a section, it is returned as None or an empty list with is_available marked False.
    Never invents or infers clinical facts.
    """
    clean_summary = clean_html_spans(full_summary_html)
    
    # Split text by section questions (e.g., "What is ...?", "What causes ...?")
    parts = re.split(r"([A-Z][A-Za-z0-9\s,\-\(\)\'\"]+\?)", clean_summary)
    sections: Dict[str, List[str]] = {}
    current_heading = "intro"
    
    for part in parts:
        p = part.strip()
        if not p:
            continue
        if p.endswith("?"):
            current_heading = p
            sections[current_heading] = []
        else:
            if current_heading not in sections:
                sections[current_heading] = []
            sections[current_heading].append(p)

    def find_content_by_keywords(*keywords: str) -> str:
        for heading, chunks in sections.items():
            h_lower = heading.lower()
            if any(k.lower() in h_lower for k in keywords):
                return " ".join(chunks)
        return ""

    # 1. What is it?
    what_is_raw = find_content_by_keywords("what is", "what are", "overview")
    if not what_is_raw and "intro" in sections:
        what_is_raw = " ".join(sections["intro"])
    what_is_it = strip_all_tags(what_is_raw) if what_is_raw else None

    # 2. Why does it happen (Causes / Triggers)?
    causes_raw = find_content_by_keywords("what causes", "causes", "why does")
    why_does_it_happen = extract_bullet_points(causes_raw) if causes_raw else []

    # 3. Signs & Symptoms
    symptoms_raw = find_content_by_keywords("symptoms", "signs", "what are the symptoms")
    signs_you_may_notice = extract_bullet_points(symptoms_raw) if symptoms_raw else []

    # 4. How does it spread? (Applicable primarily to infectious diseases)
    spread_raw = find_content_by_keywords("how does", "spread", "transmission", "how is it transmitted")
    how_does_it_spread = strip_all_tags(spread_raw) if spread_raw else None

    # 5. Who is at risk?
    risk_raw = find_content_by_keywords("who is at risk", "risk", "who is more likely")
    who_is_at_risk = extract_bullet_points(risk_raw) if risk_raw else []

    # 6. How can you reduce the risk / Prevention & Treatments?
    prevention_raw = find_content_by_keywords("prevent", "prevention", "treatments", "treatment", "how is it prevented")
    how_to_reduce_risk = extract_bullet_points(prevention_raw) if prevention_raw else []

    # 7. When should you visit a doctor?
    doctor_raw = find_content_by_keywords("when should you", "doctor", "medical care", "emergency", "seek care")
    when_to_see_doctor = extract_bullet_points(doctor_raw) if doctor_raw else []

    # 8. How common is it (Prevalence)?
    common_raw = find_content_by_keywords("how common", "prevalence", "incidence", "statistics")
    how_common_is_it = strip_all_tags(common_raw) if common_raw else None

    # Detect reliable sources cited in summary footer
    reliable_sources = ["U.S. National Library of Medicine (NIH)"]
    if "Centers for Disease Control and Prevention" in clean_summary:
        reliable_sources.append("Centers for Disease Control and Prevention (CDC)")
    if "World Health Organization" in clean_summary:
        reliable_sources.append("World Health Organization (WHO)")
    if "National Institutes of Health" in clean_summary and "National Institutes of Health (NIH)" not in reliable_sources:
        reliable_sources.append("National Institutes of Health (NIH)")

    # Build availability map
    is_available = {
        "whatIsIt": bool(what_is_it),
        "whyDoesItHappen": bool(why_does_it_happen),
        "signsYouMayNotice": bool(signs_you_may_notice),
        "howDoesItSpread": bool(how_does_it_spread),
        "whoIsAtRisk": bool(who_is_at_risk),
        "howToReduceRisk": bool(how_to_reduce_risk),
        "whenToSeeDoctor": bool(when_to_see_doctor),
        "howCommonIsIt": bool(how_common_is_it),
    }

    return {
        "whatIsIt": what_is_it or "Information not provided by the medical source.",
        "whyDoesItHappen": why_does_it_happen,
        "signsYouMayNotice": signs_you_may_notice,
        "howDoesItSpread": how_does_it_spread or "Transmission details not applicable or not provided by the medical source.",
        "whoIsAtRisk": who_is_at_risk,
        "howToReduceRisk": how_to_reduce_risk,
        "whenToSeeDoctor": when_to_see_doctor,
        "howCommonIsIt": how_common_is_it or "Prevalence statistics not provided by the medical source for this topic.",
        "reliableSources": reliable_sources,
        "isAvailable": is_available,
    }


def derive_slug_from_url(url: str) -> str:
    """Extract URL slug identifier from MedlinePlus URL, e.g. 'https://medlineplus.gov/asthma.html' -> 'asthma'."""
    match = re.search(r"/([^/]+)\.html$", url)
    if match:
        return match.group(1).lower()
    return re.sub(r"[^a-zA-Z0-9]+", "-", url.lower()).strip("-")


# ---------------------------------------------------------------------------
# DEFAULT NORMAL & PREVALENT CONDITIONS (For explore page before searching)
# ---------------------------------------------------------------------------

DEFAULT_NORMAL_DISEASES: List[Dict[str, Any]] = [
    {
        "id": "asthma",
        "name": "Asthma",
        "medicalName": "Bronchial Asthma",
        "categoryGroup": "Respiratory & Lungs",
        "subCategory": "Chronic Respiratory Conditions",
        "groupNames": ["Respiratory & Lungs", "Chronic Respiratory Conditions"],
        "shortDescription": "A chronic condition that affects your airways, making breathing difficult with wheezing, coughing, and shortness of breath.",
        "snippet": "Asthma is a chronic disease of the airways that causes wheezing, chest tightness, shortness of breath, and coughing.",
        "url": "https://medlineplus.gov/asthma.html",
        "isSymptom": False,
        "is_available": True,
    },
    {
        "id": "diabetes",
        "name": "Diabetes",
        "medicalName": "Diabetes Mellitus",
        "categoryGroup": "Endocrine & Hormones",
        "subCategory": "Metabolic Conditions",
        "groupNames": ["Endocrine & Hormones", "Metabolic Conditions"],
        "shortDescription": "A metabolic disease where blood glucose (blood sugar) levels are too high, affecting energy regulation throughout the body.",
        "snippet": "Diabetes is a disease in which your blood glucose, or blood sugar, levels are too high.",
        "url": "https://medlineplus.gov/diabetes.html",
        "isSymptom": False,
        "is_available": True,
    },
    {
        "id": "hypertension",
        "name": "High Blood Pressure",
        "medicalName": "Hypertension",
        "categoryGroup": "Cardiovascular & Heart",
        "subCategory": "Vascular Conditions",
        "groupNames": ["Cardiovascular & Heart", "Vascular Conditions"],
        "shortDescription": "A common cardiovascular condition where the long-term force of blood against artery walls is high enough that it may cause health problems.",
        "snippet": "High blood pressure (hypertension) is a common condition in which the long-term force of blood against artery walls is elevated.",
        "url": "https://medlineplus.gov/highbloodpressure.html",
        "isSymptom": False,
        "is_available": True,
    },
    {
        "id": "dengue",
        "name": "Dengue",
        "medicalName": "Dengue Fever (Breakbone Fever)",
        "categoryGroup": "Infectious & Tropical",
        "subCategory": "Mosquito-Borne Viral Infections",
        "groupNames": ["Infectious & Tropical", "Mosquito-Borne Viral Infections"],
        "shortDescription": "A mosquito-borne tropical viral infection causing high fever, severe headache, retro-orbital eye pain, and joint and muscle pain.",
        "snippet": "Dengue is a viral infection transmitted to humans through the bites of infected female mosquitoes.",
        "url": "https://medlineplus.gov/dengue.html",
        "isSymptom": False,
        "is_available": True,
    },
    {
        "id": "malaria",
        "name": "Malaria",
        "medicalName": "Plasmodium Parasitic Infection",
        "categoryGroup": "Infectious & Tropical",
        "subCategory": "Parasitic Diseases",
        "groupNames": ["Infectious & Tropical", "Parasitic Diseases"],
        "shortDescription": "A serious, life-threatening parasitic disease transmitted to people through the bites of infected female Anopheles mosquitoes.",
        "snippet": "Malaria is a serious and sometimes fatal disease caused by a parasite that commonly infects mosquitoes which feed on humans.",
        "url": "https://medlineplus.gov/malaria.html",
        "isSymptom": False,
        "is_available": True,
    },
    {
        "id": "migraine",
        "name": "Migraine",
        "medicalName": "Migraine Headache",
        "categoryGroup": "Neurology & Brain",
        "subCategory": "Neurological Disorders",
        "groupNames": ["Neurology & Brain", "Neurological Disorders"],
        "shortDescription": "A recurring neurological disorder characterized by intense, debilitating throbbing headache pain, sensory sensitivity, and nausea.",
        "snippet": "A migraine is a type of headache that causes intense pulsing or throbbing pain, usually on one side of the head.",
        "url": "https://medlineplus.gov/migraine.html",
        "isSymptom": False,
        "is_available": True,
    },
    {
        "id": "pneumonia",
        "name": "Pneumonia",
        "medicalName": "Pulmonary Infection",
        "categoryGroup": "Respiratory & Lungs",
        "subCategory": "Lower Respiratory Infections",
        "groupNames": ["Respiratory & Lungs", "Lower Respiratory Infections"],
        "shortDescription": "An inflammatory infection in one or both lungs that causes pulmonary air sacs (alveoli) to fill with fluid or purulent material.",
        "snippet": "Pneumonia is an infection in one or both lungs that causes air sacs to fill with fluid or pus.",
        "url": "https://medlineplus.gov/pneumonia.html",
        "isSymptom": False,
        "is_available": True,
    },
    {
        "id": "allergy",
        "name": "Allergy",
        "medicalName": "Allergic Hypersensitivity",
        "categoryGroup": "Common Illnesses",
        "subCategory": "Immune Response",
        "groupNames": ["Common Illnesses", "Immune Response"],
        "shortDescription": "When your immune system reacts abnormally to a typically harmless environmental substance such as pollen, dander, or foods.",
        "snippet": "Allergies are your body's immune reaction to a substance that it perceives as an external invader.",
        "url": "https://medlineplus.gov/allergy.html",
        "isSymptom": False,
        "is_available": True,
    },
    {
        "id": "tuberculosis",
        "name": "Tuberculosis",
        "medicalName": "Mycobacterium Tuberculosis Infection",
        "categoryGroup": "Infectious & Tropical",
        "subCategory": "Bacterial Infections",
        "groupNames": ["Infectious & Tropical", "Bacterial Infections"],
        "shortDescription": "A contagious bacterial infection caused by Mycobacterium tuberculosis that primarily affects the pulmonary respiratory system.",
        "snippet": "Tuberculosis (TB) is a disease caused by germs that are spread from person to person through microscopic respiratory droplets.",
        "url": "https://medlineplus.gov/tuberculosis.html",
        "isSymptom": False,
        "is_available": True,
    },
    {
        "id": "commoncold",
        "name": "Common Cold",
        "medicalName": "Acute Viral Rhinitis",
        "categoryGroup": "Common Illnesses",
        "subCategory": "Upper Respiratory Infections",
        "groupNames": ["Common Illnesses", "Upper Respiratory Infections"],
        "shortDescription": "A frequent viral infection of the upper respiratory tract involving nasal congestion, rhinorrhea, sneezing, and sore throat.",
        "snippet": "The common cold is a viral infection of your nose and throat that usually resolves within a week to ten days.",
        "url": "https://medlineplus.gov/commoncold.html",
        "isSymptom": False,
        "is_available": True,
    },
    {
        "id": "hepatitis",
        "name": "Hepatitis",
        "medicalName": "Hepatic Inflammation",
        "categoryGroup": "Digestive & Liver",
        "subCategory": "Liver Conditions",
        "groupNames": ["Digestive & Liver", "Liver Conditions"],
        "shortDescription": "Inflammation of liver tissue commonly resulting from viral hepatitis strains (A, B, C), metabolic factors, or toxins.",
        "snippet": "Hepatitis is an inflammation of the liver that can cause a range of systemic health problems.",
        "url": "https://medlineplus.gov/hepatitis.html",
        "isSymptom": False,
        "is_available": True,
    },
    {
        "id": "heartdiseases",
        "name": "Heart Disease",
        "medicalName": "Cardiovascular Disease",
        "categoryGroup": "Cardiovascular & Heart",
        "subCategory": "Coronary & Cardiac Conditions",
        "groupNames": ["Cardiovascular & Heart", "Coronary & Cardiac Conditions"],
        "shortDescription": "A broad spectrum of conditions affecting cardiac structure and blood vessels, including coronary artery disease and arrhythmias.",
        "snippet": "Heart disease is an umbrella term for multiple conditions that affect cardiac structure, rhythm, and function.",
        "url": "https://medlineplus.gov/heartdiseases.html",
        "isSymptom": False,
        "is_available": True,
    },
]


# ---------------------------------------------------------------------------
# LIVE SEARCH & CATALOG ENDPOINT
# ---------------------------------------------------------------------------

@router.get("", response_model=Dict[str, Any])
async def search_diseases(
    search: Optional[str] = Query(None, description="Search term for disease, condition, symptom, or pathogen"),
    category: Optional[str] = Query(None, description="Primary category group filter"),
    retmax: int = Query(25, ge=1, le=50, description="Maximum number of live results to return"),
):
    """
    Search for diseases and health conditions on-demand against NIH MedlinePlus Web Service.
    When search is empty, returns curated prevalent normal medical conditions.
    Never caches to persistent storage.
    """
    search_term = (search if isinstance(search, str) else "").strip()
    category_filter = (category if isinstance(category, str) else None)
    max_results = retmax if isinstance(retmax, int) else 25

    # Empty search query: Return prevalent normal conditions so user sees normal diseases even if not searched
    if not search_term:
        filtered = DEFAULT_NORMAL_DISEASES
        if category_filter and category_filter != "All Conditions":
            cf_lower = category_filter.lower()
            filtered = [
                d for d in DEFAULT_NORMAL_DISEASES
                if d.get("categoryGroup", "").lower() == cf_lower
                or (isinstance(d.get("groupNames"), list) and any(g.lower() == cf_lower for g in d["groupNames"]))
            ]

        # Dynamically build category list from default normal diseases
        cats = ["All Conditions"]
        for d in DEFAULT_NORMAL_DISEASES:
            cg = d.get("categoryGroup")
            if cg and cg not in cats:
                cats.append(cg)

        return {
            "source": "U.S. National Library of Medicine (NIH / MedlinePlus)",
            "source_url": "https://medlineplus.gov",
            "search_query": "",
            "total": len(DEFAULT_NORMAL_DISEASES),
            "filtered_count": len(filtered),
            "primary_categories": cats,
            "sub_categories": ["All"],
            "diseases": filtered,
            "message": "Displaying prevalent common conditions.",
        }

    url = f"{NLM_SEARCH_URL}?db=healthTopics&term={httpx.URL(search_term)}&retmax={max_results}"

    try:
        async with httpx.AsyncClient(timeout=10.0, headers={"User-Agent": USER_AGENT}) as client:
            resp = await client.get(url)
            if resp.status_code != 200:
                logger.error("MedlinePlus search responded with status %d: %s", resp.status_code, resp.text[:200])
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Live medical data source returned status {resp.status_code}. Please try again.",
                )
            xml_content = resp.content
    except httpx.RequestError as exc:
        logger.error("Failed to connect to MedlinePlus search: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Unable to reach the live medical library (NLM MedlinePlus). Please check network connection and retry.",
        )

    try:
        root = ET.fromstring(xml_content)
    except ET.ParseError as exc:
        logger.error("Failed to parse MedlinePlus XML: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Received malformed data from the medical library.",
        )

    documents = root.findall(".//document")
    results: List[Dict[str, Any]] = []
    categories_set = set()

    for doc in documents:
        doc_url = doc.get("url", "")
        slug_id = derive_slug_from_url(doc_url)

        contents = {c.get("name"): c.text for c in doc.findall("content")}
        raw_title = contents.get("title", "")
        clean_title = clean_html_spans(raw_title)

        alt_title = clean_html_spans(contents.get("altTitle") or contents.get("mesh"))
        group_names = [clean_html_spans(c.text) for c in doc.findall("content[@name='groupName']") if c.text]
        category_group = group_names[0] if group_names else "General Health"

        for g in group_names:
            categories_set.add(g)

        snippet = clean_html_spans(contents.get("snippet", ""))
        org = clean_html_spans(contents.get("organizationName", "National Library of Medicine"))

        results.append({
            "id": slug_id,
            "name": clean_title or slug_id.title(),
            "medicalName": alt_title if alt_title else None,
            "categoryGroup": category_group,
            "groupNames": group_names,
            "subCategory": group_names[1] if len(group_names) > 1 else "General",
            "shortDescription": snippet,
            "source": "U.S. National Library of Medicine (NIH / MedlinePlus)",
            "sourceUrl": doc_url,
            "organization": org,
            "isLiveSource": True,
        })

    # Apply category filter if specified
    filtered = results
    if category_filter and category_filter.lower() != "all conditions":
        filtered = [
            d for d in filtered
            if d.get("categoryGroup", "").lower() == category_filter.lower()
            or any(g.lower() == category_filter.lower() for g in d.get("groupNames", []))
        ]

    category_list = ["All Conditions", *sorted(list(categories_set))]

    return {
        "source": "U.S. National Library of Medicine (NIH / MedlinePlus)",
        "source_url": "https://medlineplus.gov",
        "search_query": search_term,
        "total": len(results),
        "filtered_count": len(filtered),
        "primary_categories": category_list,
        "sub_categories": ["All"],
        "diseases": filtered,
    }


# ---------------------------------------------------------------------------
# LIVE SINGLE DISEASE DETAIL ENDPOINT
# ---------------------------------------------------------------------------

@router.get("/{disease_id}", response_model=Dict[str, Any])
async def get_disease_detail(disease_id: str):
    """
    Fetch full clinical details on-demand for a single disease or condition from NIH MedlinePlus.
    Normalizes to the 8 standard sections of BioTrajectory.
    Indicates unavailable fields explicitly.
    Never caches persistently or falls back to bundled data.
    """
    clean_id = disease_id.strip().lower()
    if not clean_id:
        raise HTTPException(status_code=400, detail="Disease ID is required.")

    # Query MedlinePlus for the condition
    url = f"{NLM_SEARCH_URL}?db=healthTopics&term={httpx.URL(clean_id)}&retmax=10"

    try:
        async with httpx.AsyncClient(timeout=10.0, headers={"User-Agent": USER_AGENT}) as client:
            resp = await client.get(url)
            if resp.status_code != 200:
                raise HTTPException(
                    status_code=status.HTTP_502_BAD_GATEWAY,
                    detail=f"Live medical library responded with status {resp.status_code}.",
                )
            xml_content = resp.content
    except httpx.RequestError as exc:
        logger.error("Failed to fetch disease detail for %s: %s", clean_id, exc)
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Unable to reach the live medical library for '{clean_id}'. Please check connection and retry.",
        )

    try:
        root = ET.fromstring(xml_content)
    except ET.ParseError as exc:
        logger.error("Malformed XML in disease detail: %s", exc)
        raise HTTPException(status_code=502, detail="Malformed medical record received from source.")

    documents = root.findall(".//document")
    if not documents:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Condition '{clean_id}' was not found in the live medical knowledgebase.",
        )

    # Select the exact document match by slug, or best top match
    target_doc = None
    for doc in documents:
        slug = derive_slug_from_url(doc.get("url", ""))
        if slug == clean_id:
            target_doc = doc
            break

    if target_doc is None:
        target_doc = documents[0]

    doc_url = target_doc.get("url", "")
    slug_id = derive_slug_from_url(doc_url)

    contents = {c.get("name"): c.text for c in target_doc.findall("content")}
    raw_title = contents.get("title", "")
    clean_title = clean_html_spans(raw_title)

    alt_title = clean_html_spans(contents.get("altTitle") or contents.get("mesh"))
    group_names = [clean_html_spans(c.text) for c in target_doc.findall("content[@name='groupName']") if c.text]
    category_group = group_names[0] if group_names else "General Medical Condition"
    sub_category = group_names[1] if len(group_names) > 1 else "General"

    full_summary = contents.get("FullSummary", "")
    snippet = clean_html_spans(contents.get("snippet", ""))

    parsed_sections = parse_medline_full_summary(full_summary, clean_title)

    is_symptom = clean_id in {"cough", "fever", "jaundice", "fatigue", "nausea", "headache", "chest-pain"}

    response_data = {
        "id": slug_id,
        "name": clean_title or clean_id.title(),
        "medicalName": alt_title if alt_title else "Clinical designation matching common name",
        "categoryGroup": category_group,
        "subCategory": sub_category,
        "groupNames": group_names,
        "shortDescription": snippet or (parsed_sections["whatIsIt"][:200] + "..." if parsed_sections["whatIsIt"] else "Medical summary from NIH MedlinePlus."),
        "source": "U.S. National Library of Medicine (NIH / MedlinePlus)",
        "sourceUrl": doc_url,
        "isLiveSource": True,
        "isSymptomSign": is_symptom,
        "symptomNotice": "Warning: Symptoms and clinical signs are warning markers of an underlying etiology, not standalone diagnoses. Consult a certified healthcare provider." if is_symptom else None,
        **parsed_sections,
    }

    return response_data


# ---------------------------------------------------------------------------
# LIVE OFFICIAL SURVEILLANCE DATASETS (WHO GLOBAL HEALTH OBSERVATORY)
# ---------------------------------------------------------------------------

@router.get("/datasets/surveillance", response_model=Dict[str, Any])
async def get_surveillance_data(
    disease: str = Query(..., description="Disease name or condition to look up surveillance statistics for"),
    country: Optional[str] = Query("All", description="Country or region filter"),
    year: Optional[str] = Query("All", description="Surveillance year filter"),
):
    """
    Retrieve live epidemiological surveillance indicators from WHO Global Health Observatory.
    Distinguishes unavailable statistics from 0 values.
    Never caches persistently.
    """
    clean_disease = (disease if isinstance(disease, str) else "").strip().lower()
    clean_country = (country if isinstance(country, str) else "All").strip()
    clean_year = (year if isinstance(year, str) else "All").strip()

    # Find matching indicators
    matched_indicators = WHO_INDICATOR_MAPPINGS.get(clean_disease, [])
    
    # If not in curated indicators mapping, search WHO GHO Indicator metadata on-demand
    if not matched_indicators:
        try:
            search_query = clean_disease.split()[0]
            url = f"{WHO_GHO_BASE_URL}/Indicator?$filter=contains(IndicatorName,%27{httpx.URL(search_query)}%27)&$top=2"
            async with httpx.AsyncClient(timeout=8.0, headers={"User-Agent": USER_AGENT}) as client:
                res = await client.get(url)
                if res.status_code == 200:
                    data = res.json()
                    for item in data.get("value", []):
                        matched_indicators.append({
                            "code": item.get("IndicatorCode"),
                            "title": item.get("IndicatorName"),
                            "metric": "Official Observation",
                        })
        except Exception as exc:
            logger.warning("Dynamic WHO GHO indicator lookup failed for %s: %s", clean_disease, exc)

    if not matched_indicators:
        return {
            "hasData": False,
            "disease": disease,
            "country": clean_country,
            "year": clean_year,
            "source": "WHO Global Health Observatory (GHO)",
            "sourceUrl": "https://www.who.int/data/gho",
            "message": f"No active WHO surveillance indicators found matching '{disease}'.",
            "datasets": [],
        }

    iso_code = COUNTRY_ISO_MAPPINGS.get(clean_country.lower())
    results: List[Dict[str, Any]] = []

    for ind in matched_indicators[:2]:
        code = ind["code"]
        # Build OData filter
        filters = []
        if iso_code:
            filters.append(f"SpatialDim eq '{iso_code}'")
        if clean_year and clean_year != "All":
            try:
                y_int = int(clean_year)
                filters.append(f"TimeDim eq {y_int}")
            except ValueError:
                pass

        odata_filter = f"?$filter={' and '.join(filters)}&$top=5" if filters else "?$top=5"
        endpoint = f"{WHO_GHO_BASE_URL}/{code}{odata_filter}"

        try:
            async with httpx.AsyncClient(timeout=10.0, headers={"User-Agent": USER_AGENT}) as client:
                resp = await client.get(endpoint)
                if resp.status_code == 200:
                    records = resp.json().get("value", [])
                    for rec in records:
                        numeric_val = rec.get("NumericValue")
                        has_value = numeric_val is not None
                        val_float = float(numeric_val) if has_value else None
                        is_zero = (val_float == 0.0) if has_value else False

                        results.append({
                            "id": f"{code}-{rec.get('SpatialDim')}-{rec.get('TimeDim')}",
                            "title": ind["title"],
                            "indicatorCode": code,
                            "metricType": ind["metric"],
                            "country": clean_country,
                            "spatialDim": rec.get("SpatialDim", "Global"),
                            "timeDim": rec.get("TimeDim"),
                            "value": val_float,
                            "isZero": is_zero,
                            "hasValue": has_value,
                            "unit": "Reported Cases / Observations" if "Cases" in ind["title"] else "Percentage / Rate",
                            "definition": f"Official indicator observation reported by WHO Member States ({code}).",
                            "source": "WHO Global Health Observatory (GHO)",
                            "sourceUrl": f"https://www.who.int/data/gho/data/indicators/indicator-details/GHO/{code}",
                            "comments": rec.get("Comments"),
                        })
        except Exception as exc:
            logger.warning("Failed querying WHO indicator %s: %s", code, exc)

    return {
        "hasData": len(results) > 0,
        "disease": disease,
        "country": clean_country,
        "year": clean_year,
        "source": "WHO Global Health Observatory (GHO)",
        "sourceUrl": "https://www.who.int/data/gho",
        "datasets": results,
    }
