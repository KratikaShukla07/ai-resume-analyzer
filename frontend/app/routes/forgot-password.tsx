import { useState } from "react";
import { Link } from "react-router";
import { requestPasswordReset } from "~/lib/api";

export function meta() {
  return [
    { title: "HireLens AI | Forgot Password" },
    { name: "description", content: "Request a password reset link for your HireLens AI account." },
  ];
}

export default function ForgotPassword() {
  const [email, setEmail] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccessMessage(null);

    if (!email.trim()) {
      setError("Please enter your email address.");
      return;
    }

    setLoading(true);
    try {
      const res = await requestPasswordReset(email.trim());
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
          Reset your<br />password.
        </h1>
        <p className="auth-brand-sub">
          Enter the email address associated with your HireLens AI account and we&apos;ll send you a secure reset link.
        </p>
      </div>

      <div className="auth-form-panel">
        <div className="auth-form-container fade-in">
          <Link
            to="/auth"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[#6366f1] hover:text-[#4f46e5] no-underline mb-6"
          >
            ← Back to Sign In
          </Link>

          <h2 className="auth-form-title">Forgot password?</h2>
          <p className="auth-form-subtitle">
            We&apos;ll send a time-limited reset link to your email address.
          </p>

          {successMessage ? (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-[#065f46] space-y-3">
              <p className="m-0 font-medium">{successMessage}</p>
              <p className="m-0 text-xs text-[#6b7280]">
                In local development, check the Django server terminal to view the generated reset link.
              </p>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="auth-input-group">
              <label className="auth-input-label">
                <span>Email address</span>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  autoComplete="email"
                  autoFocus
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
                {loading ? "Sending..." : "Send Reset Link"}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
