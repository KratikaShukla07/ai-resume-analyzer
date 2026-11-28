import { useEffect, useState } from "react";
import { Link, useLocation } from "react-router";
import {
  confirmEmailChange,
  isAuthenticated,
  verifyRegistrationEmail,
} from "~/lib/api";

export function meta() {
  return [
    { title: "HireLens AI | Verify Email" },
    { name: "description", content: "Verify your HireLens AI email address." },
  ];
}

export default function VerifyEmailPage() {
  const location = useLocation();
  const params = new URLSearchParams(location.search);
  const token = params.get("token") || "";
  const mode = params.get("mode") || "registration";

  const [status, setStatus] = useState<"loading" | "success" | "error">(
    token ? "loading" : "error"
  );
  const [message, setMessage] = useState<string>(
    token ? "Verifying your email address..." : "Missing verification token."
  );

  useEffect(() => {
    if (!token) return;

    const run = async () => {
      try {
        if (mode === "email-change") {
          const res = await confirmEmailChange(token);
          setMessage(res.message);
        } else {
          const res = await verifyRegistrationEmail(token);
          setMessage(res.message);
        }
        setStatus("success");
      } catch (err) {
        setMessage((err as Error).message || "Verification failed.");
        setStatus("error");
      }
    };

    run();
  }, [token, mode]);

  const loggedIn = isAuthenticated();

  return (
    <div className="auth-page">
      <div className="auth-brand-panel">
        <div className="auth-brand-logo">
          HireLens AI<span>.</span>
        </div>
        <h1 className="auth-brand-tagline" style={{ color: "#ffffff" }}>
          Email<br />Verification.
        </h1>
        <p className="auth-brand-sub">
          Keeping your HireLens AI account and resume data secure.
        </p>
      </div>

      <div className="auth-form-panel">
        <div className="auth-form-container fade-in space-y-5">
          <h2 className="auth-form-title">
            {status === "loading"
              ? "Verifying email..."
              : status === "success"
              ? "Email verified"
              : "Verification failed"}
          </h2>

          {status === "loading" && (
            <div className="space-y-3">
              <div className="skeleton h-12 w-full rounded-xl" />
            </div>
          )}

          {status === "success" && (
            <div className="p-4 rounded-xl bg-emerald-50 border border-emerald-200 text-sm text-[#065f46]">
              {message}
            </div>
          )}

          {status === "error" && (
            <div className="auth-error" role="alert">
              {message}
            </div>
          )}

          <div className="flex flex-wrap gap-3">
            {loggedIn ? (
              <Link to="/profile" className="primary-button no-underline">
                Go to Profile Settings
              </Link>
            ) : (
              <Link to="/auth" className="primary-button no-underline">
                Go to Sign In
              </Link>
            )}
            <Link to="/" className="back-button">
              Dashboard
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
