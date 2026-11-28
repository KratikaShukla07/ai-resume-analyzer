import type { Route } from "./+types/home";
import DashboardSidebar from "~/components/DashboardSidebar";
import ResumeCard from "~/components/ResumeCard";
import { Link, useNavigate } from "react-router";
import { useEffect, useState, useCallback } from "react";
import type { Resume } from "~/types";
import { isAuthenticated, listResumes, deleteResume, getCurrentUsername } from "~/lib/api";

export function meta({}: Route.MetaArgs) {
  return [
    { title: "HireLens AI | Dashboard" },
    { name: "description", content: "Track your resume performance and discover opportunities to improve your job applications." },
  ];
}

/* Stat card icon components */
const IconResume = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
    <polyline points="10 9 9 9 8 9" />
  </svg>
);

const IconAI = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <circle cx="12" cy="12" r="3" />
    <path d="M12 1v4M12 19v4M4.22 4.22l2.83 2.83M16.95 16.95l2.83 2.83M1 12h4M19 12h4M4.22 19.78l2.83-2.83M16.95 7.05l2.83-2.83" />
  </svg>
);

const IconScore = () => (
  <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <polyline points="22 12 18 12 15 21 9 3 6 12 2 12" />
  </svg>
);

/* Skeleton card for loading state */
const SkeletonCard = () => (
  <div className="skeleton-card">
    <div className="resume-card-top">
      <div className="skeleton" style={{ width: 44, height: 44, borderRadius: 12 }} />
      <div className="skeleton" style={{ width: 110, height: 24, borderRadius: 100 }} />
    </div>
    <div style={{ marginBottom: 20 }}>
      <div className="skeleton" style={{ width: "70%", height: 20, marginBottom: 8 }} />
      <div className="skeleton" style={{ width: "50%", height: 16, marginBottom: 6 }} />
      <div className="skeleton" style={{ width: "40%", height: 13 }} />
    </div>
    <div className="resume-score-section" style={{ marginBottom: 16 }}>
      <div>
        <div className="skeleton" style={{ width: 100, height: 14, marginBottom: 6 }} />
        <div className="skeleton" style={{ width: 80, height: 12 }} />
      </div>
      <div className="skeleton" style={{ width: 60, height: 60, borderRadius: "50%" }} />
    </div>
    <div className="skeleton" style={{ width: "100%", height: 40, borderRadius: 8 }} />
  </div>
);

