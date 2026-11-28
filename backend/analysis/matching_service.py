import os
import re
from collections import Counter
from typing import Any

from analysis.ai_service import extract_text_from_pdf


# Canonical skill -> list of regex patterns (boundary-aware matching applied automatically).
# Tuples of (pattern, case_sensitive) can be used for ambiguous short acronyms like Go or ML.
SKILL_TAXONOMY: dict[str, list[str | tuple[str, bool]]] = {
    # Programming Languages
    "Python": [r"python", r"python3"],
    "JavaScript": [r"javascript", r"ecmascript", r"es6"],
    "TypeScript": [r"typescript"],
    "Java": [r"java"],
    "C++": [r"c\+\+", r"cpp"],
    "C#": [r"c#", r"csharp"],
    "C": [r"c\s+programming", r"c/c\+\+"],
    ".NET": [r"\.net", r"asp\.net", r"dotnet", r"\.net\s*core"],
    "Go": [(r"Go", True), r"golang"],
    "Rust": [r"rust"],
    "Ruby": [r"ruby"],
    "PHP": [r"php"],
    "Swift": [r"swift"],
    "Kotlin": [r"kotlin"],
    "Scala": [r"scala"],
    "R": [r"r\s+programming", r"rstudio"],
    "SQL": [r"sql"],
    "HTML": [r"html", r"html5"],
    "CSS": [r"css", r"css3"],
    "Bash": [r"bash", r"shell\s+scripting"],

    # Frontend Frameworks & Libraries
    "React": [r"react", r"react\.js", r"reactjs"],
    "React Native": [r"react\s+native"],
    "Next.js": [r"next\.js", r"nextjs"],
    "Angular": [r"angular", r"angularjs"],
    "Vue.js": [r"vue", r"vue\.js", r"vuejs"],
    "Svelte": [r"svelte", r"sveltekit"],
    "Redux": [r"redux"],
    "Tailwind CSS": [r"tailwind", r"tailwindcss", r"tailwind\s+css"],
    "Bootstrap": [r"bootstrap"],
    "jQuery": [r"jquery"],

    # Backend Frameworks & APIs
    "Node.js": [r"node\.js", r"nodejs"],
    "Express.js": [r"express", r"express\.js", r"expressjs"],
    "Django": [r"django"],
    "Django REST Framework": [r"django\s+rest\s+framework", r"drf"],
    "Flask": [r"flask"],
    "FastAPI": [r"fastapi"],
    "Spring Boot": [r"spring\s+boot", r"spring\s+framework"],
    "Ruby on Rails": [r"ruby\s+on\s+rails", r"rails"],
    "Laravel": [r"laravel"],
    "GraphQL": [r"graphql"],
    "REST API": [r"rest\s+api", r"rest\s+apis", r"restful"],

    # Databases & Caching
    "PostgreSQL": [r"postgresql", r"postgres"],
    "MySQL": [r"mysql"],
    "SQLite": [r"sqlite"],
    "MongoDB": [r"mongodb", r"mongo"],
    "Redis": [r"redis"],
    "Elasticsearch": [r"elasticsearch"],
    "DynamoDB": [r"dynamodb"],
    "Oracle": [r"oracle\s+db", r"oracle\s+database"],

    # Cloud, DevOps & Infrastructure
    "AWS": [r"aws", r"amazon\s+web\s+services"],
    "Azure": [r"azure", r"microsoft\s+azure"],
    "Google Cloud": [r"gcp", r"google\s+cloud", r"google\s+cloud\s+platform"],
    "Docker": [r"docker"],
    "Kubernetes": [r"kubernetes", r"k8s"],
    "Terraform": [r"terraform"],
    "Ansible": [r"ansible"],
    "Jenkins": [r"jenkins"],
    "GitHub Actions": [r"github\s+actions"],
    "CI/CD": [r"ci/cd", r"ci\s*/\s*cd", r"continuous\s+integration"],
    "Linux": [r"linux", r"ubuntu", r"centos"],
    "Nginx": [r"nginx"],

    # Data Science, AI & Machine Learning
    "Machine Learning": [r"machine\s+learning", (r"ML", True)],
    "Deep Learning": [r"deep\s+learning"],
    "Natural Language Processing": [r"natural\s+language\s+processing", (r"NLP", True)],
    "PyTorch": [r"pytorch"],
    "TensorFlow": [r"tensorflow"],
    "scikit-learn": [r"scikit-learn", r"sklearn"],
    "Pandas": [r"pandas"],
    "NumPy": [r"numpy"],
    "Apache Spark": [r"apache\s+spark", r"pyspark"],
    "Power BI": [r"power\s+bi"],
    "Tableau": [r"tableau"],

    # Testing, Tools & Practices
    "Git": [r"git", r"github", r"gitlab"],
    "Pytest": [r"pytest"],
    "Jest": [r"jest"],
    "Playwright": [r"playwright"],
    "Cypress": [r"cypress"],
    "Selenium": [r"selenium"],
    "Microservices": [r"microservices"],
    "Agile": [r"agile", r"scrum"],
    "Jira": [r"jira"],
    "Figma": [r"figma"],
}

