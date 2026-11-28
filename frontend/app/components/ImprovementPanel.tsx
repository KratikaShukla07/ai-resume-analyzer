import { useEffect, useState } from "react";
import type { ResumeImprovementResult } from "~/types";

interface ImprovementPanelProps {
  data: ResumeImprovementResult | null;
  loading: boolean;
  error: string | null;
  onGenerate: (focus?: string) => void;
}

const CopyButton = ({ text, label = "Copy" }: { text: string; label?: string }) => {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    if (!text) return;
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API unavailable
    }
  };

  return (
    <button
      type="button"
      onClick={handleCopy}
      disabled={!text}
      className="px-2.5 py-1 rounded-lg border border-[#e5e7eb] bg-white text-xs font-semibold text-[#374151] hover:border-[#6366f1] hover:text-[#4f46e5] transition-colors cursor-pointer disabled:opacity-50"
    >
      {copied ? "Copied" : label}
    </button>
  );
};

const ImprovementPanel = ({
  data,
  loading,
  error,
  onGenerate,
}: ImprovementPanelProps) => {
  const [focusInput, setFocusInput] = useState("");
  const [summaryDraft, setSummaryDraft] = useState("");
  const [bulletDrafts, setBulletDrafts] = useState<string[]>([]);

  // Sync editable drafts whenever a new AI response arrives
  useEffect(() => {
    if (data && data.available) {
      setSummaryDraft(data.summary?.improved || "");
      setBulletDrafts(
        Array.isArray(data.bulletRewrites)
          ? data.bulletRewrites.map((b) => b.improved)
          : []
      );
    }
  }, [data]);

  const handleResetSummary = () => {
    if (data?.summary?.improved !== undefined) {
      setSummaryDraft(data.summary.improved);
    }
  };

  const handleResetBullet = (index: number) => {
    const originalSuggestion = data?.bulletRewrites?.[index]?.improved;
    if (originalSuggestion === undefined) return;
    setBulletDrafts((prev) =>
      prev.map((val, idx) => (idx === index ? originalSuggestion : val))
    );
  };

  const handleBulletChange = (index: number, value: string) => {
    setBulletDrafts((prev) =>
      prev.map((val, idx) => (idx === index ? value : val))
    );
  };

  return (
    <div className="analysis-card space-y-6">
      {/* Header & On-Demand Trigger */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-[#f0f1f5]">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-bold text-[#1a1d2e] m-0">
              AI Resume Improvement Assistant
            </h2>
            <span className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full bg-[#eef2ff] text-[#4f46e5]">
              Editable Drafts
            </span>
          </div>
          <p className="text-xs text-[#6b7280] mt-1 m-0">
            Tailored summary rewrites, stronger bullet points, and target-role
            recommendations without altering your original PDF.
          </p>
        </div>

        <button
          type="button"
          onClick={() => onGenerate(focusInput)}
          disabled={loading}
          className="dashboard-primary-button shrink-0 disabled:opacity-60"
        >
          {loading
            ? "Generating..."
            : data
            ? "Regenerate Improvements"
            : "Generate Improvements"}
        </button>
      </div>

      {/* Optional Focus Input */}
      <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-center">
        <input
          type="text"
          value={focusInput}
          onChange={(e) => setFocusInput(e.target.value)}
          placeholder="Optional focus (e.g., Emphasize backend APIs or leadership)"
          disabled={loading}
          aria-label="Optional improvement focus"
          className="text-sm"
        />
      </div>

      {/* Error State */}
      {error && (
        <div className="p-3.5 rounded-xl bg-[#fee2e2] border border-[#fecaca] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-sm text-[#dc2626] m-0">{error}</p>
          <button
            type="button"
            onClick={() => onGenerate(focusInput)}
            disabled={loading}
            className="px-3 py-1.5 rounded-lg bg-white border border-[#fca5a5] text-xs font-semibold text-[#dc2626] hover:bg-[#fff5f5] cursor-pointer shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Loading State */}
      {loading && (
        <div className="space-y-4">
          <div className="skeleton h-28 w-full rounded-xl" />
          <div className="skeleton h-32 w-full rounded-xl" />
          <div className="skeleton h-24 w-full rounded-xl" />
        </div>
      )}

      {/* Initial Idle State (before user clicks Generate) */}
      {!loading && !error && !data && (
        <div className="p-6 rounded-xl bg-[#f7f8fc] border border-dashed border-[#c7d2fe] text-center space-y-2">
          <p className="text-sm font-semibold text-[#1a1d2e] m-0">
            Ready to draft targeted improvements
          </p>
          <p className="text-xs text-[#6b7280] max-w-md mx-auto m-0 leading-relaxed">
            Click <strong>Generate Improvements</strong> above to rewrite weak
            bullets, refine your professional summary, and review missing skill
            recommendations. Your original PDF is never modified.
          </p>
        </div>
      )}

      {/* Unavailable State (e.g., scanned PDF) */}
      {!loading && data && !data.available && (
        <div className="p-4 rounded-xl bg-[#f7f8fc] border border-[#e5e7eb]">
          <p className="text-sm font-semibold text-[#1a1d2e] m-0">
            Improvement Drafts Unavailable
          </p>
          <p className="text-xs text-[#6b7280] mt-1 m-0 leading-relaxed">
            {data.message ||
              "Could not extract text from this resume to generate improvements."}
          </p>
        </div>
      )}

      {/* Generated Improvements Content */}
      {!loading && data && data.available && (
        <div className="space-y-6">
          {/* Truthfulness & Review Notice */}
          <div className="p-3 rounded-xl bg-[#eef2ff]/70 border border-[#c7d2fe] flex items-start gap-2.5">
            <svg
              width="16"
              height="16"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#4f46e5"
              strokeWidth="2"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="shrink-0 mt-0.5"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="12" y1="16" x2="12" y2="12" />
              <line x1="12" y1="8" x2="12.01" y2="8" />
            </svg>
            <p className="text-xs text-[#374151] leading-relaxed m-0">
              <strong>AI-Suggested Drafts:</strong> Review and edit every
              suggestion below before adding it to your resume. Replace any
              bracketed placeholders (like <code>[X%]</code>) with your own real
              metrics.
            </p>
          </div>

          {/* Skills Distinction: Possessed vs Missing */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl bg-emerald-50/50 border border-emerald-200/80 p-3.5">
              <p className="text-xs font-bold text-[#065f46] mb-2 m-0">
                Skills Already Detected in Your Resume ({data.possessedSkills.length})
              </p>
              {data.possessedSkills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {data.possessedSkills.map((skill) => (
                    <span
                      key={skill}
                      className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-[#d1fae5] text-[#065f46]"
                    >
                      ✓ {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#6b7280] m-0">
                  No structured skills detected.
                </p>
              )}
            </div>

            <div className="rounded-xl bg-amber-50/50 border border-amber-200/80 p-3.5">
              <p className="text-xs font-bold text-[#92400e] mb-2 m-0">
                Target Role Skills Not Detected ({data.missingSkills.length})
              </p>
              {data.missingSkills.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {data.missingSkills.map((skill) => (
                    <span
                      key={skill}
                      className="text-xs font-medium px-2.5 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-[#065f46] m-0">
                  All detected target skills are already in your resume.
                </p>
              )}
            </div>
          </div>

          {/* 1. Professional Summary Comparison */}
          <div className="space-y-3 pt-2 border-t border-[#f0f1f5]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-[#1a1d2e] m-0">
                  Professional Summary Improvement
                </h3>
                {data.summary?.reason && (
                  <p className="text-xs text-[#6b7280] mt-0.5 m-0">
                    {data.summary.reason}
                  </p>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetSummary}
                  className="px-2.5 py-1 rounded-lg border border-[#e5e7eb] bg-white text-xs font-semibold text-[#6b7280] hover:text-[#1a1d2e] cursor-pointer"
                >
                  Reset
                </button>
                <CopyButton text={summaryDraft} />
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div className="p-3.5 rounded-xl bg-[#f7f8fc] border border-[#e5e7eb]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#9ca3af] mb-1.5 m-0">
                  Original
                </p>
                <p className="text-sm text-[#4b5563] m-0 leading-relaxed whitespace-pre-wrap">
                  {data.summary?.original || "No summary section detected in resume."}
                </p>
              </div>

              <div className="p-3.5 rounded-xl bg-white border border-[#c7d2fe]">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#4f46e5] mb-1.5 m-0">
                  Improved Draft (Editable)
                </p>
                <textarea
                  rows={4}
                  value={summaryDraft}
                  onChange={(e) => setSummaryDraft(e.target.value)}
                  className="text-sm leading-relaxed"
                  aria-label="Editable improved professional summary"
                />
              </div>
            </div>
          </div>

          {/* 2. Experience & Project Bullet Rewrites */}
          {data.bulletRewrites.length > 0 && (
            <div className="space-y-3.5 pt-2 border-t border-[#f0f1f5]">
              <div>
                <h3 className="text-base font-bold text-[#1a1d2e] m-0">
                  Experience &amp; Project Bullet Rewrites
                </h3>
                <p className="text-xs text-[#6b7280] mt-0.5 m-0">
                  Original wording compared with editable action-oriented drafts
                </p>
              </div>

              <div className="space-y-4">
                {data.bulletRewrites.map((item, idx) => (
                  <div
                    key={idx}
                    className="p-4 rounded-xl bg-[#f9fafc] border border-[#eef0f6] space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-[#eef2ff] text-[#4f46e5]">
                        {item.section}
                      </span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleResetBullet(idx)}
                          className="px-2.5 py-1 rounded-lg border border-[#e5e7eb] bg-white text-xs font-semibold text-[#6b7280] hover:text-[#1a1d2e] cursor-pointer"
                        >
                          Reset
                        </button>
                        <CopyButton text={bulletDrafts[idx] ?? item.improved} />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="p-3 rounded-lg bg-white border border-[#e5e7eb]">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#9ca3af] mb-1 m-0">
                          Original
                        </p>
                        <p className="text-sm text-[#4b5563] m-0 leading-relaxed">
                          {item.original}
                        </p>
                      </div>

                      <div className="p-3 rounded-lg bg-white border border-[#c7d2fe]">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-[#4f46e5] mb-1 m-0">
                          Improved Draft (Editable)
                        </p>
                        <textarea
                          rows={3}
                          value={bulletDrafts[idx] ?? item.improved}
                          onChange={(e) => handleBulletChange(idx, e.target.value)}
                          className="text-sm leading-relaxed"
                          aria-label={`Editable bullet rewrite ${idx + 1}`}
                        />
                      </div>
                    </div>

                    {item.reason && (
                      <p className="text-xs text-[#6b7280] m-0">
                        <strong className="text-[#374151]">Why it&apos;s stronger:</strong>{" "}
                        {item.reason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 3. Missing Skills & Keyword Recommendations */}
          {(data.missingSkillRecommendations.length > 0 ||
            data.keywordRecommendations.length > 0) && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#f0f1f5]">
              {data.missingSkillRecommendations.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-[#1a1d2e] m-0">
                    Missing Skills Guidance
                  </h3>
                  {data.missingSkillRecommendations.map((rec, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-[#f7f8fc] border border-[#e5e7eb]"
                    >
                      <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded-full bg-[#fef3c7] text-[#92400e] mb-1">
                        {rec.skill}
                      </span>
                      <p className="text-xs text-[#4b5563] m-0 leading-relaxed">
                        {rec.guidance}
                      </p>
                    </div>
                  ))}
                </div>
              )}

              {data.keywordRecommendations.length > 0 && (
                <div className="space-y-2.5">
                  <h3 className="text-sm font-bold text-[#1a1d2e] m-0">
                    Relevant Keyword Recommendations
                  </h3>
                  {data.keywordRecommendations.map((rec, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-[#f7f8fc] border border-[#e5e7eb]"
                    >
                      <span className="inline-block text-xs font-semibold px-2 py-0.5 rounded-full bg-[#eef2ff] text-[#4f46e5] mb-1">
                        {rec.keyword}
                      </span>
                      <p className="text-xs text-[#4b5563] m-0 leading-relaxed">
                        {rec.suggestion}
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* 4. Section Presentation Improvements */}
          {data.sectionImprovements.length > 0 && (
            <div className="space-y-2.5 pt-2 border-t border-[#f0f1f5]">
              <h3 className="text-sm font-bold text-[#1a1d2e] m-0">
                Resume Section Improvements
              </h3>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {data.sectionImprovements.map((item, idx) => (
                  <div
                    key={idx}
                    className="analysis-category-card"
                  >
                    <p className="text-xs font-bold text-[#4f46e5] mb-1 m-0">
                      {item.section}
                    </p>
                    <p className="text-xs text-[#4b5563] m-0 leading-relaxed">
                      {item.recommendation}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export default ImprovementPanel;
