import { type FormEvent, useState, useEffect } from 'react';
import DashboardSidebar from "~/components/DashboardSidebar";
import FileUploader from "~/components/FileUploader";
import type { Feedback } from "~/types";
import { useNavigate } from "react-router";
import { prepareInstructions, AIResponseFormat } from "../../constants";
import { analyzeResume, uploadResume, isAuthenticated } from "~/lib/api";

export function meta() {
  return [
    { title: "HireLens AI | Analyze Resume" },
    { name: "description", content: "Upload your resume and get instant AI-powered feedback, ATS score, and improvement tips." },
  ];
}

const isTipType = (value: unknown): value is "good" | "improve" =>
  value === "good" || value === "improve";

const normalizeTips = (
  tips: unknown,
  requireExplanation: boolean
): { type: "good" | "improve"; tip: string; explanation?: string }[] => {
  if (!Array.isArray(tips)) return [];

  return tips
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const tipType = (item as { type?: unknown }).type;
      const tipText = (item as { tip?: unknown }).tip;
      const explanation = (item as { explanation?: unknown }).explanation;

      if (!isTipType(tipType) || typeof tipText !== "string") return null;
      if (requireExplanation && typeof explanation !== "string") return null;

      if (requireExplanation) {
        return { type: tipType, tip: tipText, explanation };
      }
      return { type: tipType, tip: tipText };
    })
    .filter((tip): tip is { type: "good" | "improve"; tip: string; explanation?: string } => tip !== null);
};

const normalizeFeedback = (raw: unknown): Feedback | null => {
  if (!raw || typeof raw !== "object") return null;

  const root = raw as Record<string, unknown>;
  const section = (name: keyof Feedback) => root[name] as Record<string, unknown> | undefined;

  const toValidScore = (value: unknown): number | null => {
    if (typeof value !== "number" || Number.isNaN(value)) return null;
    const clamped = Math.max(0, Math.min(100, value));
    return Math.round(clamped);
  };

  const overallScore = toValidScore(root.overallScore);
  const ats = section("ATS");
  const toneAndStyle = section("toneAndStyle");
  const content = section("content");
  const structure = section("structure");
  const skills = section("skills");

  if (overallScore === null || !ats || !toneAndStyle || !content || !structure || !skills) return null;

  const atsScore = toValidScore(ats.score);
  const toneScore = toValidScore(toneAndStyle.score);
  const contentScore = toValidScore(content.score);
  const structureScore = toValidScore(structure.score);
  const skillsScore = toValidScore(skills.score);

  if (
    atsScore === null ||
    toneScore === null ||
    contentScore === null ||
    structureScore === null ||
    skillsScore === null
  ) {
    return null;
  }

  return {
    overallScore,
    ATS: {
      score: atsScore,
      tips: normalizeTips(ats.tips, false) as Feedback["ATS"]["tips"],
    },
    toneAndStyle: {
      score: toneScore,
      tips: normalizeTips(toneAndStyle.tips, true) as Feedback["toneAndStyle"]["tips"],
    },
    content: {
      score: contentScore,
      tips: normalizeTips(content.tips, true) as Feedback["content"]["tips"],
    },
    structure: {
      score: structureScore,
      tips: normalizeTips(structure.tips, true) as Feedback["structure"]["tips"],
    },
    skills: {
      score: skillsScore,
      tips: normalizeTips(skills.tips, true) as Feedback["skills"]["tips"],
    },
  };
};

type ProgressStep = "idle" | "uploading" | "analyzing" | "done";

const ProgressIndicator = ({ step }: { step: ProgressStep }) => {
  const steps: { key: ProgressStep; label: string }[] = [
    { key: "uploading", label: "Uploading" },
    { key: "analyzing", label: "Analyzing" },
    { key: "done", label: "Complete" },
  ];

  const stepIndex = steps.findIndex((s) => s.key === step);

  return (
    <div className="upload-progress">
      <div className="upload-progress-steps">
        {steps.map((s, i) => (
          <div key={s.key} className="upload-progress-step" style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <div
              className={`upload-progress-step-dot ${
                i < stepIndex ? "done" : i === stepIndex ? "active" : ""
              }`}
            />
            <span style={{ fontSize: "0.8125rem", fontWeight: 500, color: i <= stepIndex ? "#6366f1" : "#9ca3af" }}>
              {s.label}
            </span>
            {i < steps.length - 1 && (
              <div className={`upload-progress-line ${i < stepIndex ? "done" : ""}`} />
            )}
          </div>
        ))}
      </div>

      <div className="upload-spinner" />

      <div>
        <p className="upload-status-text">
          {step === "uploading" && "Uploading your resume..."}
          {step === "analyzing" && "AI is analyzing your resume..."}
          {step === "done" && "Analysis complete!"}
        </p>
        <p className="upload-status-sub">
          {step === "uploading" && "Securely transferring your PDF"}
          {step === "analyzing" && "This usually takes 10–20 seconds"}
          {step === "done" && "Redirecting to your results"}
        </p>
      </div>
    </div>
  );
};