# Common English stopwords and generic HR/JD filler terms excluded from keyword analysis
STOPWORDS: set[str] = {
    "a", "an", "and", "are", "as", "at", "be", "been", "being", "but", "by",
    "can", "could", "did", "do", "does", "doing", "done", "for", "from", "had",
    "has", "have", "having", "he", "her", "here", "hers", "him", "his", "how",
    "i", "if", "in", "into", "is", "it", "its", "just", "may", "might", "more",
    "most", "must", "my", "no", "nor", "not", "now", "of", "on", "only", "or",
    "other", "our", "out", "over", "own", "same", "she", "should", "so", "some",
    "such", "than", "that", "the", "their", "them", "then", "there", "these",
    "they", "this", "those", "through", "to", "too", "under", "until", "up",
    "very", "was", "we", "were", "what", "when", "where", "which", "while",
    "who", "whom", "why", "will", "with", "would", "you", "your", "yours",
    # Generic job posting filler
    "about", "ability", "able", "across", "all", "also", "among", "apply",
    "based", "best", "better", "both", "build", "building", "candidate",
    "candidates", "company", "create", "creating", "day", "degree", "demonstrated",
    "description", "develop", "developing", "development", "different", "diverse",
    "duties", "equal", "etc", "every", "excellent", "experience", "experienced",
    "familiarity", "fast", "field", "following", "good", "great", "help",
    "high", "highly", "ideal", "including", "industry", "job", "join", "key",
    "knowledge", "large", "least", "level", "like", "looking", "make", "making",
    "manage", "many", "minimum", "multiple", "need", "needed", "new", "next",
    "nice", "one", "opportunity", "organization", "part", "people", "per",
    "plus", "position", "preferred", "proven", "provide", "qualifications",
    "qualified", "related", "relevant", "require", "required", "requirements",
    "responsibilities", "responsible", "role", "roles", "seeking", "several",
    "should", "similar", "skill", "skills", "solid", "someone", "strong",
    "successful", "support", "team", "teams", "technical", "technology",
    "technologies", "their", "things", "time", "together", "understand",
    "understanding", "use", "used", "using", "various", "want", "well", "what",
    "within", "work", "working", "works", "world", "written", "year", "years",
}


def _clamp_percentage(value: float) -> int:
    return max(0, min(100, round(value)))


def _compile_skill_pattern(pattern: str, case_sensitive: bool = False) -> re.Pattern[str]:
    """Build a boundary-aware regex that supports symbols like +, #, and . without breaking on sentence periods."""
    flags = 0 if case_sensitive else re.IGNORECASE
    return re.compile(rf"(?<![a-zA-Z0-9_+#.]){pattern}(?![a-zA-Z0-9_+#])(?!\.[a-zA-Z0-9])", flags)


def extract_skills_from_text(text: str) -> list[str]:
    """Extract canonical skills present in text using boundary-aware regexes."""
    if not text or not text.strip():
        return []

    found: list[str] = []
    for canonical, patterns in SKILL_TAXONOMY.items():
        for entry in patterns:
            if isinstance(entry, tuple):
                pattern, case_sensitive = entry
            else:
                pattern, case_sensitive = entry, False

            if _compile_skill_pattern(pattern, case_sensitive).search(text):
                found.append(canonical)
                break

    return found


