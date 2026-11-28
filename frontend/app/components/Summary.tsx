import type { Feedback } from "~/types";

interface SummaryProps {
  feedback: Feedback;
}

const getScoreTone = (score: number) => {
  if (score >= 70) {
    return {
      color: "#059669",
      bg: "#d1fae5",
      badgeText: "Strong",
      summaryText:
        "Your resume aligns well with the target role and presents your experience clearly.",
    };
  }
  if (score >= 45) {
    return {
      color: "#d97706",
      bg: "#fef3c7",
      badgeText: "Good Start",
      summaryText:
        "Your resume has a solid foundation, with several targeted improvements that can boost its impact.",
    };
  }
  return {
    color: "#dc2626",
    bg: "#fee2e2",
    badgeText: "Needs Work",
    summaryText:
      "Your resume needs significant updates to better highlight relevant qualifications and structure.",
  };
};

const clampScore = (val: unknown): number => {
  if (typeof val !== "number" || Number.isNaN(val)) return 0;
  return Math.max(0, Math.min(100, Math.round(val)));
};

const CircularScoreRing = ({ score }: { score: number }) => {
  const safeScore = clampScore(score);
  const tone = getScoreTone(safeScore);
  const size = 132;
  const strokeWidth = 10;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference - (safeScore / 100) * circumference;

  return (
    <div
      className="relative flex items-center justify-center shrink-0"
      style={{ width: size, height: size }}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="#eef0f6"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={tone.color}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: "stroke-dashoffset 0.7s ease-out" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-3xl font-extrabold tracking-tight text-[#1a1d2e] leading-none">
          {safeScore}
        </span>
        <span className="text-xs font-medium text-[#6b7280] mt-1">
          out of 100
        </span>
      </div>
    </div>
  );
};

interface CategoryCardProps {
  title: string;
  description: string;
  score: number;
}

const CategoryCard = ({ title, description, score }: CategoryCardProps) => {
  const safeScore = clampScore(score);
  const tone = getScoreTone(safeScore);

  return (
    <div className="analysis-category-card">
      <div className="flex items-start justify-between gap-2 mb-2.5">
        <div>
          <h3 className="text-sm font-semibold text-[#1a1d2e] leading-snug m-0">
            {title}
          </h3>
          <p className="text-xs text-[#6b7280] mt-0.5 m-0">{description}</p>
        </div>
        <span
          className="text-xs font-semibold px-2.5 py-0.5 rounded-full shrink-0"
          style={{ backgroundColor: tone.bg, color: tone.color }}
        >
          {tone.badgeText}
        </span>
      </div>

      <div className="flex items-center gap-3 mt-3">
        <div className="flex-1 h-2 bg-[#eef0f6] rounded-full overflow-hidden">
          <div
            className="h-full rounded-full transition-all duration-500"
            style={{ width: `${safeScore}%`, backgroundColor: tone.color }}
          />
        </div>
        <span className="text-sm font-bold text-[#1a1d2e] tabular-nums w-12 text-right">
          {safeScore}/100
        </span>
      </div>
    </div>
  );
};

const Summary = ({ feedback }: SummaryProps) => {
  const overallScore = clampScore(feedback?.overallScore);
  const tone = getScoreTone(overallScore);

  const categories = [
    {
      title: "ATS Compatibility",
      description: "Formatting, keyword alignment & parseability",
      score: clampScore(feedback?.ATS?.score),
    },
    {
      title: "Content Quality",
      description: "Impact, achievements & clarity of experience",
      score: clampScore(feedback?.content?.score),
    },
    {
      title: "Resume Structure",
      description: "Section organization & visual hierarchy",
      score: clampScore(feedback?.structure?.score),
    },
    {
      title: "Skills Relevance",
      description: "Alignment of technical & role skills",
      score: clampScore(feedback?.skills?.score),
    },
    {
      title: "Tone & Writing Style",
      description: "Professional phrasing & action verbs",
      score: clampScore(feedback?.toneAndStyle?.score),
    },
  ];

  return (
    <div className="analysis-card">
      {/* Overall Score Header */}
      <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-[#f0f1f5]">
        <CircularScoreRing score={overallScore} />
        <div className="flex-1 text-center sm:text-left">
          <div className="flex flex-wrap items-center justify-center sm:justify-start gap-2.5 mb-1.5">
            <h2 className="text-xl font-bold text-[#1a1d2e] m-0">
              Overall Resume Score
            </h2>
            <span
              className="text-xs font-semibold px-2.5 py-0.5 rounded-full"
              style={{ backgroundColor: tone.bg, color: tone.color }}
            >
              {tone.badgeText}
            </span>
          </div>
          <p className="text-sm text-[#6b7280] leading-relaxed m-0">
            {tone.summaryText}
          </p>
        </div>
      </div>

      {/* 5 Score Breakdown Cards */}
      <div className="pt-6">
        <p className="text-xs font-bold uppercase tracking-wider text-[#9ca3af] mb-3">
          Score Breakdown
        </p>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {categories.map((cat) => (
            <CategoryCard
              key={cat.title}
              title={cat.title}
              description={cat.description}
              score={cat.score}
            />
          ))}
        </div>
      </div>

      {/* Estimate Disclaimer */}
      <div className="mt-5 p-3.5 rounded-xl bg-[#f7f8fc] border border-[#e5e7eb] flex items-start gap-2.5">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#6366f1"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="shrink-0 mt-0.5"
        >
          <circle cx="12" cy="12" r="10" />
          <line x1="12" y1="16" x2="12" y2="12" />
          <line x1="12" y1="8" x2="12.01" y2="8" />
        </svg>
        <p className="text-xs text-[#6b7280] leading-relaxed m-0">
          <strong className="text-[#374151]">AI Estimate Notice:</strong> All
          scores and ATS compatibility indicators are AI-generated estimates to
          help you improve your resume. They do not represent an official ATS
          certification or predict an employer&apos;s actual screening decision.
        </p>
      </div>
    </div>
  );
};

export default Summary;
