import React from "react";

interface Suggestion {
  type: "good" | "improve";
  tip: string;
}

interface ATSProps {
  score: number;
  suggestions: Suggestion[];
}

const CheckIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="#059669"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0 mt-0.5"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const AlertIcon = () => (
  <svg
    width="16"
    height="16"
    viewBox="0 0 24 24"
    fill="none"
    stroke="#d97706"
    strokeWidth="2.5"
    strokeLinecap="round"
    strokeLinejoin="round"
    className="shrink-0 mt-0.5"
  >
    <circle cx="12" cy="12" r="10" />
    <line x1="12" y1="8" x2="12" y2="12" />
    <line x1="12" y1="16" x2="12.01" y2="16" />
  </svg>
);

const ATS: React.FC<ATSProps> = ({ score, suggestions }) => {
  const safeScore =
    typeof score === "number" && !Number.isNaN(score)
      ? Math.max(0, Math.min(100, Math.round(score)))
      : 0;

  const safeSuggestions = Array.isArray(suggestions) ? suggestions : [];

  const status =
    safeScore >= 70
      ? { label: "Strong", bg: "#d1fae5", color: "#059669" }
      : safeScore >= 45
      ? { label: "Good Start", bg: "#fef3c7", color: "#d97706" }
      : { label: "Needs Improvement", bg: "#fee2e2", color: "#dc2626" };

  return (
    <div className="analysis-card">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-[#f0f1f5]">
        <div className="flex items-center gap-3">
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
              <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
              <polyline points="14 2 14 8 20 8" />
              <path d="m9 15 2 2 4-4" />
            </svg>
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#1a1d2e] m-0">
              ATS Compatibility Estimate
            </h2>
            <p className="text-xs text-[#6b7280] m-0 mt-0.5">
              Estimated readability &amp; keyword alignment for automated parsers
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <span
            className="text-xs font-semibold px-2.5 py-1 rounded-full"
            style={{ backgroundColor: status.bg, color: status.color }}
          >
            {status.label}
          </span>
          <span className="text-lg font-extrabold text-[#1a1d2e] tabular-nums">
            {safeScore}/100
          </span>
        </div>
      </div>

      {/* Tips List */}
      {safeSuggestions.length > 0 ? (
        <div className="mt-4 space-y-2.5">
          {safeSuggestions.map((suggestion, index) => {
            const isGood = suggestion.type === "good";
            return (
              <div
                key={index}
                className={`flex items-start gap-3 p-3 rounded-xl border ${
                  isGood
                    ? "bg-emerald-50/60 border-emerald-200/80"
                    : "bg-amber-50/60 border-amber-200/80"
                }`}
              >
                {isGood ? <CheckIcon /> : <AlertIcon />}
                <p className="text-sm text-[#1a1d2e] leading-relaxed m-0">
                  {suggestion.tip}
                </p>
              </div>
            );
          })}
        </div>
      ) : (
        <p className="text-sm text-[#6b7280] mt-4 m-0">
          No specific ATS observations were returned for this analysis.
        </p>
      )}

      {/* Disclaimer */}
      <p className="text-xs text-[#9ca3af] mt-4 pt-3 border-t border-[#f0f1f5] m-0">
        Note: Automated screening systems vary by employer. Use these
        observations as guidance rather than a guarantee of ATS passage.
      </p>
    </div>
  );
};

export default ATS;
