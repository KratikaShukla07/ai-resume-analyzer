import json
import os
import tempfile
from types import SimpleNamespace
from unittest.mock import MagicMock, patch

import fitz
from django.contrib.auth.models import User
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import TestCase, override_settings
from groq import APITimeoutError, RateLimitError
from rest_framework import status
from rest_framework.test import APIClient

from analysis.improvement_service import (
    ImprovementServiceError,
    _extract_json_object,
)

from analysis.matching_service import (
    compute_job_match_from_text,
    extract_important_keywords,
    extract_skills_from_text,
)
from resumes.models import Resume


def _create_pdf_bytes(text: str) -> bytes:
    """Create a minimal in-memory PDF containing the given text using PyMuPDF."""
    doc = fitz.open()
    page = doc.new_page()
    if text:
        page.insert_text((72, 72), text)
    pdf_bytes = doc.tobytes()
    doc.close()
    return pdf_bytes


class MatchingServiceUnitTests(TestCase):
    def test_boundary_aware_special_symbol_skills(self):
        text = (
            "Experience building microservices with C++, C#, .NET Core, Node.js, "
            "React.js, CI/CD pipelines, and Machine Learning models."
        )
        skills = extract_skills_from_text(text)
        for expected in [
            "Microservices",
            "C++",
            "C#",
            ".NET",
            "Node.js",
            "React",
            "CI/CD",
            "Machine Learning",
        ]:
            self.assertIn(expected, skills)

    def test_alias_normalization_and_no_false_positives(self):
        # "go" in prose should NOT match Go language; "html" should NOT match ML;
        # "JavaScript" should NOT match Java; "PostgreSQL" should NOT match SQL.
        text = (
            "We need to go fast and build ReactJS interfaces with TypeScript, "
            "k8s clusters, postgres, and drf APIs using JavaScript and HTML."
        )
        skills = extract_skills_from_text(text)
        self.assertIn("React", skills)
        self.assertIn("TypeScript", skills)
        self.assertIn("Kubernetes", skills)
        self.assertIn("PostgreSQL", skills)
        self.assertIn("Django REST Framework", skills)
        self.assertIn("JavaScript", skills)
        self.assertIn("HTML", skills)

        self.assertNotIn("Go", skills)
        self.assertNotIn("Machine Learning", skills)
        self.assertNotIn("Java", skills)
        self.assertNotIn("SQL", skills)

    def test_weighted_70_30_score_calculation(self):
        jd = (
            "Looking for a backend engineer with Python, Django, PostgreSQL, Docker. "
            "Must design scalable architecture and optimize latency."
        )
        # Resume has 2/4 JD skills (Python, Docker => 50%) and 1/3 keywords (scalable)
        resume_text = "Built scalable Python and Docker services."

        result = compute_job_match_from_text(resume_text, jd)
        self.assertTrue(result["available"])
        self.assertEqual(result["scoringMode"], "weighted")
        self.assertEqual(result["matchedSkills"], ["Python", "Docker"])
        self.assertEqual(result["missingSkills"], ["Django", "PostgreSQL"])

        breakdown = result["scoreBreakdown"]
        self.assertEqual(breakdown["skillWeight"], 70)
        self.assertEqual(breakdown["keywordWeight"], 30)
        self.assertEqual(breakdown["skillScore"], 50)
        self.assertGreaterEqual(result["matchScore"], 0)
        self.assertLessEqual(result["matchScore"], 100)

        expected_match = round(
            0.70 * (breakdown["matchedSkillsCount"] / breakdown["totalJdSkills"]) * 100
            + 0.30 * (breakdown["matchedKeywordsCount"] / breakdown["totalJdKeywords"]) * 100
        )
        self.assertEqual(result["matchScore"], expected_match)

    def test_keyword_only_fallback_when_no_skills_in_jd(self):
        jd = "Lead stakeholder alignment, mentorship, and quarterly roadmap planning."
        resume_text = "Led stakeholder alignment and quarterly roadmap execution."

        result = compute_job_match_from_text(resume_text, jd)
        self.assertTrue(result["available"])
        self.assertEqual(result["scoringMode"], "keyword_only")
        self.assertIsNone(result["scoreBreakdown"]["skillScore"])
        self.assertEqual(result["scoreBreakdown"]["keywordWeight"], 100)
        self.assertIn("stakeholder", result["matchedKeywords"])
        self.assertIn("mentorship", result["missingKeywords"])

    def test_unavailable_states_for_empty_resume_or_empty_jd(self):
        no_text = compute_job_match_from_text("", "Python Django developer")
        self.assertFalse(no_text["available"])
        self.assertEqual(no_text["reason"], "no_extractable_text")
        self.assertIsNone(no_text["matchScore"])

        empty_jd = compute_job_match_from_text("Python developer", "   ")
        self.assertFalse(empty_jd["available"])
        self.assertEqual(empty_jd["reason"], "empty_job_description")
        self.assertIsNone(empty_jd["matchScore"])

        insufficient = compute_job_match_from_text("Python developer", "Looking for a great team")
        self.assertFalse(insufficient["available"])
        self.assertEqual(insufficient["reason"], "insufficient_jd_information")
        self.assertIsNone(insufficient["matchScore"])

    def test_important_keywords_exclude_skill_tokens(self):
        jd = "Python Django PostgreSQL scalability observability reliability"
        keywords = extract_important_keywords(jd)
        self.assertNotIn("python", keywords)
        self.assertNotIn("django", keywords)
        self.assertNotIn("postgresql", keywords)
        self.assertIn("scalability", keywords)


