import { useEffect, useState } from "react";
import { useNavigate } from "react-router";
import DashboardSidebar from "~/components/DashboardSidebar";
import {
  changePassword,
  getProfile,
  isAuthenticated,
  requestEmailChange,
  updateProfile,
} from "~/lib/api";
import type { UserProfile } from "~/types";

export function meta() {
  return [
    { title: "HireLens AI | Profile Settings" },
    {
      name: "description",
      content: "Manage your HireLens AI personal details, password, and account information.",
    },
  ];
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

export default function ProfilePage() {
  const navigate = useNavigate();

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [firstName, setFirstName] = useState("");
  const [lastName, setLastName] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [savingProfile, setSavingProfile] = useState(false);
  const [profileNotice, setProfileNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [savingEmail, setSavingEmail] = useState(false);
  const [emailNotice, setEmailNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const [oldPassword, setOldPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showOldPw, setShowOldPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordNotice, setPasswordNotice] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);

  const loadProfile = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const data = await getProfile();
      setProfile(data);
      setFirstName(data.first_name || "");
      setLastName(data.last_name || "");
      setNewEmail("");
    } catch (err) {
      setLoadError((err as Error).message || "Failed to load profile.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!isAuthenticated()) {
      navigate("/auth?next=/profile", { replace: true });
      return;
    }
    loadProfile();
  }, [navigate]);

  const handleProfileSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileNotice(null);

    setSavingProfile(true);
    try {
      const updated = await updateProfile({
        first_name: firstName.trim(),
        last_name: lastName.trim(),
      });
      setProfile(updated);
      setProfileNotice({
        type: "success",
        text: "Personal information updated successfully.",
      });
    } catch (err) {
      setProfileNotice({ type: "error", text: (err as Error).message });
    } finally {
      setSavingProfile(false);
    }
  };

  const handleEmailChangeRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setEmailNotice(null);

    const trimmed = newEmail.trim().toLowerCase();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      setEmailNotice({
        type: "error",
        text: "Please enter a valid email address.",
      });
      return;
    }

    setSavingEmail(true);
    try {
      const res = await requestEmailChange(trimmed);
      setPendingEmail(res.pending_email);
      setNewEmail("");
      setEmailNotice({ type: "success", text: res.message });
    } catch (err) {
      setEmailNotice({ type: "error", text: (err as Error).message });
    } finally {
      setSavingEmail(false);
    }
  };

  const hasMinLength = newPassword.length >= 8;
  const hasLetter = /[a-zA-Z]/.test(newPassword);
  const hasNumberOrSymbol = /[0-9!@#$%^&*(),.?":{}|<>_\-+=]/.test(newPassword);
  const passwordsMatch =
    confirmPassword.length > 0 && newPassword === confirmPassword;

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPasswordNotice(null);

    if (profile?.has_usable_password && !oldPassword) {
      setPasswordNotice({
        type: "error",
        text: "Please enter your current password.",
      });
      return;
    }
    if (!hasMinLength) {
      setPasswordNotice({
        type: "error",
        text: "New password must be at least 8 characters long.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordNotice({
        type: "error",
        text: "New password and confirmation do not match.",
      });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await changePassword({
        old_password: profile?.has_usable_password ? oldPassword : undefined,
        new_password: newPassword,
      });
      setOldPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setShowOldPw(false);
      setShowNewPw(false);
      setShowConfirmPw(false);
      setProfile((prev) =>
        prev ? { ...prev, has_usable_password: true } : prev
      );
      setPasswordNotice({ type: "success", text: res.message });
    } catch (err) {
      setPasswordNotice({ type: "error", text: (err as Error).message });
    } finally {
      setSavingPassword(false);
    }
  };

  const joinedDate = profile?.date_joined
    ? new Date(profile.date_joined).toLocaleDateString("en-US", {
        day: "numeric",
        month: "short",
        year: "numeric",
      })
    : "—";

  const authMethod = profile
    ? profile.has_usable_password
      ? "Email / Username & Password"
      : "Google Sign-In (no password set)"
    : "—";

  return (
    <div className="dashboard-layout">
      <DashboardSidebar />

      <main className="dashboard-content">
        <header className="dashboard-topbar">
          <div>
            <p className="dashboard-eyebrow">Account</p>
            <h1 className="dashboard-title">Profile Settings</h1>
          </div>
        </header>

        {/* Loading State */}
        {loading && (
          <div className="space-y-5 max-w-3xl">
            <div className="analysis-card space-y-4">
              <div className="skeleton h-6 w-48" />
              <div className="skeleton h-11 w-full" />
              <div className="skeleton h-11 w-full" />
            </div>
            <div className="analysis-card space-y-4">
              <div className="skeleton h-6 w-40" />
              <div className="skeleton h-11 w-full" />
            </div>
          </div>
        )}

        {/* Error State */}
        {!loading && loadError && (
          <div className="analysis-card max-w-3xl text-center py-10 space-y-4">
            <p className="dashboard-error max-w-lg mx-auto">{loadError}</p>
            <button
              type="button"
              onClick={loadProfile}
              className="dashboard-primary-button"
            >
              Retry
            </button>
          </div>
        )}

        {/* Profile Sections */}
        {!loading && !loadError && profile && (
          <div className="space-y-6 max-w-3xl">
            {/* Section 1: Personal Information */}
            <section className="analysis-card">
              <div className="pb-4 mb-5 border-b border-[#f0f1f5]">
                <h2 className="text-lg font-bold text-[#1a1d2e] m-0">
                  Personal Information
                </h2>
                <p className="text-xs text-[#6b7280] mt-0.5 m-0">
                  Update your name and contact email address.
                </p>
              </div>

              {profileNotice && (
                <div
                  role="alert"
                  className={`p-3 rounded-xl text-sm mb-4 border ${
                    profileNotice.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-[#065f46]"
                      : "bg-[#fee2e2] border-[#fecaca] text-[#dc2626]"
                  }`}
                >
                  {profileNotice.text}
                </div>
              )}

              <form onSubmit={handleProfileSave}>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
                  <div className="form-div">
                    <label htmlFor="profile-first-name">First Name</label>
                    <input
                      id="profile-first-name"
                      type="text"
                      value={firstName}
                      onChange={(e) => setFirstName(e.target.value)}
                      placeholder="First name"
                      disabled={savingProfile}
                    />
                  </div>
                  <div className="form-div">
                    <label htmlFor="profile-last-name">Last Name</label>
                    <input
                      id="profile-last-name"
                      type="text"
                      value={lastName}
                      onChange={(e) => setLastName(e.target.value)}
                      placeholder="Last name"
                      disabled={savingProfile}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
                  <div className="form-div">
                    <label htmlFor="profile-current-email">Current Email</label>
                    <input
                      id="profile-current-email"
                      type="email"
                      value={profile.email || "Not set"}
                      readOnly
                      disabled
                      className="bg-[#f7f8fc]! text-[#6b7280]! cursor-not-allowed"
                    />
                  </div>
                  <div className="form-div">
                    <label htmlFor="profile-username">
                      Username{" "}
                      <span className="text-xs font-normal text-[#9ca3af]">
                        (read-only)
                      </span>
                    </label>
                    <input
                      id="profile-username"
                      type="text"
                      value={profile.username}
                      readOnly
                      disabled
                      className="bg-[#f7f8fc]! text-[#6b7280]! cursor-not-allowed"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="primary-button disabled:opacity-60"
                  disabled={savingProfile}
                >
                  {savingProfile ? "Saving..." : "Save Changes"}
                </button>
              </form>
            </section>

            {/* Section 1B: Email Address Update (Verified) */}
            <section className="analysis-card">
              <div className="pb-4 mb-5 border-b border-[#f0f1f5]">
                <h2 className="text-lg font-bold text-[#1a1d2e] m-0">
                  Update Email Address
                </h2>
                <p className="text-xs text-[#6b7280] mt-0.5 m-0">
                  Your current email stays active until you confirm the verification link sent to the new address.
                </p>
              </div>

              {pendingEmail && (
                <div className="p-3.5 rounded-xl bg-[#eef2ff] border border-[#c7d2fe] text-xs text-[#374151] mb-4">
                  <strong>Pending Verification:</strong> Waiting for confirmation of{" "}
                  <span className="font-semibold text-[#4f46e5]">{pendingEmail}</span>.
                </div>
              )}

              {emailNotice && (
                <div
                  role="alert"
                  className={`p-3 rounded-xl text-sm mb-4 border ${
                    emailNotice.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-[#065f46]"
                      : "bg-[#fee2e2] border-[#fecaca] text-[#dc2626]"
                  }`}
                >
                  {emailNotice.text}
                </div>
              )}

              <form onSubmit={handleEmailChangeRequest}>
                <div className="form-div">
                  <label htmlFor="profile-new-email">New Email Address</label>
                  <input
                    id="profile-new-email"
                    type="email"
                    value={newEmail}
                    onChange={(e) => setNewEmail(e.target.value)}
                    placeholder="new-email@example.com"
                    disabled={savingEmail}
                    required
                  />
                </div>

                <button
                  type="submit"
                  className="primary-button disabled:opacity-60"
                  disabled={savingEmail}
                >
                  {savingEmail ? "Sending Verification..." : "Send Verification Link"}
                </button>
              </form>
            </section>

            {/* Section 2: Change Password / Set Password */}
            <section className="analysis-card">
              <div className="pb-4 mb-5 border-b border-[#f0f1f5]">
                <h2 className="text-lg font-bold text-[#1a1d2e] m-0">
                  {profile.has_usable_password
                    ? "Change Password"
                    : "Set Account Password"}
                </h2>
                <p className="text-xs text-[#6b7280] mt-0.5 m-0">
                  {profile.has_usable_password
                    ? "Verify your current password before choosing a new one."
                    : "Your account was created with Google Sign-In. Set a password below if you also want to sign in with email and password."}
                </p>
              </div>

              {passwordNotice && (
                <div
                  role="alert"
                  className={`p-3 rounded-xl text-sm mb-4 border ${
                    passwordNotice.type === "success"
                      ? "bg-emerald-50 border-emerald-200 text-[#065f46]"
                      : "bg-[#fee2e2] border-[#fecaca] text-[#dc2626]"
                  }`}
                >
                  {passwordNotice.text}
                </div>
              )}

              <form onSubmit={handlePasswordChange}>
                {profile.has_usable_password && (
                  <div className="form-div">
                    <label htmlFor="old-password">Current Password</label>
                    <div className="auth-input-wrapper">
                      <input
                        id="old-password"
                        type={showOldPw ? "text" : "password"}
                        value={oldPassword}
                        onChange={(e) => setOldPassword(e.target.value)}
                        placeholder="Enter current password"
                        autoComplete="current-password"
                        disabled={savingPassword}
                        required
                      />
                      <button
                        type="button"
                        className="auth-input-toggle"
                        onClick={() => setShowOldPw(!showOldPw)}
                        tabIndex={-1}
                        aria-label={showOldPw ? "Hide current password" : "Show current password"}
                      >
                        <EyeIcon open={showOldPw} />
                      </button>
                    </div>
                  </div>
                )}

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 w-full">
                  <div className="form-div">
                    <label htmlFor="new-password">New Password</label>
                    <div className="auth-input-wrapper">
                      <input
                        id="new-password"
                        type={showNewPw ? "text" : "password"}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        placeholder="At least 8 characters"
                        autoComplete="new-password"
                        disabled={savingPassword}
                        required
                      />
                      <button
                        type="button"
                        className="auth-input-toggle"
                        onClick={() => setShowNewPw(!showNewPw)}
                        tabIndex={-1}
                        aria-label={showNewPw ? "Hide new password" : "Show new password"}
                      >
                        <EyeIcon open={showNewPw} />
                      </button>
                    </div>
                  </div>

                  <div className="form-div">
                    <label htmlFor="confirm-new-password">
                      Confirm New Password
                    </label>
                    <div className="auth-input-wrapper">
                      <input
                        id="confirm-new-password"
                        type={showConfirmPw ? "text" : "password"}
                        value={confirmPassword}
                        onChange={(e) => setConfirmPassword(e.target.value)}
                        placeholder="Re-enter new password"
                        autoComplete="new-password"
                        disabled={savingPassword}
                        required
                      />
                      <button
                        type="button"
                        className="auth-input-toggle"
                        onClick={() => setShowConfirmPw(!showConfirmPw)}
                        tabIndex={-1}
                        aria-label={
                          showConfirmPw ? "Hide confirm password" : "Show confirm password"
                        }
                      >
                        <EyeIcon open={showConfirmPw} />
                      </button>
                    </div>
                  </div>
                </div>

                {/* Password Requirements Indicator */}
                <div className="w-full p-3.5 rounded-xl bg-[#f7f8fc] border border-[#e5e7eb] grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <span className={hasMinLength ? "text-[#059669] font-medium" : "text-[#6b7280]"}>
                    {hasMinLength ? "✓" : "○"} At least 8 characters
                  </span>
                  <span className={hasLetter ? "text-[#059669] font-medium" : "text-[#6b7280]"}>
                    {hasLetter ? "✓" : "○"} Contains letters
                  </span>
                  <span className={hasNumberOrSymbol ? "text-[#059669] font-medium" : "text-[#6b7280]"}>
                    {hasNumberOrSymbol ? "✓" : "○"} Contains a number or symbol
                  </span>
                  <span className={passwordsMatch ? "text-[#059669] font-medium" : "text-[#6b7280]"}>
                    {passwordsMatch ? "✓" : "○"} Passwords match
                  </span>
                </div>

                <button
                  type="submit"
                  className="primary-button disabled:opacity-60"
                  disabled={savingPassword}
                >
                  {savingPassword
                    ? "Updating..."
                    : profile.has_usable_password
                    ? "Change Password"
                    : "Set Password"}
                </button>
              </form>
            </section>

            {/* Section 3: Account Information */}
            <section className="analysis-card">
              <div className="pb-4 mb-4 border-b border-[#f0f1f5]">
                <h2 className="text-lg font-bold text-[#1a1d2e] m-0">
                  Account Information
                </h2>
                <p className="text-xs text-[#6b7280] mt-0.5 m-0">
                  Read-only details for your HireLens AI account.
                </p>
              </div>

              <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 m-0">
                <div className="analysis-category-card">
                  <dt className="text-xs font-semibold text-[#6b7280]">
                    Username
                  </dt>
                  <dd className="text-sm font-bold text-[#1a1d2e] m-0 mt-1">
                    {profile.username}
                  </dd>
                </div>

                <div className="analysis-category-card">
                  <dt className="text-xs font-semibold text-[#6b7280]">
                    Email Address
                  </dt>
                  <dd className="text-sm font-bold text-[#1a1d2e] m-0 mt-1 break-all">
                    {profile.email || "Not set"}
                  </dd>
                </div>

                <div className="analysis-category-card">
                  <dt className="text-xs font-semibold text-[#6b7280]">
                    Account Created
                  </dt>
                  <dd className="text-sm font-bold text-[#1a1d2e] m-0 mt-1">
                    {joinedDate}
                  </dd>
                </div>

                <div className="analysis-category-card">
                  <dt className="text-xs font-semibold text-[#6b7280]">
                    Authentication Method
                  </dt>
                  <dd className="text-sm font-bold text-[#1a1d2e] m-0 mt-1">
                    {authMethod}
                  </dd>
                </div>
              </dl>
            </section>
          </div>
        )}
      </main>
    </div>
  );
}
