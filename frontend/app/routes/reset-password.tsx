import { useState } from "react";
import { Link, useLocation } from "react-router";
import { confirmPasswordReset } from "~/lib/api";

export function meta() {
  return [
    { title: "HireLens AI | Reset Password" },
    { name: "description", content: "Set a new password for your HireLens AI account." },
  ];
}

export default function ResetPassword() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const uid = params.get("uid") || "";
  const token = params.get("token") || "";

  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const missingParams = !uid || !token;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (newPassword.length < 8) {
      setError("Password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      setError("Passwords do not match.");
      return;
    }

    setLoading(true);
    try {
      const res = await confirmPasswordReset({
        uid,
        token,
        new_password: newPassword,
      });
      setSuccessMessage(res.message);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-brand-panel">
        <div className="auth-brand-logo">
          HireLens AI<span>.</span>
        </div>
        <h1 className="auth-brand-tagline" style={{ color: "#ffffff" }}>
          Choose a new<br />password.
        </h1>
        <p className="auth-brand-sub">
          Use a strong, unique password to keep your resumes and career analyses secure.
        </p>
      </div>

      <div className="auth-form-panel">
        <div className="auth-form-container fade-in">
          <h2 className="auth-form-title">Set new password</h2>
          <p className="auth-form-subtitle">
            Enter your new password below.
          </p>

          {missingParams ? (
            <div className="space-y-4">
              <div className="auth-error">
                This password reset link is incomplete or invalid.
              </div>
              <Link to="/forgot-password" className="primary-button">
                Request a New Link
              </Link>
            </div>
          ) : successMessage ? (
            <div className="space-y-4">
              <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-[#065f46]">
                {successMessage}
              </div>
              <Link to="/auth" className="auth-button no-underline">
                Sign In Now
              </Link>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="auth-input-group">
              <label className="auth-input-label">
                <span>New password</span>
                <input
                  type="password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  autoComplete="new-password"
                  required
                />
              </label>

              <label className="auth-input-label">
                <span>Confirm new password</span>
                <input
                  type="password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter your password"
                  autoComplete="new-password"
                  required
                />
              </label>

              {error && (
                <div className="auth-error" role="alert">
                  {error}
                </div>
              )}

              <button
                type="submit"
                className="auth-button"
                disabled={loading}
              >
                {loading ? "Updating..." : "Reset Password"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
