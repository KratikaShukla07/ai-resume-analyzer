# HireLens AI — Project Documentation

**Tagline:** See Your Potential. Match Your Future.

---

## 1. Problem Statement

Job seekers often submit resumes without knowing how well their document aligns with a target role, which technical skills or domain keywords are missing, or how to rewrite generic bullet points into impactful statements. Generic AI chat tools lack structured scoring, persistent resume history, deterministic job-matching transparency, and safeguards against fabricating candidate experience.

## 2. Objectives

- Provide an authenticated, multi-user platform for uploading, organizing, and analyzing PDF resumes against specific job descriptions.
- Deliver structured, multi-dimensional AI resume evaluations alongside clear disclaimers that AI scores are estimates rather than employer ATS decisions.
- Implement a deterministic, explainable Resume vs. Job Description matching engine separate from generative AI prose.
- Offer on-demand, non-fabricated, editable resume improvement drafts tailored to the target job.
- Support secure email/password authentication, legacy username compatibility, Google Sign-In, verified email updates, and password reset workflows.

## 3. System Architecture

HireLens AI uses a decoupled client-server architecture:

- **Frontend (`frontend/`)**: React 19 + React Router 7 + TypeScript + Tailwind CSS v4. Communicates with the backend exclusively via REST + JSON (`frontend/lib/api.ts`) using JWT Bearer authentication and automatic 401 token refresh.
- **Backend (`backend/`)**: Django + Django REST Framework organized into three focused apps:
  - `accounts`: Authentication, JWT issuance/rotation, Google OAuth verification, email verification, password reset, and profile management.
  - `resumes`: Resume storage, PDF upload validation, ownership-enforced CRUD, and authenticated file serving.
  - `analysis`: Groq AI resume evaluation (`ai_service.py`), deterministic JD matching (`matching_service.py`), and on-demand improvement drafting (`improvement_service.py`).

## 4. Database Design

- **`auth.User` (Django built-in)**: Stores `username`, `email`, `first_name`, `last_name`, hashed `password`, and `date_joined`.
- **`resumes.Resume`**:
  - `user` (`ForeignKey(User, on_delete=CASCADE)`)
  - `pdf_file` (`FileField(upload_to="resumes/pdfs/")`)
  - `company_name`, `job_title`, `job_description`
  - `feedback` (`JSONField(null=True, blank=True)`)
  - `uploaded_at` (`DateTimeField(auto_now_add=True)`)
- **`analysis.Analysis`**:
  - `resume` (`OneToOneField(Resume, on_delete=CASCADE)`)
  - `feedback` (`JSONField`)
  - `created_at` (`DateTimeField(auto_now_add=True)`)

## 5. Authentication Workflow

1. **Email & Username Login**: `POST /api/auth/login/` accepts either `identifier` (email or username) or `username` + `password`. Exact username lookup runs first (preserving legacy username-only accounts), followed by case-insensitive email lookup (`email__iexact`).
2. **Registration**: `POST /api/auth/register/` validates email format, enforces case-insensitive email uniqueness, runs Django's password validators, auto-generates a unique username if omitted, and issues SimpleJWT `access` (60 min) and `refresh` (7 days, rotating) tokens.
3. **Google Sign-In**: `POST /api/auth/google/` verifies the Google Identity Services ID token server-side via `google.oauth2.id_token.verify_oauth2_token` (signature, expiry, issuer, `aud`, and `email_verified=True`). Links only to uniquely matched verified emails and creates new OAuth users with unusable passwords.
4. **Password Management**: Changing a password via `POST /api/auth/change-password/` verifies the existing password (when `has_usable_password` is true), enforces Django validators, and rotates JWT tokens.

## 6. Email Workflow

- **Signed Single-Use Tokens**: Registration verification (`/api/auth/verify-email/`) and email change confirmation (`/api/auth/email-change/confirm/`) use `django.core.signing` (`TimestampSigner` with `EMAIL_VERIFICATION_TIMEOUT = 3600s`) combined with cache-backed single-use `jti` tracking and `old_email` verification.
- **Email Change**: Submitting a new email in Profile Settings never overwrites the existing email immediately; the account email updates only after the verification link is confirmed.
- **Password Reset**: `POST /api/auth/password-reset/` uses Django's stateless `default_token_generator` (`PASSWORD_RESET_TIMEOUT = 3600s`) and returns a generic `200` message to prevent account enumeration.
- **Rate Limiting**: Sensitive endpoints (`password_reset_request`, `email_change_request`, `resend_verification_email`) use DRF `ScopedRateThrottle` (`auth_sensitive: 15/hour`).
- **Delivery Modes**: Uses `console.EmailBackend` when `EMAIL_HOST` is unset (local development) and `smtp.EmailBackend` when SMTP environment variables are configured.

