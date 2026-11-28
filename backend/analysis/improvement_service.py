import json
import os
import re
from typing import Any

from django.conf import settings
from groq import APIConnectionError, APIStatusError, APITimeoutError, Groq, RateLimitError

from analysis.ai_service import extract_text_from_pdf
from analysis.matching_service import compute_job_match_from_text


class ImprovementServiceError(Exception):
    """User-safe error raised when AI improvement generation fails."""

    def __init__(self, message: str, status_code: int = 500):
        super().__init__(message)
        self.message = message
        self.status_code = status_code


def _extract_json_object(raw_text: str) -> dict[str, Any]:
    """Parse JSON from model output, stripping markdown code fences if present."""
    text = raw_text.strip()
    if text.startswith("```"):
        parts = text.split("```")
        if len(parts) >= 2:
            text = parts[1]
            if text.lstrip().startswith("json"):
                text = text.lstrip()[4:]
            text = text.strip()

    try:
        parsed = json.loads(text)
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", text, re.DOTALL)
        if not match:
            raise ImprovementServiceError(
                "The AI returned an invalid response format. Please try again.",
                status_code=502,
            )
        try:
            parsed = json.loads(match.group(0))
        except json.JSONDecodeError:
            raise ImprovementServiceError(
                "The AI returned malformed JSON. Please try again.",
                status_code=502,
            )

    if not isinstance(parsed, dict):
        raise ImprovementServiceError(
            "Unexpected AI response structure. Please try again.",
            status_code=502,
        )
    return parsed


def _normalize_improvements(
    raw: dict[str, Any],
    matched_skills: list[str],
    missing_skills: list[str],
    missing_keywords: list[str],
) -> dict[str, Any]:
    """Ensure every expected field has safe types and defaults."""
    summary_raw = raw.get("summary")
    if not isinstance(summary_raw, dict):
        summary_raw = {}

    summary = {
        "original": str(summary_raw.get("original") or "").strip(),
        "improved": str(summary_raw.get("improved") or "").strip(),
        "reason": str(summary_raw.get("reason") or "").strip(),
    }

    bullet_rewrites = []
    raw_bullets = raw.get("bulletRewrites")
    if isinstance(raw_bullets, list):
        for item in raw_bullets[:6]:
            if not isinstance(item, dict):
                continue
            original = str(item.get("original") or "").strip()
            improved = str(item.get("improved") or "").strip()
            reason = str(item.get("reason") or "").strip()
            section = str(item.get("section") or "Experience / Projects").strip()
            if original and improved:
                bullet_rewrites.append({
                    "section": section,
                    "original": original,
                    "improved": improved,
                    "reason": reason,
                })

    skill_recs = []
    raw_skill_recs = raw.get("missingSkillRecommendations")
    if isinstance(raw_skill_recs, list):
        for item in raw_skill_recs[:8]:
            if not isinstance(item, dict):
                continue
            skill = str(item.get("skill") or "").strip()
            guidance = str(item.get("guidance") or "").strip()
            if skill and guidance:
                skill_recs.append({"skill": skill, "guidance": guidance})

    keyword_recs = []
    raw_kw_recs = raw.get("keywordRecommendations")
    if isinstance(raw_kw_recs, list):
        for item in raw_kw_recs[:8]:
            if not isinstance(item, dict):
                continue
            keyword = str(item.get("keyword") or "").strip()
            suggestion = str(item.get("suggestion") or "").strip()
            if keyword and suggestion:
                keyword_recs.append({"keyword": keyword, "suggestion": suggestion})

    section_improvements = []
    raw_sections = raw.get("sectionImprovements")
    if isinstance(raw_sections, list):
        for item in raw_sections[:6]:
            if not isinstance(item, dict):
                continue
            section_name = str(item.get("section") or "").strip()
            recommendation = str(item.get("recommendation") or "").strip()
            if section_name and recommendation:
                section_improvements.append({
                    "section": section_name,
                    "recommendation": recommendation,
                })

    return {
        "available": True,
        "reason": None,
        "message": None,
        "possessedSkills": matched_skills,
        "missingSkills": missing_skills,
        "missingKeywords": missing_keywords,
        "summary": summary,
        "bulletRewrites": bullet_rewrites,
        "missingSkillRecommendations": skill_recs,
        "keywordRecommendations": keyword_recs,
        "sectionImprovements": section_improvements,
    }


