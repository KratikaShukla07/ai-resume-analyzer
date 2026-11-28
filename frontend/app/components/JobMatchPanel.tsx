import type { JobMatchResult } from "~/types";

interface JobMatchPanelProps {
  data: JobMatchResult | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}

const getMatchTone = (score: number) => {
  if (score >= 70) {
    return { color: "#059669", bg: "#d1fae5", label: "Strong Match" };
  }
  if (score >= 45) {
    return { color: "#d97706", bg: "#fef3c7", label: "Moderate Match" };
  }
  return { color: "#dc2626", bg: "#fee2e2", label: "Low Match" };
};

const getFormulaText = (data: JobMatchResult): string => {
  if (data.scoringMode === "weighted") {
    return "Calculated as 70% Skills Match + 30% Important Keyword Alignment.";
  }
  if (data.scoringMode === "skills_only") {
    return "Calculated as 100% Skills Match (no additional domain keywords detected).";
  }
  if (data.scoringMode === "keyword_only") {
    return "Calculated as 100% Keyword Alignment (no structured technical skills detected in the job description).";
  }
  return "";
};

const JobMatchPanel = ({ data, loading, error, onRetry }: JobMatchPanelProps) => {
  if (loading) {
    return (
      <div className="analysis-card space-y-4">
        <div className="flex items-center justify-between">
          <div className="skeleton h-6 w-56" />
          <div className="skeleton h-8 w-20 rounded-full" />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="skeleton h-20 w-full rounded-xl" />
          <div className="skeleton h-20 w-full rounded-xl" />
        </div>
        <div className="skeleton h-24 w-full rounded-xl" />
      </div>
    );
  }

  if (error) {
    return (
      <div className="analysis-card">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <h2 className="text-lg font-bold text-[#1a1d2e] m-0">
              Job Description Match
            </h2>
            <p className="text-sm text-[#dc2626] mt-1 m-0">{error}</p>
          </div>
          <button
            type="button"
            onClick={onRetry}
            className="dashboard-primary-button shrink-0"
          >
            Retry Match
          </button>
        </div>
      </div>
    );
  }

  if (!data || !data.available || data.matchScore === null) {
    return (
      <div className="analysis-card">
        <div className="flex items-start gap-3">
          <div
            className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: "#eef2ff", color: "#6366f1" }}
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#1a1d2e] m-0">
              Job Description Match Unavailable
            </h2>
            <p className="text-sm text-[#6b7280] mt-1 m-0 leading-relaxed">
              {data?.message ||
                "Insufficient resume or job description information to calculate a match score."}
            </p>
          </div>
        </div>
      </div>
    );
  }

  const score = Math.max(0, Math.min(100, Math.round(data.matchScore)));
  const tone = getMatchTone(score);
  const breakdown = data.scoreBreakdown;

  return (
    <div className="analysis-card space-y-6">
      {/* Header + Overall Match Score */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-[#f0f1f5]">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <h2 className="text-lg font-bold text-[#1a1d2e] m-0">
              Job Description Match
            </h2>
            <span
              className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
              style={{ backgroundColor: tone.bg, color: tone.color }}
            >
              {tone.label}
            </span>
          </div>
          <p className="text-xs text-[#6b7280] mt-1 m-0">
            {getFormulaText(data)}
          </p>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div
            className="w-16 h-16 rounded-full flex flex-col items-center justify-center"
            style={{ backgroundColor: tone.bg, color: tone.color }}
          >
            <span className="text-xl font-extrabold leading-none tabular-nums">
              {score}%
            </span>
            <span className="text-[10px] font-semibold mt-0.5">Match</span>
          </div>
        </div>
      </div>

      {/* Explainable Score Breakdown */}
      {breakdown && (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div className="analysis-category-card">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-sm font-semibold text-[#1a1d2e]">
                Skills Match ({breakdown.skillWeight}% weight)
              </span>
              <span className="text-xs font-bold text-[#4f46e5] tabular-nums">
                {breakdown.skillScore !== null ? `${breakdown.skillScore}%` : "N/A"}
              </span>
            </div>
            <div className="h-2 bg-[#eef0f6] rounded-full overflow-hidden mb-2">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${breakdown.skillScore ?? 0}%`,
                  backgroundColor: "#6366f1",
                }}
              />
            </div>
            <p className="text-xs text-[#6b7280] m-0">
              {breakdown.matchedSkillsCount} of {breakdown.totalJdSkills} job
              description skills detected in your resume
            </p>
          </div>

          <div className="analysis-category-card">
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-sm font-semibold text-[#1a1d2e]">
                Keyword Alignment ({breakdown.keywordWeight}% weight)
              </span>
              <span className="text-xs font-bold text-[#4f46e5] tabular-nums">
                {breakdown.keywordScore !== null ? `${breakdown.keywordScore}%` : "N/A"}
              </span>
            </div>
            <div className="h-2 bg-[#eef0f6] rounded-full overflow-hidden mb-2">
              <div
                className="h-full rounded-full transition-all duration-500"
                style={{
                  width: `${breakdown.keywordScore ?? 0}%`,
                  backgroundColor: "#8b5cf6",
                }}
              />
            </div>
            <p className="text-xs text-[#6b7280] m-0">
              {breakdown.matchedKeywordsCount} of {breakdown.totalJdKeywords} important
              role keywords found in your resume
            </p>
          </div>
        </div>
      )}

      {/* Skills Section: Matched vs Not Detected */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {/* Matched Skills */}
        <div className="rounded-xl bg-emerald-50/50 border border-emerald-200/80 p-4">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-bold text-[#065f46] m-0">
              Matched Skills
            </h3>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#d1fae5] text-[#065f46]">
              {data.matchedSkills.length}
            </span>
          </div>
          {data.matchedSkills.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {data.matchedSkills.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center gap-1 text-xs font-semibold px-2.5 py-1 rounded-full bg-[#d1fae5] text-[#065f46]"
                >
                  ✓ {skill}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#6b7280] m-0">
              No overlapping technical skills were detected between the job
              description and your resume.
            </p>
          )}
        </div>

        {/* Missing Skills (carefully framed) */}
        <div className="rounded-xl bg-amber-50/50 border border-amber-200/80 p-4">
          <div className="flex items-center justify-between mb-1.5">
            <h3 className="text-sm font-bold text-[#92400e] m-0">
              Not Detected in Your Resume
            </h3>
            <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e]">
              {data.missingSkills.length}
            </span>
          </div>
          <p className="text-[11px] text-[#6b7280] mb-3 m-0">
            Requested in the job description, but not found in your PDF text. You
            may already know some of these—consider listing them if applicable.
          </p>
          {data.missingSkills.length > 0 ? (
            <div className="flex flex-wrap gap-2">
              {data.missingSkills.map((skill) => (
                <span
                  key={skill}
                  className="inline-flex items-center text-xs font-semibold px-2.5 py-1 rounded-full bg-[#fef3c7] text-[#92400e]"
                >
                  {skill}
                </span>
              ))}
            </div>
          ) : (
            <p className="text-xs text-[#065f46] font-medium m-0">
              All detected job description skills are present in your resume.
            </p>
          )}
        </div>
      </div>

      {/* Important Keyword Analysis (Visually Distinct from Skills) */}
      <div className="rounded-xl bg-[#f7f8fc] border border-[#e5e7eb] p-4 space-y-4">
        <div>
          <h3 className="text-sm font-bold text-[#1a1d2e] m-0">
            Important Keyword Analysis
          </h3>
          <p className="text-xs text-[#6b7280] mt-0.5 m-0">
            Role and domain terminology from the job description (tracked separately
            from technical skills)
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div>
            <p className="text-xs font-semibold text-[#374151] mb-2 m-0">
              Matched Keywords ({data.matchedKeywords.length})
            </p>
            {data.matchedKeywords.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {data.matchedKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="text-xs font-medium px-2.5 py-1 rounded-lg bg-[#eef2ff] text-[#4f46e5] border border-[#c7d2fe]"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#9ca3af] m-0">None detected</p>
            )}
          </div>

          <div>
            <p className="text-xs font-semibold text-[#374151] mb-2 m-0">
              Missing Keywords ({data.missingKeywords.length})
            </p>
            {data.missingKeywords.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {data.missingKeywords.map((kw) => (
                  <span
                    key={kw}
                    className="text-xs font-medium px-2.5 py-1 rounded-lg bg-white text-[#6b7280] border border-[#e5e7eb]"
                  >
                    {kw}
                  </span>
                ))}
              </div>
            ) : (
              <p className="text-xs text-[#065f46] m-0">
                All important keywords covered
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Actionable Suggestions */}
      {data.suggestions.length > 0 && (
        <div className="space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-[#9ca3af] m-0">
            Match Improvement Suggestions
          </p>
          {data.suggestions.map((item, idx) => (
            <div
              key={idx}
              className="p-3.5 rounded-xl bg-[#f9fafc] border border-[#eef0f6]"
            >
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="text-sm font-semibold text-[#1a1d2e]">
                  {item.title}
                </span>
                <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-[#eef2ff] text-[#4f46e5]">
                  {item.category}
                </span>
              </div>
              <p className="text-xs text-[#4b5563] m-0 leading-relaxed">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

export default JobMatchPanel;