export default function Home() {
  const navigate = useNavigate();
  const username = getCurrentUsername();

  const [resumes, setResumes] = useState<Resume[]>([]);
  const [loadingResumes, setLoadingResumes] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    if (!isAuthenticated()) {
      navigate("/auth?next=/", { replace: true });
    }
  }, [navigate]);

  const loadResumes = useCallback(async () => {
    setLoadingResumes(true);
    setLoadError(null);
    try {
      const resumesList = await listResumes();
      setResumes(resumesList);
    } catch (err) {
      setLoadError((err as Error).message);
    } finally {
      setLoadingResumes(false);
    }
  }, []);

  useEffect(() => {
    loadResumes();
  }, [loadResumes]);

  /* Computed stats from real data */
  const analyzedResumes = resumes.filter((r) => r.feedback !== null);
  const totalResumes = resumes.length;
  const totalAnalyzed = analyzedResumes.length;
  const averageScore =
    analyzedResumes.length > 0
      ? Math.round(
          analyzedResumes.reduce(
            (sum, r) => sum + (r.feedback?.overallScore ?? 0),
            0
          ) / analyzedResumes.length
        )
      : 0;

  /* Optimistic delete */
  const handleDelete = async (id: string) => {
    // Optimistically remove from UI
    const previous = resumes;
    setResumes((prev) => prev.filter((r) => r.id !== id));
    try {
      await deleteResume(id);
    } catch (err) {
      // Revert on error
      setResumes(previous);
      setLoadError("Failed to delete resume. Please try again.");
    }
  };

  const greeting = (): string => {
    const hour = new Date().getHours();
    if (hour < 12) return "Good morning";
    if (hour < 17) return "Good afternoon";
    return "Good evening";
  };

  return (
    <div className="dashboard-layout">
      <DashboardSidebar />

      <main className="dashboard-content">
        {/* Header */}
        <header className="dashboard-topbar">
          <div>
            <p className="dashboard-eyebrow">Workspace</p>
            <h1 className="dashboard-title">Dashboard</h1>
          </div>
          <Link to="/upload" className="dashboard-primary-button">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
            Analyze Resume
          </Link>
        </header>

        {/* Welcome banner */}
        <section className="dashboard-welcome">
          <div>
            <p className="dashboard-eyebrow">Your career, your next move</p>
            <h2>
              {greeting()}{username ? `, ${username}` : ""}!
            </h2>
            <p>
              Track your resume performance and discover opportunities to improve your job applications.
            </p>
          </div>
          <div className="dashboard-welcome-cta">
            <Link to="/upload" className="dashboard-primary-button">
              + Analyze New Resume
            </Link>
          </div>
        </section>

        {/* Stats — real data only */}
        <section className="dashboard-stats">
          <div className="stat-card">
            <div className="stat-card-icon" style={{ background: "#eef2ff", color: "#6366f1" }}>
              <IconResume />
            </div>
            <p>Total Resumes</p>
            <h3>{loadingResumes ? "—" : totalResumes}</h3>
            <span>Uploaded to your account</span>
          </div>

          <div className="stat-card">
            <div className="stat-card-icon" style={{ background: "#d1fae5", color: "#059669" }}>
              <IconAI />
            </div>
            <p>Analyses Completed</p>
            <h3>{loadingResumes ? "—" : totalAnalyzed}</h3>
            <span>AI-powered evaluations</span>
          </div>

          <div className="stat-card">
            <div className="stat-card-icon" style={{ background: "#fef3c7", color: "#d97706" }}>
              <IconScore />
            </div>
            <p>Average Score</p>
            <h3>{loadingResumes ? "—" : totalAnalyzed > 0 ? `${averageScore}/100` : "—"}</h3>
            <span>{totalAnalyzed > 0 ? "Across analyzed resumes" : "No analyses yet"}</span>
          </div>
        </section>

        {/* Resume grid */}
        <section>
          <div className="dashboard-section-heading">
            <div>
              <p className="dashboard-eyebrow">Your Activity</p>
              <h2>Recent Resumes</h2>
            </div>
            <div className="flex items-center gap-4">
              <Link to="/history" className="dashboard-text-link">
                View all history
              </Link>
              <Link to="/upload" className="dashboard-text-link">
                + Add resume
              </Link>
            </div>
          </div>

          {loadError && (
            <p className="dashboard-error">{loadError}</p>
          )}

          {loadingResumes && (
            <div className="dashboard-resume-grid">
              {[1, 2, 3].map((i) => (
                <SkeletonCard key={i} />
              ))}
            </div>
          )}

          {!loadingResumes && resumes.length > 0 && (
            <div className="dashboard-resume-grid">
              {resumes.map((resume) => (
                <ResumeCard
                  key={resume.id}
                  resume={resume}
                  onDelete={handleDelete}
                />
              ))}
            </div>
          )}

          {!loadingResumes && resumes.length === 0 && (
            <div className="dashboard-empty">
              <svg width="48" height="48" viewBox="0 0 24 24" fill="none" stroke="#c7d2fe" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round">
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                <polyline points="14 2 14 8 20 8" />
                <line x1="16" y1="13" x2="8" y2="13" />
                <line x1="16" y1="17" x2="8" y2="17" />
              </svg>
              <h3>No resumes uploaded yet</h3>
              <p>
                Upload your first resume and get AI-powered feedback to improve
                your chances with employers.
              </p>
              <Link to="/upload" className="dashboard-primary-button">
                Analyze Your First Resume
              </Link>
            </div>
          )}
        </section>
      </main>
    </div>
  );
}