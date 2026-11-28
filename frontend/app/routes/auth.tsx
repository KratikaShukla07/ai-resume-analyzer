import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import {
  isAuthenticated,
  registerUser,
  signIn,
  signInWithGoogle,
} from "~/lib/api";

export function meta() {
  return [
    { title: "HireLens AI | Sign In" },
    {
      name: "description",
      content:
        "Sign in to HireLens AI and start improving your resume with AI-powered analysis.",
    },
  ];
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            parent: HTMLElement,
            options: Record<string, unknown>
          ) => void;
        };
      };
    };
  }
}

const EyeIcon = ({ open }: { open: boolean }) =>
  open ? (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94" />
      <path d="M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );

const CheckIcon = () => (
  <svg
    width="12"
    height="12"
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="3"
    strokeLinecap="round"
    strokeLinejoin="round"
  >
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const features = [
  { text: "AI-powered resume scoring across 5 key dimensions" },
  { text: "ATS compatibility estimate with actionable tips" },
  { text: "Explainable job description matching & skills gap analysis" },
  { text: "Editable bullet-point and summary improvement drafts" },
];

const Auth = () => {
  const [identifier, setIdentifier] = useState("");
  const [email, setEmail] = useState("");
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [isRegister, setIsRegister] = useState(false);

  const googleBtnRef = useRef<HTMLDivElement | null>(null);
  const location = useLocation();
  const navigate = useNavigate();

  const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID || "";
  const nextPath = new URLSearchParams(location.search).get("next") || "/";

  useEffect(() => {
    if (isAuthenticated()) {
      navigate(nextPath, { replace: true });
    }
  }, [nextPath, navigate]);

  useEffect(() => {
    if (!googleClientId || typeof window === "undefined") return;

    const initGoogle = () => {
      if (!window.google?.accounts?.id || !googleBtnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: googleClientId,
        callback: async (response: { credential?: string }) => {
          if (!response.credential) {
            setError("Google Sign-In did not return a credential.");
            return;
          }
          setError(null);
          setIsLoading(true);
          try {
            await signInWithGoogle(response.credential);
            navigate(nextPath, { replace: true });
          } catch (err) {
            setError((err as Error).message);
          } finally {
            setIsLoading(false);
          }
        },
      });
      googleBtnRef.current.innerHTML = "";
      window.google.accounts.id.renderButton(googleBtnRef.current, {
        theme: "outline",
        size: "large",
        width: "100%",
        text: isRegister ? "signup_with" : "signin_with",
      });
    };

    if (window.google?.accounts?.id) {
      initGoogle();
      return;
    }

    const existingScript = document.getElementById("google-gsi-client");
    if (existingScript) {
      existingScript.addEventListener("load", initGoogle);
      return () => existingScript.removeEventListener("load", initGoogle);
    }

    const script = document.createElement("script");
    script.id = "google-gsi-client";
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.defer = true;
    script.onload = initGoogle;
    document.body.appendChild(script);
  }, [googleClientId, isRegister, navigate, nextPath]);

  const handleSubmit = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setError(null);

    if (isRegister) {
      if (!email.trim()) {
        setError("Please enter your email address.");
        return;
      }
      if (password.length < 8) {
        setError("Password must be at least 8 characters.");
        return;
      }
    } else {
      if (!identifier.trim()) {
        setError("Please enter your email or username.");
        return;
      }
      if (!password) {
        setError("Please enter your password.");
        return;
      }
    }

    setIsLoading(true);
    try {
      if (isRegister) {
        await registerUser({
          email: email.trim(),
          password,
          username: username.trim() || undefined,
          first_name: firstName.trim() || undefined,
          last_name: lastName.trim() || undefined,
        });
      } else {
        await signIn(identifier.trim(), password);
      }
      navigate(nextPath, { replace: true });
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsLoading(false);
    }
  };

  const handleModeSwitch = () => {
    setIsRegister(!isRegister);
    setError(null);
    setPassword("");
  };

  return (
    <div className="auth-page">
      {/* Left branding panel */}
      <div className="auth-brand-panel">
        <div className="auth-brand-logo">
          HireLens AI<span>.</span>
        </div>

        <h1 className="auth-brand-tagline" style={{ color: "#ffffff" }}>
          Your AI career
          <br />
          companion.
        </h1>

        <p className="auth-brand-sub">
          Get instant, detailed feedback on your resume and maximise your
          chances of landing the job you want.
        </p>

        <div className="auth-brand-features">
          {features.map((feature, i) => (
            <div key={i} className="auth-brand-feature">
              <div className="auth-brand-feature-icon">
                <CheckIcon />
              </div>
              <p>{feature.text}</p>
            </div>
          ))}
        </div>
      </div>

      {/* Right form panel */}
      <div className="auth-form-panel">
        <div className="auth-form-container fade-in">
          <h2 className="auth-form-title">
            {isRegister ? "Create account" : "Welcome back"}
          </h2>
          <p className="auth-form-subtitle">
            {isRegister
              ? "Start improving your resume with AI-powered analysis."
              : "Sign in with your email or username to continue."}
          </p>

          {/* Google Sign-In button */}
          {googleClientId && (
            <div className="mb-5">
              <div ref={googleBtnRef} className="w-full flex justify-center" />
              <div className="relative flex items-center justify-center my-4">
                <div className="border-t border-[#e5e7eb] w-full" />
                <span className="bg-white px-3 text-xs font-medium text-[#9ca3af] uppercase">
                  or
                </span>
                <div className="border-t border-[#e5e7eb] w-full" />
              </div>
            </div>
          )}

          <form
            onSubmit={handleSubmit}
            className="auth-input-group"
            style={{ display: "flex", flexDirection: "column", gap: "1rem" }}
          >
            {isRegister ? (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 w-full">
                  <label className="auth-input-label">
                    <span>First name</span>
                    <input
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="Jane"
                      autoComplete="given-name"
                    />
                  </label>
                  <label className="auth-input-label">
                    <span>Last name</span>
                    <input
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Doe"
                      autoComplete="family-name"
                    />
                  </label>
                </div>

                <label className="auth-input-label">
                  <span>Email address</span>
                  <input
                    id="auth-email"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    autoComplete="email"
                    autoFocus
                    required
                  />
                </label>

                <label className="auth-input-label">
                  <span>
                    Username{" "}
                    <span className="text-xs font-normal text-[#9ca3af]">
                      (optional)
                    </span>
                  </span>
                  <input
                    id="auth-username"
                    type="text"
                    value={username}
                    onChange={(e) => setUsername(e.target.value)}
                    placeholder="Auto-generated if left blank"
                    autoComplete="username"
                  />
                </label>
              </>
            ) : (
              <label className="auth-input-label">
                <span>Email or Username</span>
                <input
                  id="auth-identifier"
                  type="text"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="you@example.com or username"
                  autoComplete="username"
                  autoFocus
                  required
                />
              </label>
            )}

            {/* Password field */}
            <label className="auth-input-label">
              <div className="flex items-center justify-between">
                <span>Password</span>
                {!isRegister && (
                  <Link
                    to="/forgot-password"
                    className="text-xs font-semibold text-[#6366f1] hover:text-[#4f46e5] no-underline"
                  >
                    Forgot password?
                  </Link>
                )}
              </div>
              <div className="auth-input-wrapper">
                <input
                  id="auth-password"
                  type={showPassword ? "text" : "password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder={
                    isRegister ? "At least 8 characters" : "Enter your password"
                  }
                  autoComplete={isRegister ? "new-password" : "current-password"}
                  required
                />
                <button
                  type="button"
                  className="auth-input-toggle"
                  onClick={() => setShowPassword(!showPassword)}
                  tabIndex={-1}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                >
                  <EyeIcon open={showPassword} />
                </button>
              </div>
            </label>

            {/* Error message */}
            {error && (
              <div className="auth-error" role="alert">
                {error}
              </div>
            )}

            {/* Submit button */}
            <button
              id="auth-submit-btn"
              type="submit"
              className="auth-button"
              disabled={isLoading}
            >
              {isLoading
                ? "Please wait..."
                : isRegister
                ? "Create Account"
                : "Sign In"}
            </button>
          </form>

          {/* Toggle mode */}
          <p className="auth-toggle-text">
            {isRegister ? "Already have an account?" : "Don't have an account?"}
            <button
              type="button"
              className="auth-toggle-btn"
              onClick={handleModeSwitch}
            >
              {isRegister ? "Sign In" : "Create account"}
            </button>
          </p>
        </div>
      </div>
    </div>
  );
};

export default Auth;