class JobMatchAPITests(TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.override = override_settings(MEDIA_ROOT=self.temp_dir.name)
        self.override.enable()

        self.client = APIClient()
        self.user_a = User.objects.create_user(username="alice", password="password123")
        self.user_b = User.objects.create_user(username="bob", password="password123")

        pdf_bytes = _create_pdf_bytes(
            "Alice Engineer. Skills: Python, Django, React.js, Docker, scalable systems."
        )
        self.resume_a = Resume.objects.create(
            user=self.user_a,
            pdf_file=SimpleUploadedFile("alice_resume.pdf", pdf_bytes, content_type="application/pdf"),
            company_name="Acme Corp",
            job_title="Full Stack Engineer",
            job_description=(
                "Seeking an engineer with Python, Django, React, Kubernetes, and CI/CD "
                "to build scalable reliability systems."
            ),
        )

        scanned_bytes = _create_pdf_bytes("")
        self.scanned_resume_a = Resume.objects.create(
            user=self.user_a,
            pdf_file=SimpleUploadedFile("scanned.pdf", scanned_bytes, content_type="application/pdf"),
            company_name="Beta Corp",
            job_title="Backend Engineer",
            job_description="Python and PostgreSQL required.",
        )

    def tearDown(self):
        self.override.disable()
        self.temp_dir.cleanup()

    def test_unauthenticated_request_rejected(self):
        res = self.client.get(f"/api/resumes/{self.resume_a.id}/match/")
        self.assertEqual(res.status_code, status.HTTP_401_UNAUTHORIZED)

    def test_other_user_cannot_access_resume_match(self):
        self.client.force_authenticate(user=self.user_b)
        res = self.client.get(f"/api/resumes/{self.resume_a.id}/match/")
        self.assertEqual(res.status_code, status.HTTP_404_NOT_FOUND)

    def test_owner_gets_explainable_match_result(self):
        self.client.force_authenticate(user=self.user_a)
        res = self.client.get(f"/api/resumes/{self.resume_a.id}/match/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json()
        self.assertTrue(data["available"])
        self.assertIn("Python", data["matchedSkills"])
        self.assertIn("Django", data["matchedSkills"])
        self.assertIn("React", data["matchedSkills"])
        self.assertIn("Kubernetes", data["missingSkills"])
        self.assertIn("CI/CD", data["missingSkills"])
        self.assertIsInstance(data["matchScore"], int)
        self.assertGreaterEqual(data["matchScore"], 0)
        self.assertLessEqual(data["matchScore"], 100)

    def test_scanned_pdf_returns_unavailable_state(self):
        self.client.force_authenticate(user=self.user_a)
        res = self.client.get(f"/api/resumes/{self.scanned_resume_a.id}/match/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json()
        self.assertFalse(data["available"])
        self.assertEqual(data["reason"], "no_extractable_text")
        self.assertIsNone(data["matchScore"])


class ResumeImprovementTests(TestCase):
    def setUp(self):
        self.temp_dir = tempfile.TemporaryDirectory()
        self.override = override_settings(
            MEDIA_ROOT=self.temp_dir.name,
            GROQ_API_KEY="test-key",
        )
        self.override.enable()

        self.client = APIClient()
        self.user_a = User.objects.create_user(username="alice", password="password123")
        self.user_b = User.objects.create_user(username="bob", password="password123")

        self.pdf_bytes = _create_pdf_bytes(
            "Alice Engineer. Worked on Python and Django APIs. Built web app."
        )
        self.resume_a = Resume.objects.create(
            user=self.user_a,
            pdf_file=SimpleUploadedFile("alice.pdf", self.pdf_bytes, content_type="application/pdf"),
            company_name="Acme Corp",
            job_title="Backend Engineer",
            job_description="Seeking Python, Django, Kubernetes, and scalability experience.",
            feedback={"overallScore": 75},
        )

        self.scanned_resume = Resume.objects.create(
            user=self.user_a,
            pdf_file=SimpleUploadedFile("scan.pdf", _create_pdf_bytes(""), content_type="application/pdf"),
            company_name="Beta Corp",
            job_title="Backend Engineer",
            job_description="Python required.",
        )

    def tearDown(self):
        self.override.disable()
        self.temp_dir.cleanup()

    def test_extract_json_object_strips_markdown_and_rejects_invalid(self):
        fenced = '```json\n{"summary": {"original": "a", "improved": "b", "reason": "c"}}\n```'
        parsed = _extract_json_object(fenced)
        self.assertEqual(parsed["summary"]["improved"], "b")

        with self.assertRaises(ImprovementServiceError) as ctx:
            _extract_json_object("not valid json at all")
        self.assertEqual(ctx.exception.status_code, 502)

    def test_improve_requires_auth_and_ownership(self):
        unauth = self.client.post(f"/api/resumes/{self.resume_a.id}/improve/")
        self.assertEqual(unauth.status_code, status.HTTP_401_UNAUTHORIZED)

        self.client.force_authenticate(user=self.user_b)
        other = self.client.post(f"/api/resumes/{self.resume_a.id}/improve/")
        self.assertEqual(other.status_code, status.HTTP_404_NOT_FOUND)

    def test_improve_scanned_pdf_returns_unavailable(self):
        self.client.force_authenticate(user=self.user_a)
        res = self.client.post(f"/api/resumes/{self.scanned_resume.id}/improve/")
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json()
        self.assertFalse(data["available"])
        self.assertEqual(data["reason"], "no_extractable_text")

    @patch("analysis.improvement_service.Groq")
    def test_improve_success_preserves_pdf_and_feedback(self, mock_groq_cls):
        mock_payload = {
            "summary": {
                "original": "Worked on Python and Django APIs.",
                "improved": "Backend Engineer experienced in building Python and Django REST APIs.",
                "reason": "Highlights role alignment cleanly without adding unverified claims.",
            },
            "bulletRewrites": [
                {
                    "section": "Experience",
                    "original": "Built web app.",
                    "improved": "Developed and maintained a Python and Django web application.",
                    "reason": "Uses stronger action verb and specifies actual stack.",
                }
            ],
            "missingSkillRecommendations": [
                {
                    "skill": "Kubernetes",
                    "guidance": "Mention Kubernetes only if you have container orchestration experience.",
                }
            ],
            "keywordRecommendations": [
                {
                    "keyword": "scalability",
                    "suggestion": "Describe any load or scaling work in your API bullet points.",
                }
            ],
            "sectionImprovements": [
                {
                    "section": "Skills",
                    "recommendation": "Group backend languages and frameworks clearly.",
                }
            ],
        }

        mock_client = MagicMock()
        mock_client.chat.completions.create.return_value = SimpleNamespace(
            choices=[SimpleNamespace(message=SimpleNamespace(content=json.dumps(mock_payload)))]
        )
        mock_groq_cls.return_value = mock_client

        self.client.force_authenticate(user=self.user_a)
        res = self.client.post(
            f"/api/resumes/{self.resume_a.id}/improve/",
            {"focus": "Emphasize backend APIs"},
            format="json",
        )
        self.assertEqual(res.status_code, status.HTTP_200_OK)
        data = res.json()
        self.assertTrue(data["available"])
        self.assertIn("Python", data["possessedSkills"])
        self.assertIn("Kubernetes", data["missingSkills"])
        self.assertEqual(len(data["bulletRewrites"]), 1)

        # Verify original PDF and existing feedback were not modified
        self.resume_a.refresh_from_db()
        self.assertEqual(self.resume_a.feedback, {"overallScore": 75})
        with open(self.resume_a.pdf_file.path, "rb") as f:
            self.assertEqual(f.read(), self.pdf_bytes)

    @patch("analysis.improvement_service.Groq")
    def test_improve_handles_rate_limit_and_timeout(self, mock_groq_cls):
        mock_client = MagicMock()
        mock_client.chat.completions.create.side_effect = APITimeoutError(request=MagicMock())
        mock_groq_cls.return_value = mock_client

        self.client.force_authenticate(user=self.user_a)
        timeout_res = self.client.post(f"/api/resumes/{self.resume_a.id}/improve/")
        self.assertEqual(timeout_res.status_code, status.HTTP_504_GATEWAY_TIMEOUT)
        self.assertIn("error", timeout_res.json())

        mock_response = MagicMock()
        mock_response.status_code = 429
        mock_client.chat.completions.create.side_effect = RateLimitError(
            message="rate limit",
            response=mock_response,
            body=None,
        )
        rate_res = self.client.post(f"/api/resumes/{self.resume_a.id}/improve/")
        self.assertEqual(rate_res.status_code, status.HTTP_429_TOO_MANY_REQUESTS)
        self.assertIn("error", rate_res.json())
