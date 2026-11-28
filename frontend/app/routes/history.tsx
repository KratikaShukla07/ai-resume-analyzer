import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import DashboardSidebar from "~/components/DashboardSidebar";
import ResumeCard from "~/components/ResumeCard";
import { deleteResume, isAuthenticated, listResumes } from "~/lib/api";
import type { Resume } from "~/types";

export function meta() {
  return [
    { title: "HireLens AI | Resume History" },
    {
      name: "description",
      content: "Search, filter, and manage all your uploaded resumes and AI analysis reports.",
    },
  ];
}

type StatusFilter = "all" | "analyzed" | "pending";
type SortOrder = "newest" | "oldest" | "score_desc" | "score_asc";

export default function HistoryPage() {
  const navigate = useNavigate();

  const [resumes, setResumes] = useState<Resume[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ type: "success" | "error"; text: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [sortOrder, setSortOrder] = useState<SortOrder>("newest");

  const loadResumes = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await listResumes();
      setResumes(data);
    } catch (err) {
      setError((err as Error).message || "Failed to load resume history.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!isAuthenticated()) {
      navigate("/auth?next=/history", { replace: true });
      return;
    }
    loadResumes();
  }, [navigate, loadResumes]);

  const handleDelete = async (id: string) => {
    const previous = resumes;
    setResumes((prev) => prev.filter((r) => r.id !== id));
    setNotice(null);
    try {
      await deleteResume(id);
      setNotice({ type: "success", text: "Resume and analysis deleted." });
    } catch {
      setResumes(previous);
      setNotice({ type: "error", text: "Failed to delete resume. Please try again." });
    }
  };

  const filteredResumes = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();

    const filtered = resumes.filter((r) => {
      const matchesQuery =
        !query ||
        (r.companyName || "").toLowerCase().includes(query) ||
        (r.jobTitle || "").toLowerCase().includes(query);

      const hasFeedback = r.feedback !== null;
      const matchesStatus =
        statusFilter === "all" ||
        (statusFilter === "analyzed" && hasFeedback) ||
        (statusFilter === "pending" && !hasFeedback);

      return matchesQuery && matchesStatus;
    });

    return [...filtered].sort((a, b) => {
      const dateA = a.uploadedAt ? new Date(a.uploadedAt).getTime() : 0;
      const dateB = b.uploadedAt ? new Date(b.uploadedAt).getTime() : 0;
      const scoreA = a.feedback?.overallScore ?? -1;
      const scoreB = b.feedback?.overallScore ?? -1;

      if (sortOrder === "oldest") return dateA - dateB;
      if (sortOrder === "score_desc") return scoreB - scoreA;
      if (sortOrder === "score_asc") return scoreA - scoreB;
      return dateB - dateA;
    });
  }, [resumes, searchQuery, statusFilter, sortOrder]);

  return (
    <div className="dashboard-layout">
      <DashboardSidebar />

      <main className="dashboard-content">
        <header className="dashboard-topbar">
          <div>
            <p className="dashboard-eyebrow">Management</p>
            <h1 className="dashboard-title">Resume History</h1>
          </div>
          <Link to="/upload" className="dashboard-primary-button">
            + Analyze Resume
          </Link>
        </header>

        {/* Notification Banner */}
        {notice && (
          <div
            className={`mb-5 p-3.5 rounded-xl border flex items-center justify-between gap-3 text-sm ${
              notice.type === "success"
                ? "bg-emerald-50 border-emerald-200 text-[#065f46]"
                : "bg-[#fee2e2] border-[#fecaca] text-[#dc2626]"
            }`}
          >
            <span>{notice.text}</span>
            <button
              type="button"
              onClick={() => setNotice(null)}
              className="text-xs font-semibold underline bg-transparent border-none cursor-pointer text-current"
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Search, Filter & Sort Controls */}
        <section className="analysis-card mb-6">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-center">
            <div className="md:col-span-2">
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by company or job title..."
                aria-label="Search resumes"
              />
            </div>

            <div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
                aria-label="Filter by analysis status"
                className="w-full px-3.5 py-2.5 border border-[#e5e7eb] rounded-lg text-sm text-[#1a1d2e] bg-white outline-none focus:border-[#6366f1]"
              >
                <option value="all">All Statuses</option>
                <option value="analyzed">Analyzed Only</option>
                <option value="pending">Pending Analysis</option>
              </select>
            </div>

            <div>
              <select
                value={sortOrder}
                onChange={(e) => setSortOrder(e.target.value as SortOrder)}
                aria-label="Sort resumes"
                className="w-full px-3.5 py-2.5 border border-[#e5e7eb] rounded-lg text-sm text-[#1a1d2e] bg-white outline-none focus:border-[#6366f1]"
              >
                <option value="newest">Newest First</option>
                <option value="oldest">Oldest First</option>
                <option value="score_desc">Highest Score</option>
                <option value="score_asc">Lowest Score</option>
              </select>
            </div>
          </div>

          {!loading && !error && (
            <p className="text-xs text-[#6b7280] mt-3 mb-0">
              Showing {filteredResumes.length} of {resumes.length} resume
              {resumes.length === 1 ? "" : "s"}
            </p>
          )}
        </section>

        {/* Error State */}
        {error && (
          <div className="analysis-card text-center py-8 space-y-3">
            <p className="dashboard-error max-w-md mx-auto">{error}</p>
            <button
              type="button"
              onClick={loadResumes}
              className="dashboard-primary-button"
            >
              Retry
            </button>
          </div>
        )}

        {/* Loading State */}
        {loading && (
          <div className="dashboard-resume-grid">
            {[1, 2, 3].map((i) => (
              <div key={i} className="skeleton-card space-y-4">
                <div className="skeleton h-10 w-10 rounded-xl" />
                <div className="skeleton h-5 w-3/4" />
                <div className="skeleton h-14 w-full rounded-lg" />
              </div>
            ))}
          </div>
        )}

        {/* Results Grid */}
        {!loading && !error && filteredResumes.length > 0 && (
          <div className="dashboard-resume-grid">
            {filteredResumes.map((resume) => (
              <ResumeCard
                key={resume.id}
                resume={resume}
                onDelete={handleDelete}
              />
            ))}
          </div>
        )}

        {/* Empty / No Filter Matches State */}
        {!loading && !error && filteredResumes.length === 0 && (
          <div className="dashboard-empty">
            <h3>
              {resumes.length === 0
                ? "No resumes uploaded yet"
                : "No resumes match your filters"}
            </h3>
            <p>
              {resumes.length === 0
                ? "Upload your first resume to get AI-powered feedback and job matching."
                : "Try clearing your search query or switching the status filter."}
            </p>
            {resumes.length === 0 ? (
              <Link to="/upload" className="dashboard-primary-button">
                Analyze Your First Resume
              </Link>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery("");
                  setStatusFilter("all");
                }}
                className="dashboard-primary-button"
              >
                Reset Filters
              </button>
            )}
          </div>
        )}
      </main>
    </div>
  );
}
