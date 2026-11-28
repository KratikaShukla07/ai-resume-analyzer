export interface Job {
  title: string;
  description: string;
  location: string;
  requiredSkills: string[];
}

export interface Resume {
  id: string;
  companyName?: string;
  jobTitle?: string;
  jobDescription?: string;
  imagePath: string;
  resumePath: string;
  feedback: Feedback | null;
  uploadedAt?: string;
}

export interface Feedback {
  overallScore: number;
  ATS: {
    score: number;
    tips: {
      type: "good" | "improve";
      tip: string;
    }[];
  };
  toneAndStyle: {
    score: number;
    tips: {
      type: "good" | "improve";
      tip: string;
      explanation: string;
    }[];
  };
  content: {
    score: number;
    tips: {
      type: "good" | "improve";
      tip: string;
      explanation: string;
    }[];
  };
  structure: {
    score: number;
    tips: {
      type: "good" | "improve";
      tip: string;
      explanation: string;
    }[];
  };
  skills: {
    score: number;
    tips: {
      type: "good" | "improve";
      tip: string;
      explanation: string;
    }[];
  };
}

export interface FSItem {
  id: string;
  name: string;
  path: string;
}

export interface JobMatchBreakdown {
  skillScore: number | null;
  keywordScore: number | null;
  skillWeight: number;
  keywordWeight: number;
  matchedSkillsCount: number;
  totalJdSkills: number;
  matchedKeywordsCount: number;
  totalJdKeywords: number;
}

export interface JobMatchSuggestion {
  category: string;
  title: string;
  detail: string;
}

export interface JobMatchResult {
  available: boolean;
  reason: string | null;
  message: string | null;
  matchScore: number | null;
  scoringMode: "weighted" | "skills_only" | "keyword_only" | null;
  scoreBreakdown: JobMatchBreakdown | null;
  jdSkills: string[];
  resumeSkills: string[];
  matchedSkills: string[];
  missingSkills: string[];
  matchedKeywords: string[];
  missingKeywords: string[];
  suggestions: JobMatchSuggestion[];
}

export interface BulletRewrite {
  section: string;
  original: string;
  improved: string;
  reason: string;
}

export interface MissingSkillRecommendation {
  skill: string;
  guidance: string;
}

export interface KeywordRecommendation {
  keyword: string;
  suggestion: string;
}

export interface SectionImprovement {
  section: string;
  recommendation: string;
}

export interface UserProfile {
  id: number;
  username: string;
  email: string;
  first_name: string;
  last_name: string;
  date_joined: string;
  has_usable_password: boolean;
}

export interface ResumeImprovementResult {
  available: boolean;
  reason: string | null;
  message: string | null;
  possessedSkills: string[];
  missingSkills: string[];
  missingKeywords: string[];
  summary: {
    original: string;
    improved: string;
    reason: string;
  };
  bulletRewrites: BulletRewrite[];
  missingSkillRecommendations: MissingSkillRecommendation[];
  keywordRecommendations: KeywordRecommendation[];
  sectionImprovements: SectionImprovement[];
}
