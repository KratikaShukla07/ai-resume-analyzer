# HireLens AI

**See Your Potential. Match Your Future.**

HireLens AI is a full-stack AI-powered resume analysis, job description matching, and resume improvement platform built with **React 19**, **React Router 7**, **TypeScript**, **Tailwind CSS**, **Django**, and **Django REST Framework**.

---

## Features

- **Dashboard & Real-Time Metrics**: Tracks total uploaded resumes, completed analyses, and average score computed directly from backend data.
- **PDF Resume Upload & Preview**: Drag-and-drop PDF upload with server-side `.pdf`, magic-byte (`%PDF-`), and 10 MB size validation, plus authenticated PDF preview.
- **AI Resume Analysis Report**: Evaluates resumes against target job descriptions via Groq (`openai/gpt-oss-120b`) across **ATS Compatibility Estimate**, **Content Quality**, **Resume Structure**, **Skills Relevance**, and **Tone & Writing Style**, with strengths, improvement areas, and an explicit AI-estimate disclaimer.
- **Explainable Job Description Matching**: Deterministic skill extraction (boundary-aware regexes supporting `C++`, `C#`, `.NET`, `Node.js`, `React.js`, `CI/CD`, `Machine Learning`), alias normalization, separate important keyword analysis, and a transparent `70% Skills Match + 30% Keyword Alignment` formula.
- **AI Resume Improvement Assistant**: On-demand, non-fabricated summary and bullet-point rewrites with **Original vs. Improved** comparisons, editable drafts, Copy/Reset controls, and missing-skill/keyword guidance.
- **Authentication & Account Management**:
  - Case-insensitive email and legacy username login/registration with JWT (`Simple JWT`) and automatic token refresh.
  - Optional **Google Sign-In** (server-side ID token verification via `google-auth`).
  - **Forgot Password / Reset Password** with expiring tokens.
  - **Profile Settings** with personal info editing, verified email-change flow, password change/setup, and JWT rotation on password updates.
- **Resume History**: Searchable, filterable (`All` / `Analyzed` / `Pending`), and sortable resume management with 2-step delete confirmation.

---

## Technology Stack

- **Frontend**: React 19, React Router 7, TypeScript, Tailwind CSS v4, `react-dropzone`
- **Backend**: Django, Django REST Framework, `djangorestframework-simplejwt`, `django-cors-headers`, `google-auth`
- **AI & PDF Processing**: Groq API (`groq`), PyMuPDF (`fitz`)
- **Database**: SQLite (`backend/db.sqlite3` for local development)

---

## Architecture Overview

```text
ai-resume-analyzer-master/
├── backend/
│   ├── accounts/          # Auth, JWT login, Google OAuth, password reset, email verification, profile
│   ├── resumes/           # Resume model, upload validation, ownership-checked CRUD & PDF serving
│   ├── analysis/          # Groq AI review, deterministic JD matching, on-demand improvement drafts
│   └── core/              # Django settings, URL routing, CORS, DRF throttling & JWT config
├── frontend/
│   ├── app/routes/        # Dashboard (/), Auth (/auth), Upload (/upload), Report (/resume/:id),
│   │                      # History (/history), Profile (/profile), Reset/Verify routes
│   ├── app/components/    # DashboardSidebar, ResumeCard, Summary, ATS, Details, JobMatchPanel, ImprovementPanel
│   ├── lib/api.ts         # Centralized API client with automatic JWT refresh
│   └── types/index.d.ts   # Shared TypeScript interfaces
└── .env.example           # Environment variable placeholders
```

---

## Installation & Setup

### 1. Backend Setup

```powershell
cd backend
python -m venv venv
.\venv\Scripts\activate
pip install -r requirements.txt
python manage.py migrate
```

Create `backend/.env` based on [`.env.example`](.env.example) and set at least `DJANGO_SECRET_KEY` and `GROQ_API_KEY`.

Start the Django server:

```powershell
python manage.py runserver
```

### 2. Frontend Setup

```powershell
cd frontend
npm install
```

Optionally create `frontend/.env` with `VITE_GOOGLE_CLIENT_ID` if enabling Google Sign-In.

Start the frontend dev server:

```powershell
npm run dev
```

---

## Environment & Email Configuration

- **Local Development (Default)**: When `EMAIL_HOST` is empty, Django uses `console.EmailBackend`, printing verification and password-reset links directly to the Django server terminal.
- **Production SMTP**: Set `EMAIL_HOST`, `EMAIL_PORT`, `EMAIL_USE_TLS`, `EMAIL_HOST_USER`, `EMAIL_HOST_PASSWORD`, `DEFAULT_FROM_EMAIL`, and `FRONTEND_URL` in `backend/.env`.
- **CORS**: Local dev ports (`5173`, `5174`, `5175`) are allowed by default; add production origins via `CORS_ALLOWED_ORIGINS` (comma-separated).

---

## Core API Overview

- **Auth & Profile (`/api/auth/`)**:
  - `POST /api/auth/register/` — register with email (sends verification link)
  - `POST /api/auth/login/` — sign in with email or username
  - `POST /api/auth/refresh/` — refresh JWT access token
  - `POST /api/auth/google/` — sign in with verified Google ID token
  - `POST /api/auth/password-reset/` & `POST /api/auth/password-reset/confirm/`
  - `POST /api/auth/verify-email/` & `POST /api/auth/resend-verification/`
  - `POST /api/auth/email-change/` & `POST /api/auth/email-change/confirm/`
  - `GET, PATCH /api/auth/me/` — read/update personal information
  - `POST /api/auth/change-password/` — verify current password, update, and rotate JWTs
- **Resumes & Analysis (`/api/resumes/`)**:
  - `GET /api/resumes/` — list authenticated user's resumes
  - `POST /api/resumes/upload/` — upload validated PDF + job metadata
  - `GET /api/resumes/<id>/` — get resume & feedback
  - `DELETE /api/resumes/<id>/delete/` — delete owned resume & PDF
  - `POST /api/resumes/<id>/analyze/` — run Groq AI evaluation
  - `GET /api/resumes/<id>/match/` — compute deterministic JD match report
  - `POST /api/resumes/<id>/improve/` — generate editable AI improvement drafts
  - `GET /api/resumes/file/<path>/` — serve owned PDF securely

---

## Testing & Build

```powershell
# Backend checks & unit/API tests
cd backend
.\venv\Scripts\python.exe manage.py check
.\venv\Scripts\python.exe manage.py test -v 2

# Frontend typecheck & production build
cd ..\frontend
npm run typecheck
npm run build
```
## Acknowledgements

HireLens AI is an enhanced and extensively modified version of the original [AI Resume Analyzer](https://github.com/AnkitBarmola/ai-resume-analyzer), developed with permission from the original developer.

This version includes substantial enhancements to the user interface, authentication, AI-powered resume analysis, job description matching, resume improvement workflows, and overall user experience.