import { Link } from "react-router";
import { useState } from "react";
import type { Resume } from "~/types";

interface ResumeCardProps {
  resume: Resume;
  onDelete?: (id: string) => Promise<void>;
}

const formatDate = (isoString?: string): string => {
  if (!isoString) return "";
  const date = new Date(isoString);
  return date.toLocaleDateString("en-US", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
};

const getScoreClass = (score: number): string => {
  if (score >= 70) return "score-high";
  if (score >= 45) return "score-medium";
  return "score-low";
};

const ResumeCard = ({ resume, onDelete }: ResumeCardProps) => {
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const score = resume.feedback?.overallScore ?? null;
  const hasAnalysis = resume.feedback !== null;
  const scoreClass = score !== null ? getScoreClass(score) : "";

  const handleDeleteClick = () => {
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
  };

  const handleConfirmDelete = async () => {
    if (!onDelete) return;
    setDeleting(true);
    try {
      await onDelete(resume.id);
    } catch {
      setDeleting(false);
      setConfirmDelete(false);
    }
  };

  const handleCancelDelete = () => {
    setConfirmDelete(false);
  };

  return (
    <article className="resume-card-new">
      {/* Card Header */}
      <div className="resume-card-top">
        <div className="resume-company-icon">
          {resume.companyName?.charAt(0).toUpperCase() || "R"}
        </div>
        <span className={`resume-status ${!hasAnalysis ? "pending" : ""}`}>
          {hasAnalysis ? "Analysis Complete" : "Pending Analysis"}
        </span>
      </div>

      {/* Company and Job Details */}
      <div className="resume-card-details">
        <h3>{resume.companyName || "Untitled Company"}</h3>
        <p className="resume-job-title">{resume.jobTitle || "Untitled Position"}</p>
        {resume.uploadedAt && (
          <p className="resume-date">
            Uploaded {formatDate(resume.uploadedAt)}
          </p>
        )}
      </div>

      {/* Score Section */}
      {hasAnalysis && score !== null ? (
        <div className="resume-score-section">
          <div>
            <p className="resume-score-label">Overall Resume Score</p>
            <p className="resume-score-description">AI-powered evaluation</p>
          </div>
          <div className={`resume-score-circle ${scoreClass}`}>
            <strong>{score}</strong>
            <span>/100</span>
          </div>
        </div>
      ) : (
        <div className="resume-score-section">
          <div>
            <p className="resume-score-label">Not yet analyzed</p>
            <p className="resume-score-description">Upload complete — awaiting analysis</p>
          </div>
          <div className="resume-score-circle">
            <strong>—</strong>
          </div>
        </div>
      )}

      {/* Card Footer */}
      <div className="resume-card-footer">
        {hasAnalysis && (
          <Link to={`/resume/${resume.id}`} className="resume-view-button">
            View Analysis
            <span>→</span>
          </Link>
        )}

        {/* Delete controls */}
        {onDelete && (
          <div className="resume-delete-row">
            {!confirmDelete ? (
              <button
                className="resume-delete-btn"
                onClick={handleDeleteClick}
                disabled={deleting}
              >
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="3 6 5 6 21 6" />
                  <path d="M19 6l-1 14H6L5 6" />
                  <path d="M10 11v6M14 11v6" />
                  <path d="M9 6V4h6v2" />
                </svg>
                Delete
              </button>
            ) : (
              <>
                <button
                  className="resume-delete-btn confirm"
                  onClick={handleConfirmDelete}
                  disabled={deleting}
                >
                  {deleting ? "Deleting..." : "Confirm Delete"}
                </button>
                <button
                  className="resume-cancel-btn"
                  onClick={handleCancelDelete}
                  disabled={deleting}
                >
                  Cancel
                </button>
              </>
            )}
          </div>
        )}
      </div>
    </article>
  );
};

export default ResumeCard;