def _collect_skill_tokens() -> set[str]:
    """Collect lowercase tokens belonging to known skills to avoid double-counting in keywords."""
    tokens: set[str] = set()
    for canonical, patterns in SKILL_TAXONOMY.items():
        for word in re.findall(r"[a-zA-Z0-9]+", canonical.lower()):
            tokens.add(word)
        for entry in patterns:
            pat = entry[0] if isinstance(entry, tuple) else entry
            cleaned = pat.replace(r"\+", "+").replace(r"\.", ".").replace(r"\s+", " ")
            for word in re.findall(r"[a-zA-Z0-9]+", cleaned.lower()):
                tokens.add(word)
    return tokens


_SKILL_WORDS = _collect_skill_tokens()


def extract_important_keywords(job_description: str, limit: int = 18) -> list[str]:
    """Extract high-signal domain/role keywords from JD beyond structured skills."""
    if not job_description or not job_description.strip():
        return []

    raw_tokens = re.findall(r"[a-zA-Z][a-zA-Z0-9\-]{2,}", job_description.lower())
    filtered: list[str] = []
    for token in raw_tokens:
        clean = token.strip("-")
        if len(clean) < 3:
            continue
        if clean in STOPWORDS or clean in _SKILL_WORDS:
            continue
        filtered.append(clean)

    if not filtered:
        return []

    counts = Counter(filtered)
    # Sort by frequency descending, then by first appearance order
    first_seen = {}
    for idx, tok in enumerate(filtered):
        if tok not in first_seen:
            first_seen[tok] = idx

    ranked = sorted(
        counts.keys(),
        key=lambda tok: (-counts[tok], first_seen[tok]),
    )
    return ranked[:limit]


def _keyword_in_text(keyword: str, text_lower: str) -> bool:
    return bool(re.search(rf"(?<![a-zA-Z0-9]){re.escape(keyword)}(?![a-zA-Z0-9])", text_lower))


def _build_suggestions(
    missing_skills: list[str],
    missing_keywords: list[str],
    scoring_mode: str,
) -> list[dict[str, str]]:
    suggestions: list[dict[str, str]] = []

    if missing_skills:
        top_skills = ", ".join(missing_skills[:5])
        suffix = f" (and {len(missing_skills) - 5} more)" if len(missing_skills) > 5 else ""
        suggestions.append({
            "category": "Skills Alignment",
            "title": "Highlight relevant skills if you have them",
            "detail": (
                f"{top_skills}{suffix} were requested in the job description but not detected "
                "in your resume. If you have hands-on experience with any of them, add them to "
                "your Skills section and reference them in project or work bullet points."
            ),
        })

    if missing_keywords:
        top_kw = ", ".join(missing_keywords[:6])
        suggestions.append({
            "category": "Keyword Alignment",
            "title": "Align wording with role terminology",
            "detail": (
                f"Important job description terms such as {top_kw} were not found in your resume. "
                "Where accurate to your background, mirror the employer's terminology so both "
                "recruiters and automated parsers immediately see the relevance."
            ),
        })

    if scoring_mode == "keyword_only":
        suggestions.append({
            "category": "Job Description Scope",
            "title": "Limited structured skills detected in job description",
            "detail": (
                "This job description contains few explicit technical skill names, so the match "
                "score is based on important role keyword alignment."
            ),
        })

    if not suggestions:
        suggestions.append({
            "category": "Strong Alignment",
            "title": "Solid skill and keyword coverage",
            "detail": (
                "All detected skills and key terms from this job description appear in your resume. "
                "Focus on quantifying your impact in bullet points to stand out further."
            ),
        })

    return suggestions