def generate_resume_improvements(
    pdf_path: str,
    job_title: str,
    job_description: str,
    company_name: str,
    focus: str = "",
) -> dict[str, Any]:
    """Generate grounded, non-fabricated resume improvement drafts using Groq."""
    if not pdf_path or not os.path.exists(pdf_path):
        raise ImprovementServiceError(
            "Resume PDF file could not be found on disk.",
            status_code=404,
        )

    resume_text = extract_text_from_pdf(pdf_path)
    if not resume_text or not resume_text.strip():
        return {
            "available": False,
            "reason": "no_extractable_text",
            "message": (
                "No extractable text was found in your resume PDF. Scanned image-only PDFs "
                "cannot be used to generate text improvements."
            ),
            "possessedSkills": [],
            "missingSkills": [],
            "missingKeywords": [],
            "summary": {"original": "", "improved": "", "reason": ""},
            "bulletRewrites": [],
            "missingSkillRecommendations": [],
            "keywordRecommendations": [],
            "sectionImprovements": [],
        }

    api_key = getattr(settings, "GROQ_API_KEY", "")
    if not api_key:
        raise ImprovementServiceError(
            "AI improvement service is not configured (missing API key).",
            status_code=503,
        )

    match_data = compute_job_match_from_text(
        resume_text=resume_text,
        job_description=job_description or "",
        job_title=job_title or "",
    )
    possessed_skills: list[str] = match_data.get("resumeSkills", [])
    missing_skills: list[str] = match_data.get("missingSkills", [])
    missing_keywords: list[str] = match_data.get("missingKeywords", [])

    jd_section = (
        f"Target Role: {job_title or 'Not specified'}\n"
        f"Target Company: {company_name or 'Not specified'}\n"
        f"Job Description:\n{job_description.strip() if job_description else 'Not provided'}"
    )

    focus_line = f"\nUser focus request: {focus.strip()}" if focus and focus.strip() else ""

    prompt = f"""You are an expert career coach and resume editor.

Your task is to suggest concrete, truthful improvements to the candidate's resume tailored to the target job.

STRICT RULES (MUST FOLLOW):
1. NEVER fabricate or invent experience, employers, job titles, degrees, certifications, skills, or numerical metrics.
2. Only rewrite or refine facts, projects, and skills that actually appear in the resume text below.
3. If a bullet point would benefit from a metric that is not in the resume, use a bracketed placeholder like [X%] or [N users] so the candidate can fill in their own real number.
4. For missing skills and keywords, NEVER claim the candidate has them. Advise adding them ONLY IF the candidate genuinely possesses them.
5. Return ONLY a valid JSON object with no markdown, no code blocks, and no extra commentary.

Return this exact JSON structure:
{{
  "summary": {{
    "original": "<exact current summary/objective from resume, or 'No summary section detected in resume' if absent>",
    "improved": "<tailored professional summary grounded strictly in the resume's actual experience>",
    "reason": "<brief explanation of why this improved summary works better for the target role>"
  }},
  "bulletRewrites": [
    {{
      "section": "<Experience or Project name>",
      "original": "<exact weak or generic bullet from the resume>",
      "improved": "<stronger, clearer rewrite using action verbs without inventing facts>",
      "reason": "<brief explanation of the improvement>"
    }}
  ],
  "missingSkillRecommendations": [
    {{
      "skill": "<skill from target JD not detected in resume>",
      "guidance": "<why it matters for this role and how to include it truthfully if the candidate has experience with it>"
    }}
  ],
  "keywordRecommendations": [
    {{
      "keyword": "<relevant keyword from target JD>",
      "suggestion": "<where in the existing resume this phrasing could fit naturally if accurate>"
    }}
  ],
  "sectionImprovements": [
    {{
      "section": "<e.g., Skills, Experience, Projects, Education>",
      "recommendation": "<actionable formatting or presentation improvement>"
    }}
  ]
}}

{jd_section}

Skills detected in resume: {", ".join(possessed_skills) if possessed_skills else "None detected"}
Target JD skills not detected in resume: {", ".join(missing_skills) if missing_skills else "None"}
Target JD keywords not detected in resume: {", ".join(missing_keywords) if missing_keywords else "None"}{focus_line}

Resume Text:
{resume_text}
"""

    client = Groq(api_key=api_key, timeout=30.0)
    try:
        response = client.chat.completions.create(
            model="openai/gpt-oss-120b",
            messages=[{"role": "user", "content": prompt}],
            temperature=0.3,
        )
    except RateLimitError:
        raise ImprovementServiceError(
            "AI rate limit reached. Please wait a moment and try again.",
            status_code=429,
        )
    except APITimeoutError:
        raise ImprovementServiceError(
            "The AI request timed out. Please try again.",
            status_code=504,
        )
    except APIConnectionError:
        raise ImprovementServiceError(
            "Could not connect to the AI service. Please check your network and try again.",
            status_code=503,
        )
    except APIStatusError as exc:
        raise ImprovementServiceError(
            f"AI service returned an error ({exc.status_code}). Please try again later.",
            status_code=502,
        )
    except Exception:
        raise ImprovementServiceError(
            "An unexpected error occurred while generating improvements.",
            status_code=500,
        )

    content = ""
    if response and getattr(response, "choices", None):
        content = (response.choices[0].message.content or "").strip()

    if not content:
        raise ImprovementServiceError(
            "The AI returned an empty response. Please try again.",
            status_code=502,
        )

    parsed = _extract_json_object(content)
    return _normalize_improvements(
        raw=parsed,
        matched_skills=possessed_skills,
        missing_skills=missing_skills,
        missing_keywords=missing_keywords,
    )
