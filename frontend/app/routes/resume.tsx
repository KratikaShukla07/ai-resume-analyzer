import { Link, useNavigate, useParams } from "react-router";
import { useEffect, useState, useCallback } from "react";
import type {
  Feedback,
  JobMatchResult,
  Resume,
  ResumeImprovementResult,
} from "~/types";
import DashboardSidebar from "~/components/DashboardSidebar";
import Summary from "~/components/Summary";
import ATS from "~/components/ATS";
import Details from "~/components/Details";
import JobMatchPanel from "~/components/JobMatchPanel";
import ImprovementPanel from "~/components/ImprovementPanel";
import {
  getResume,
  getJobMatch,
  generateResumeImprovements,
  fetchFile,
  deleteResume,
  isAuthenticated,
} from "~/lib/api";

export const meta = () => [
  { title: "HireLens AI | Analysis Report" },
  {
    name: "description",
    content: "Detailed AI-powered resume analysis report, ATS estimate, and recommendations.",
  },
];

type MobileTab = "overview" | "match" | "improve" | "details" | "recommendations";

interface FeedbackItem {
  category: string;
  type: "good" | "improve";
  tip: string;
  explanation?: string;
}

const formatDate = (isoString?: string): string => {
  if (!isoString) return "";
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const collectFeedbackItems = (feedback: Feedback): FeedbackItem[] => {
  const items: FeedbackItem[] = [];

  const pushTips = (
    category: string,
    tips?: { type: "good" | "improve"; tip: string; explanation?: string }[]
  ) => {
    if (!Array.isArray(tips)) return;
    for (const item of tips) {
      if (item && (item.type === "good" || item.type === "improve") && item.tip) {
        items.push({
          category,
          type: item.type,
          tip: item.tip,
          explanation: item.explanation,
        });
      }
    }
  };

  pushTips("ATS Compatibility", feedback?.ATS?.tips);
  pushTips("Content Quality", feedback?.content?.tips);
  pushTips("Resume Structure", feedback?.structure?.tips);
  pushTips("Skills Relevance", feedback?.skills?.tips);
  pushTips("Tone & Writing Style", feedback?.toneAndStyle?.tips);

  return items;
};

const ResumePage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [resume, setResume] = useState<Resume | null>(null);
  const [resumeUrl, setResumeUrl] = useState<string>("");
  const [pdfError, setPdfError] = useState<boolean>(false);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [jobMatch, setJobMatch] = useState<JobMatchResult | null>(null);
  const [matchLoading, setMatchLoading] = useState(true);
  const [matchError, setMatchError] = useState<string | null>(null);
  const [improvementsData, setImprovementsData] = useState<ResumeImprovementResult | null>(null);
  const [improvementsLoading, setImprovementsLoading] = useState(false);
  const [improvementsError, setImprovementsError] = useState<string | null>(null);
  const [mobileTab, setMobileTab] = useState<MobileTab>("overview");
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    if (!isAuthenticated()) {
      navigate(`/auth?next=/resume/${id}`, { replace: true });
    }
  }, [navigate, id]);

  const loadData = useCallback(async () => {
    if (!id) return;
    setLoading(true);
    setLoadError(null);
    setPdfError(false);

    let createdUrl = "";

    try {
      const data = await getResume(id);
      setResume(data);

      if (data.resumePath) {
        try {
          const resumeBlob = await fetchFile(data.resumePath);
          const pdfBlob = new Blob([resumeBlob], { type: "application/pdf" });
          createdUrl = URL.createObjectURL(pdfBlob);
          setResumeUrl(createdUrl);
        } catch {
          setPdfError(true);
        }
      }
    } catch (err) {
      setLoadError((err as Error).message || "Failed to load analysis report.");
    } finally {
      setLoading(false);
    }

    return createdUrl;
  }, [id]);

  const loadJobMatch = useCallback(async () => {
    if (!id) return;
    setMatchLoading(true);
    setMatchError(null);
    try {
      const matchData = await getJobMatch(id);
      setJobMatch(matchData);
    } catch (err) {
      setMatchError((err as Error).message || "Failed to load job description match.");
    } finally {
      setMatchLoading(false);
    }
  }, [id]);

  useEffect(() => {
    loadJobMatch();
  }, [loadJobMatch]);

  const handleGenerateImprovements = useCallback(
    async (focus?: string) => {
      if (!id) return;
      setImprovementsLoading(true);
      setImprovementsError(null);
      try {
        const result = await generateResumeImprovements(id, focus);
        setImprovementsData(result);
      } catch (err) {
        setImprovementsError(
          (err as Error).message || "Failed to generate resume improvements."
        );
      } finally {
        setImprovementsLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    let active = true;
    let objectUrl = "";

    loadData().then((url) => {
      if (url) {
        if (active) {
          objectUrl = url;
        } else {
          URL.revokeObjectURL(url);
        }
      }
    });

    return () => {
      active = false;
      if (objectUrl) {
        URL.revokeObjectURL(objectUrl);
      }
    };
  }, [loadData]);

  const handleDelete = async () => {
    if (!id) return;
    setDeleting(true);
    try {
      await deleteResume(id);
      navigate("/", { replace: true });
    } catch (err) {
      setLoadError((err as Error).message || "Failed to delete resume.");
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const feedback = resume?.feedback ?? null;
  const allItems = feedback ? collectFeedbackItems(feedback) : [];
  const strengths = allItems.filter((item) => item.type === "good");
  const improvements = allItems.filter((item) => item.type === "improve");
  const skillTips = Array.isArray(feedback?.skills?.tips) ? feedback.skills.tips : [];
  const uploadedDate = formatDate(resume?.uploadedAt);

  const JobInfoCard = () => (
    <div className="analysis-card">
      <p className="text-xs font-bold uppercase tracking-wider text-[#9ca3af] mb-3 m-0">
        Target Application
      </p>
      <div className="flex items-start gap-3">
        <div className="resume-company-icon">
          {resume?.companyName?.charAt(0).toUpperCase() || "R"}
        </div>
        <div className="min-w-0 flex-1">
          <h3 className="text-base font-bold text-[#1a1d2e] m-0 truncate">
            {resume?.companyName || "Untitled Company"}
          </h3>
          <p className="text-sm text-[#6b7280] m-0 mt-0.5 truncate">
            {resume?.jobTitle || "Untitled Position"}
          </p>
          {uploadedDate && (
            <p className="text-xs text-[#9ca3af] m-0 mt-1.5">
              Uploaded {uploadedDate}
            </p>
          )}
        </div>
      </div>
    </div>
  );

  const StrengthsAndImprovementsCard = () => (
    <div className="analysis-card">
      <div className="pb-3 mb-4 border-b border-[#f0f1f5]">
        <h2 className="text-lg font-bold text-[#1a1d2e] m-0">
          Strengths &amp; Areas to Improve
        </h2>
        <p className="text-xs text-[#6b7280] mt-0.5 m-0">
          Summary of positive findings and gaps identified across your resume
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Strengths */}
        <div className="rounded-xl bg-emerald-50/50 border border-emerald-200/80 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#065f46] m-0">
              Resume Strengths
            </h3>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#d1fae5] text-[#065f46]">
              {strengths.length}
            </span>
          </div>
          {strengths.length > 0 ? (
            <ul className="space-y-2.5 m-0 p-0 list-none">
              {strengths.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-sm text-[#1a1d2e]">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#059669"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="shrink-0 mt-1"
                  >
                    <polyline points="20 6 9 17 4 12" />
                  </svg>
                  <div>
                    <span className="font-medium leading-snug">{item.tip}</span>
                    <span className="block text-xs text-[#6b7280] mt-0.5">
                      {item.category}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#6b7280] m-0">
              No specific strengths highlighted in this report.
            </p>
          )}
        </div>

        {/* Areas Requiring Improvement */}
        <div className="rounded-xl bg-amber-50/50 border border-amber-200/80 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#92400e] m-0">
              Areas Requiring Improvement
            </h3>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e]">
              {improvements.length}
            </span>
          </div>
          {improvements.length > 0 ? (
            <ul className="space-y-2.5 m-0 p-0 list-none">
              {improvements.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-sm text-[#1a1d2e]">
                  <svg
                    width="15"
                    height="15"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="#d97706"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    className="shrink-0 mt-1"
                  >
                    <circle cx="12" cy="12" r="10" />
                    <line x1="12" y1="8" x2="12" y2="12" />
                    <line x1="12" y1="16" x2="12.01" y2="16" />
                  </svg>
                  <div>
                    <span className="font-medium leading-snug">{item.tip}</span>
                    <span className="block text-xs text-[#6b7280] mt-0.5">
                      {item.category}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="text-xs text-[#6b7280] m-0">
              No major improvement areas flagged in this report.
            </p>
          )}
        </div>
      </div>
    </div>
  );

  const SkillsAndKeywordsCard = () => (
    <div className="analysis-card">
      <div className="flex items-center justify-between gap-3 pb-3 mb-4 border-b border-[#f0f1f5]">
        <div>
          <h2 className="text-lg font-bold text-[#1a1d2e] m-0">
            Skills &amp; Keywords Feedback
          </h2>
          <p className="text-xs text-[#6b7280] mt-0.5 m-0">
            Skills and keyword observations directly from the AI evaluation
          </p>
        </div>
        {feedback?.skills?.score !== undefined && (
          <span className="text-sm font-bold text-[#4f46e5] bg-[#eef2ff] px-3 py-1 rounded-full tabular-nums">
            {Math.round(feedback.skills.score)}/100
          </span>
        )}
      </div>

      {skillTips.length > 0 ? (
        <div className="space-y-3">
          {skillTips.map((item, idx) => {
            const isGood = item.type === "good";
            return (
              <div
                key={idx}
                className="p-3.5 rounded-xl bg-[#f9fafc] border border-[#eef0f6]"
              >
                <div className="flex items-center justify-between gap-2 mb-1">
                  <span className="text-sm font-semibold text-[#1a1d2e]">
                    {item.tip}
                  </span>
                  <span
                    className="text-xs font-semibold px-2 py-0.5 rounded-full shrink-0"
                    style={{
                      backgroundColor: isGood ? "#d1fae5" : "#fef3c7",
                      color: isGood ? "#065f46" : "#92400e",
                    }}
                  >
                    {isGood ? "Matched" : "Gap / Improve"}
                  </span>
                </div>
                {item.explanation && (
                  <p className="text-sm text-[#4b5563] m-0 leading-relaxed">
                    {item.explanation}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-[#6b7280] m-0">
          No specific skills or keyword observations were returned for this resume.
        </p>
      )}
    </div>
  );

  const RecommendationsCard = () => (
    <div className="analysis-card">
      <div className="pb-3 mb-4 border-b border-[#f0f1f5]">
        <h2 className="text-lg font-bold text-[#1a1d2e] m-0">
          Actionable Recommendations
        </h2>
        <p className="text-xs text-[#6b7280] mt-0.5 m-0">
          Concrete next steps derived from the AI analysis to strengthen your application
        </p>
      </div>

      {improvements.length > 0 ? (
        <div className="space-y-3">
          {improvements.map((item, idx) => (
            <div
              key={idx}
              className="flex items-start gap-3 p-4 rounded-xl bg-[#f7f8fc] border border-[#e5e7eb]"
            >
              <span className="w-6 h-6 rounded-full bg-[#eef2ff] text-[#4f46e5] text-xs font-bold flex items-center justify-center shrink-0 mt-0.5">
                {idx + 1}
              </span>
              <div className="flex-1 min-w-0">
                <div className="flex flex-wrap items-center gap-2 mb-1">
                  <h3 className="text-sm font-semibold text-[#1a1d2e] m-0">
                    {item.tip}
                  </h3>
                  <span className="text-xs font-medium text-[#6366f1] bg-[#eef2ff] px-2 py-0.5 rounded-full">
                    {item.category}
                  </span>
                </div>
                {item.explanation && (
                  <p className="text-sm text-[#4b5563] m-0 leading-relaxed">
                    {item.explanation}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : (
        <p className="text-sm text-[#6b7280] m-0">
          No additional recommendations were returned. Your resume scored well across the evaluated areas.
        </p>
      )}
    </div>
  );

  const PdfPreviewCard = () => (
    <div className="analysis-card">
      <p className="text-xs font-bold uppercase tracking-wider text-[#9ca3af] mb-3 m-0">
        Uploaded Resume PDF
      </p>
      {resumeUrl ? (
        <iframe
          src={resumeUrl}
          className="analysis-pdf-frame"
          title="Resume PDF preview"
        />
      ) : pdfError ? (
        <div className="p-8 text-center rounded-xl bg-[#f7f8fc] border border-dashed border-[#e5e7eb]">
          <p className="text-sm text-[#6b7280] m-0">
            PDF preview could not be loaded.
          </p>
        </div>
      ) : (
        <div className="skeleton w-full h-[480px] rounded-xl" />
      )}
    </div>
  );

  return (
    <div className="dashboard-layout">
      <DashboardSidebar />

      <main className="dashboard-content">
        {/* Top Navigation & Header */}
        <header className="dashboard-topbar">
          <div>
            <Link
              to="/"
              className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6366f1] hover:text-[#4f46e5] no-underline mb-2"
            >
              <svg
                width="16"
                height="16"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <polyline points="15 18 9 12 15 6" />
              </svg>
              Back to Dashboard
            </Link>
            <h1 className="dashboard-title">
              {resume?.jobTitle
                ? `${resume.jobTitle} — Analysis Report`
                : "Resume Analysis Report"}
            </h1>
            {resume && (
              <p className="text-sm text-[#6b7280] mt-1 m-0">
                {resume.companyName || "Untitled Company"}
                {uploadedDate ? ` • Uploaded ${uploadedDate}` : ""}
              </p>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link to="/upload" className="dashboard-primary-button">
              Analyze Another
            </Link>

            {resume && !loading && (
              !confirmDelete ? (
                <button
                  type="button"
                  onClick={() => setConfirmDelete(true)}
                  className="resume-delete-btn"
                  style={{ flex: "none", padding: "10px 14px" }}
                >
                  Delete
                </button>
              ) : (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleDelete}
                    disabled={deleting}
                    className="resume-delete-btn confirm"
                    style={{ flex: "none", padding: "10px 14px" }}
                  >
                    {deleting ? "Deleting..." : "Confirm Delete"}
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmDelete(false)}
                    disabled={deleting}
                    className="resume-cancel-btn"
                    style={{ flex: "none", padding: "10px 14px" }}
                  >
                    Cancel
                  </button>
                </div>
              )
            )}
          </div>
        </header>

        {/* Loading State */}
        {loading && (
          <div className="space-y-5">
            <div className="analysis-card">
              <div className="flex items-center gap-6">
                <div className="skeleton w-32 h-32 rounded-full shrink-0" />
                <div className="flex-1 space-y-3">
                  <div className="skeleton h-6 w-48" />
                  <div className="skeleton h-4 w-full max-w-md" />
                  <div className="skeleton h-4 w-64" />
                </div>
              </div>
            </div>
            <div className="analysis-card space-y-3">
              <div className="skeleton h-5 w-40" />
              <div className="skeleton h-20 w-full rounded-xl" />
              <div className="skeleton h-20 w-full rounded-xl" />
            </div>
          </div>
        )}

        {/* Error State */}
        {!loading && loadError && (
          <div className="analysis-card text-center py-12">
            <p className="dashboard-error max-w-md mx-auto mb-4">{loadError}</p>
            <div className="flex items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => loadData()}
                className="dashboard-primary-button"
              >
                Retry
              </button>
              <Link to="/" className="back-button">
                Back to Dashboard
              </Link>
            </div>
          </div>
        )}

        {/* Empty / Pending Analysis State */}
        {!loading && !loadError && !feedback && (
          <div className="dashboard-empty">
            <h3>No analysis available yet</h3>
            <p>
              This resume was uploaded, but an AI analysis report has not been
              generated for it yet.
            </p>
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Link to="/upload" className="dashboard-primary-button">
                Upload &amp; Analyze Resume
              </Link>
              <Link to="/" className="back-button">
                Back to Dashboard
              </Link>
            </div>
          </div>
        )}

        {/* Main Report Content */}
        {!loading && !loadError && feedback && (
          <>
            {/* Mobile Tabs (< 1024px) */}
            <div className="analysis-mobile-tabs" role="tablist" aria-label="Analysis report sections">
              <button
                type="button"
                role="tab"
                aria-selected={mobileTab === "overview"}
                className={`analysis-mobile-tab ${mobileTab === "overview" ? "active" : ""}`}
                onClick={() => setMobileTab("overview")}
              >
                Overview
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobileTab === "match"}
                className={`analysis-mobile-tab ${mobileTab === "match" ? "active" : ""}`}
                onClick={() => setMobileTab("match")}
              >
                Job Match
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobileTab === "improve"}
                className={`analysis-mobile-tab ${mobileTab === "improve" ? "active" : ""}`}
                onClick={() => setMobileTab("improve")}
              >
                Improve
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobileTab === "details"}
                className={`analysis-mobile-tab ${mobileTab === "details" ? "active" : ""}`}
                onClick={() => setMobileTab("details")}
              >
                Detailed Feedback
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={mobileTab === "recommendations"}
                className={`analysis-mobile-tab ${mobileTab === "recommendations" ? "active" : ""}`}
                onClick={() => setMobileTab("recommendations")}
              >
                Recommendations
              </button>
            </div>

            {/* Mobile Tabbed View (< 1024px) */}
            <div className="lg:hidden space-y-5 fade-in">
              {mobileTab === "overview" && (
                <>
                  <JobInfoCard />
                  <Summary feedback={feedback} />
                  <ATS
                    score={feedback?.ATS?.score ?? 0}
                    suggestions={feedback?.ATS?.tips ?? []}
                  />
                </>
              )}

              {mobileTab === "match" && (
                <JobMatchPanel
                  data={jobMatch}
                  loading={matchLoading}
                  error={matchError}
                  onRetry={loadJobMatch}
                />
              )}

              {mobileTab === "improve" && (
                <ImprovementPanel
                  data={improvementsData}
                  loading={improvementsLoading}
                  error={improvementsError}
                  onGenerate={handleGenerateImprovements}
                />
              )}

              {mobileTab === "details" && (
                <>
                  <StrengthsAndImprovementsCard />
                  <SkillsAndKeywordsCard />
                  <Details feedback={feedback} />
                </>
              )}

              {mobileTab === "recommendations" && (
                <>
                  <RecommendationsCard />
                  <PdfPreviewCard />
                </>
              )}
            </div>

            {/* Desktop Split-Panel View (>= 1024px) */}
            <div className="hidden lg:grid analysis-split-layout fade-in">
              <div className="space-y-6 min-w-0">
                <Summary feedback={feedback} />
                <JobMatchPanel
                  data={jobMatch}
                  loading={matchLoading}
                  error={matchError}
                  onRetry={loadJobMatch}
                />
                <ImprovementPanel
                  data={improvementsData}
                  loading={improvementsLoading}
                  error={improvementsError}
                  onGenerate={handleGenerateImprovements}
                />
                <StrengthsAndImprovementsCard />
                <SkillsAndKeywordsCard />
                <ATS
                  score={feedback?.ATS?.score ?? 0}
                  suggestions={feedback?.ATS?.tips ?? []}
                />
                <RecommendationsCard />
                <Details feedback={feedback} />
              </div>

              <aside className="analysis-pdf-panel">
                <JobInfoCard />
                <PdfPreviewCard />
              </aside>
            </div>
          </>
        )}
      </main>
    </div>
  );
};

export default ResumePage;
