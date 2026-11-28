import { cn } from "~/lib/utils";
import type { Feedback } from "~/types";
import {
  Accordion,
  AccordionContent,
  AccordionHeader,
  AccordionItem,
} from "./Accordian";

const CheckIcon = () => (
  <svg
    width="15"
    height="15"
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

const ImproveIcon = () => (
  <svg
    width="15"
    height="15"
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

const ScoreBadge = ({ score }: { score: number }) => {
  const safeScore =
    typeof score === "number" && !Number.isNaN(score)
      ? Math.max(0, Math.min(100, Math.round(score)))
      : 0;

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold tabular-nums",
        safeScore >= 70
          ? "bg-[#d1fae5] text-[#065f46]"
          : safeScore >= 45
          ? "bg-[#fef3c7] text-[#92400e]"
          : "bg-[#fee2e2] text-[#991b1b]"
      )}
    >
      {safeScore}/100
    </span>
  );
};

const CategoryHeader = ({
  title,
  categoryScore,
}: {
  title: string;
  categoryScore: number;
}) => {
  return (
    <div className="flex flex-row gap-3 items-center py-1">
      <p className="text-base font-semibold text-[#1a1d2e] m-0">{title}</p>
      <ScoreBadge score={categoryScore} />
    </div>
  );
};

const CategoryContent = ({
  tips,
}: {
  tips?: { type: "good" | "improve"; tip: string; explanation: string }[];
}) => {
  const safeTips = Array.isArray(tips) ? tips : [];

  if (safeTips.length === 0) {
    return (
      <p className="text-sm text-[#6b7280] m-0">
        No detailed items were returned for this category.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3 w-full">
      {safeTips.map((tip, index) => {
        const isGood = tip.type === "good";
        return (
          <div
            key={`${index}-${tip.tip}`}
            className={cn(
              "flex flex-col gap-1.5 rounded-xl p-3.5 border",
              isGood
                ? "bg-emerald-50/50 border-emerald-200/80"
                : "bg-amber-50/50 border-amber-200/80"
            )}
          >
            <div className="flex flex-row gap-2.5 items-start">
              {isGood ? <CheckIcon /> : <ImproveIcon />}
              <p className="text-sm font-semibold text-[#1a1d2e] m-0 leading-snug">
                {tip.tip}
              </p>
            </div>
            {tip.explanation && (
              <p className="text-sm text-[#4b5563] leading-relaxed m-0 pl-6">
                {tip.explanation}
              </p>
            )}
          </div>
        );
      })}
    </div>
  );
};

const Details = ({ feedback }: { feedback: Feedback }) => {
  const sections = [
    {
      id: "content",
      title: "Content Quality",
      score: feedback?.content?.score ?? 0,
      tips: feedback?.content?.tips,
    },
    {
      id: "structure",
      title: "Resume Structure",
      score: feedback?.structure?.score ?? 0,
      tips: feedback?.structure?.tips,
    },
    {
      id: "skills",
      title: "Skills Relevance",
      score: feedback?.skills?.score ?? 0,
      tips: feedback?.skills?.tips,
    },
    {
      id: "tone-style",
      title: "Tone & Writing Style",
      score: feedback?.toneAndStyle?.score ?? 0,
      tips: feedback?.toneAndStyle?.tips,
    },
  ];

  return (
    <div className="analysis-card">
      <div className="pb-3 mb-2 border-b border-[#f0f1f5]">
        <h2 className="text-lg font-bold text-[#1a1d2e] m-0">
          Category-by-Category Feedback
        </h2>
        <p className="text-xs text-[#6b7280] mt-0.5 m-0">
          Expand each section to review specific observations and explanations
        </p>
      </div>

      <Accordion defaultOpen="content">
        {sections.map((section) => (
          <AccordionItem
            key={section.id}
            id={section.id}
            className="border-b border-[#f0f1f5] last:border-b-0"
          >
            <AccordionHeader
              itemId={section.id}
              className="px-1 py-3 hover:bg-[#f7f8fc] rounded-lg"
            >
              <CategoryHeader
                title={section.title}
                categoryScore={section.score}
              />
            </AccordionHeader>
            <AccordionContent itemId={section.id} className="pt-1 pb-3">
              <CategoryContent tips={section.tips} />
            </AccordionContent>
          </AccordionItem>
        ))}
      </Accordion>
    </div>
  );
};

export default Details;