def compute_job_match_from_text(
    resume_text: str,
    job_description: str,
    job_title: str = "",
) -> dict[str, Any]:
    """Compute an explainable resume-vs-JD match report from extracted text."""
    if not resume_text or not resume_text.strip():
        return {
            "available": False,
            "reason": "no_extractable_text",
            "message": (
                "No extractable text was found in your resume PDF. Scanned image-only PDFs "
                "cannot be matched against the job description."
            ),
            "matchScore": None,
            "scoringMode": None,
            "scoreBreakdown": None,
            "jdSkills": [],
            "resumeSkills": [],
            "matchedSkills": [],
            "missingSkills": [],
            "matchedKeywords": [],
            "missingKeywords": [],
            "suggestions": [],
        }

    if not job_description or not job_description.strip():
        return {
            "available": False,
            "reason": "empty_job_description",
            "message": (
                "No job description was provided for this resume, so a job match score "
                "cannot be calculated."
            ),
            "matchScore": None,
            "scoringMode": None,
            "scoreBreakdown": None,
            "jdSkills": [],
            "resumeSkills": extract_skills_from_text(resume_text),
            "matchedSkills": [],
            "missingSkills": [],
            "matchedKeywords": [],
            "missingKeywords": [],
            "suggestions": [],
        }

    jd_context = f"{job_title}\n{job_description}".strip() if job_title else job_description

    jd_skills = extract_skills_from_text(jd_context)
    resume_skills = extract_skills_from_text(resume_text)
    resume_skill_set = set(resume_skills)

    matched_skills = [skill for skill in jd_skills if skill in resume_skill_set]
    missing_skills = [skill for skill in jd_skills if skill not in resume_skill_set]

    important_keywords = extract_important_keywords(job_description)
    resume_lower = resume_text.lower()

    matched_keywords = [kw for kw in important_keywords if _keyword_in_text(kw, resume_lower)]
    missing_keywords = [kw for kw in important_keywords if not _keyword_in_text(kw, resume_lower)]

    total_jd_skills = len(jd_skills)
    total_jd_keywords = len(important_keywords)

    if total_jd_skills == 0 and total_jd_keywords == 0:
        return {
            "available": False,
            "reason": "insufficient_jd_information",
            "message": (
                "The job description does not contain enough specific skills or role keywords "
                "to calculate a meaningful match score."
            ),
            "matchScore": None,
            "scoringMode": None,
            "scoreBreakdown": None,
            "jdSkills": [],
            "resumeSkills": resume_skills,
            "matchedSkills": [],
            "missingSkills": [],
            "matchedKeywords": [],
            "missingKeywords": [],
            "suggestions": [],
        }

    if total_jd_skills > 0 and total_jd_keywords > 0:
        raw_skill_pct = (len(matched_skills) / total_jd_skills) * 100
        raw_keyword_pct = (len(matched_keywords) / total_jd_keywords) * 100
        skill_score = _clamp_percentage(raw_skill_pct)
        keyword_score = _clamp_percentage(raw_keyword_pct)
        match_score = _clamp_percentage(0.70 * raw_skill_pct + 0.30 * raw_keyword_pct)
        scoring_mode = "weighted"
        skill_weight = 70
        keyword_weight = 30
    elif total_jd_skills > 0:
        raw_skill_pct = (len(matched_skills) / total_jd_skills) * 100
        skill_score = _clamp_percentage(raw_skill_pct)
        keyword_score = None
        match_score = skill_score
        scoring_mode = "skills_only"
        skill_weight = 100
        keyword_weight = 0
    else:
        raw_keyword_pct = (len(matched_keywords) / total_jd_keywords) * 100
        skill_score = None
        keyword_score = _clamp_percentage(raw_keyword_pct)
        match_score = keyword_score
        scoring_mode = "keyword_only"
        skill_weight = 0
        keyword_weight = 100

    suggestions = _build_suggestions(missing_skills, missing_keywords, scoring_mode)

    return {
        "available": True,
        "reason": None,
        "message": None,
        "matchScore": match_score,
        "scoringMode": scoring_mode,
        "scoreBreakdown": {
            "skillScore": skill_score,
            "keywordScore": keyword_score,
            "skillWeight": skill_weight,
            "keywordWeight": keyword_weight,
            "matchedSkillsCount": len(matched_skills),
            "totalJdSkills": total_jd_skills,
            "matchedKeywordsCount": len(matched_keywords),
            "totalJdKeywords": total_jd_keywords,
        },
        "jdSkills": jd_skills,
        "resumeSkills": resume_skills,
        "matchedSkills": matched_skills,
        "missingSkills": missing_skills,
        "matchedKeywords": matched_keywords,
        "missingKeywords": missing_keywords,
        "suggestions": suggestions,
    }


def compute_job_match(
    pdf_path: str,
    job_description: str,
    job_title: str = "",
) -> dict[str, Any]:
    """Extract text from a PDF file on disk and compute the job match report."""
    if not pdf_path or not os.path.exists(pdf_path):
        raise FileNotFoundError("Resume PDF file could not be found on disk.")

    resume_text = extract_text_from_pdf(pdf_path)
    return compute_job_match_from_text(
        resume_text=resume_text,
        job_description=job_description,
        job_title=job_title,
    )