const Upload = () => {
  const navigate = useNavigate();
  const [progressStep, setProgressStep] = useState<ProgressStep>("idle");
  const [error, setError] = useState<string | null>(null);
  const [file, setFile] = useState<File | null>(null);

  useEffect(() => {
    if (!isAuthenticated()) {
      navigate("/auth?next=/upload");
    }
  }, [navigate]);

  const handleFileSelect = (selectedFile: File | null) => {
    setFile(selectedFile);
    setError(null);
  };

  const handleAnalyze = async ({
    companyName,
    jobTitle,
    jobDescription,
    file,
  }: {
    companyName: string;
    jobTitle: string;
    jobDescription: string;
    file: File;
  }) => {
    setError(null);
    setProgressStep("uploading");

    try {
      const uploadedResume = await uploadResume(file, {
        company_name: companyName,
        job_title: jobTitle,
        job_description: jobDescription,
      });

      setProgressStep("analyzing");
      const feedbackResponse = await analyzeResume(
        uploadedResume.id,
        prepareInstructions({ jobTitle, jobDescription, AIResponseFormat })
      );

      const rawContent =
        feedbackResponse.feedback || feedbackResponse?.message?.content;
      const feedbackText =
        typeof rawContent === "string"
          ? rawContent
          : Array.isArray(rawContent)
          ? rawContent[0]?.text ?? JSON.stringify(rawContent)
          : JSON.stringify(rawContent);

      const parsedFeedback =
        typeof rawContent === "object" && !Array.isArray(rawContent)
          ? rawContent
          : JSON.parse(feedbackText);

      const normalized = normalizeFeedback(parsedFeedback);
      if (!normalized) {
        throw new Error("Could not parse AI feedback. Please try again.");
      }

      setProgressStep("done");
      setTimeout(() => {
        navigate(`/resume/${uploadedResume.id}`);
      }, 600);
    } catch (err) {
      setError((err as Error).message);
      setProgressStep("idle");
    }
  };

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();

    if (!file) {
      setError("Please select a resume PDF file before submitting.");
      return;
    }

    const form = e.currentTarget;
    const formData = new FormData(form);
    const companyName = (formData.get("company-name") as string) || "";
    const jobTitle = (formData.get("job-title") as string) || "";
    const jobDescription = (formData.get("job-description") as string) || "";

    handleAnalyze({ companyName, jobTitle, jobDescription, file });
  };

  const isProcessing = progressStep !== "idle";

  return (
    <div className="dashboard-layout">
      <DashboardSidebar />

      <main className="dashboard-content">
        {/* Header */}
        <header className="dashboard-topbar">
          <div>
            <p className="dashboard-eyebrow">AI Analysis</p>
            <h1 className="dashboard-title">Analyze Resume</h1>
          </div>
        </header>

        {/* Upload card */}
        <div className="upload-card">
          {isProcessing ? (
            <ProgressIndicator step={progressStep} />
          ) : (
            <>
              <h2 className="upload-card-title">Resume Analysis</h2>
              <p className="upload-card-subtitle">
                Fill in the job details and upload your PDF to receive a detailed
                AI-powered resume evaluation.
              </p>

              {error && (
                <div className="dashboard-error" style={{ marginBottom: "1.25rem" }}>
                  {error}
                </div>
              )}

              <form id="upload-form" onSubmit={handleSubmit}>
                <div className="form-div">
                  <label htmlFor="company-name">Company Name</label>
                  <input
                    type="text"
                    name="company-name"
                    id="company-name"
                    placeholder="e.g. Google, Microsoft, Infosys"
                    required
                  />
                </div>

                <div className="form-div">
                  <label htmlFor="job-title">Job Title</label>
                  <input
                    type="text"
                    name="job-title"
                    id="job-title"
                    placeholder="e.g. Software Engineer, Data Analyst"
                    required
                  />
                </div>

                <div className="form-div">
                  <label htmlFor="job-description">
                    Job Description{" "}
                    <span style={{ color: "#9ca3af", fontWeight: 400 }}>
                      (paste the full JD for best results)
                    </span>
                  </label>
                  <textarea
                    rows={6}
                    name="job-description"
                    id="job-description"
                    placeholder="Paste the job description here..."
                    required
                  />
                </div>

                <div className="form-div">
                  <label htmlFor="uploader">Resume PDF</label>
                  <FileUploader onFileSelect={handleFileSelect} />
                  {file && (
                    <p style={{ fontSize: "0.8125rem", color: "#059669", fontWeight: 500, marginTop: 4 }}>
                      ✓ {file.name} selected
                    </p>
                  )}
                </div>

                <button
                  id="analyze-submit-btn"
                  className="primary-button"
                  type="submit"
                  style={{ width: "100%", padding: "0.875rem", fontSize: "1rem" }}
                >
                  Analyze Resume
                </button>
              </form>
            </>
          )}
        </div>
      </main>
    </div>
  );
};

export default Upload;