## 7. AI Integration

- **Provider & Model**: Groq API (`openai/gpt-oss-120b`) invoked from `backend/analysis/ai_service.py` and `backend/analysis/improvement_service.py` using `GROQ_API_KEY` from environment variables.
- **PDF Text Extraction**: PyMuPDF (`fitz`) extracts plain text from the stored PDF on the server; API keys are never exposed to the frontend.

## 8. Resume Analysis Methodology

- `analyze_resume_with_ai` prompts Groq for a strict JSON report covering `overallScore` and 5 dimensions (`ATS`, `content`, `structure`, `skills`, `toneAndStyle`), each with a 0–100 score and actionable tips.
- The frontend normalizes scores defensively, renders a circular progress ring and category breakdown cards, and displays an explicit **AI Estimate Notice** clarifying that scores do not predict actual employer ATS decisions.

## 9. Job Matching Methodology

- Implemented deterministically in `backend/analysis/matching_service.py` (no LLM calls):
  - **Skill Extraction**: Boundary-aware regexes (`(?<![a-zA-Z0-9_+#.])...(?![a-zA-Z0-9_+#])(?!\.[a-zA-Z0-9])`) supporting `C++`, `C#`, `.NET`, `Node.js`, `React.js`, `CI/CD`, and `Machine Learning` with alias normalization and false-positive guards (e.g., `Go` vs `"go"`, `ML` vs `"html"`).
  - **Keyword Analysis**: Extracts high-signal role/domain terms from the job description excluding stopwords and skill tokens.
  - **Scoring**: `70% Skills Match + 30% Keyword Alignment` when both are present, falling back to `100% Keyword Alignment` or `100% Skills Match`, or returning a clear `available: false` state for scanned PDFs or insufficient job descriptions.
  - **Framing**: Unmatched skills are labelled *"Not detected in your resume"* rather than claiming the candidate lacks them.

## 10. Resume Improvement Methodology

- Triggered on demand via `POST /api/resumes/<id>/improve/` when the user clicks **Generate Improvements**.
- Grounds the Groq prompt in the extracted PDF text plus real possessed/missing skills and keywords from `matching_service.py`, with strict anti-fabrication rules and bracketed placeholders (`[X%]`) for unverified metrics.
- Returns editable drafts for the professional summary and bullet-point rewrites with Copy and Reset controls; the original PDF and existing analysis feedback are never modified.

## 11. Security

- JWT authentication on all protected endpoints with `user=request.user` ownership enforcement on every resume, file-serving, match, and improvement endpoint.
- PDF uploads validate `.pdf` extension, `%PDF-` magic bytes, and 10 MB maximum file size; file serving checks against path traversal (`..`).
- Passwords are always hashed using Django's password hashers; secrets live strictly in `.env` files.
- CORS is restricted to explicitly configured origins (`CORS_ALLOWED_ORIGINS`).

## 12. Testing

- **Backend**: `python manage.py check` and `python manage.py test -v 2` covering `accounts` (email/username auth, Google OAuth, password reset, email verification, email change, profile/password rotation) and `analysis` (skill matching, alias normalization, 70/30 scoring, unavailable states, auth/ownership, improvement generation, rate-limit/timeout handling).
- **Frontend**: `npm run typecheck` (`react-router typegen && tsc`) and `npm run build`.

## 13. Limitations

- Scanned image-only PDFs without embedded text return an unavailable state for matching and improvements because OCR is not integrated.
- Local development uses SQLite and Django's console email backend unless PostgreSQL/SMTP are configured.
- Keyword matching uses exact normalized word matching rather than semantic embeddings.

## 14. Future Scope

- AI Resume Builder & PDF export of edited improvement drafts.
- Cover Letter Generator tailored to the target job description.
- Interview Preparation question generator based on resume gaps.
- Job Application Tracker for managing application stages and follow-ups.
