import type {
  Feedback,
  JobMatchResult,
  Resume,
  ResumeImprovementResult,
  UserProfile,
} from "../types";

const API_BASE = "http://localhost:8000/api";
const AUTH_TOKEN_KEY = "authToken";
const AUTH_REFRESH_KEY = "authRefreshToken";
const AUTH_USERNAME_KEY = "authUsername";

const getAuthToken = () => {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(AUTH_TOKEN_KEY);
};

const getRefreshToken = () => {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(AUTH_REFRESH_KEY);
};

const setAuthToken = (token: string, refreshToken: string, username: string) => {
  if (typeof window === "undefined") return;
  localStorage.setItem(AUTH_TOKEN_KEY, token);
  localStorage.setItem(AUTH_REFRESH_KEY, refreshToken);
  localStorage.setItem(AUTH_USERNAME_KEY, username);
};

const clearAuthToken = () => {
  if (typeof window === "undefined") return;
  localStorage.removeItem(AUTH_TOKEN_KEY);
  localStorage.removeItem(AUTH_REFRESH_KEY);
  localStorage.removeItem(AUTH_USERNAME_KEY);
};

const getAuthUsername = () => {
  if (typeof window === "undefined") return null;
  return localStorage.getItem(AUTH_USERNAME_KEY);
};

const authHeader = () => {
  const token = getAuthToken();
  const headers: Record<string, string> = {};
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }
  return headers;
};

const refreshAuthToken = async () => {
  const refreshToken = getRefreshToken();
  if (!refreshToken) {
    clearAuthToken();
    return null;
  }

  const response = await fetch(`${API_BASE}/auth/refresh/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ refresh: refreshToken }),
  });

  if (!response.ok) {
    clearAuthToken();
    return null;
  }

  const data = await response.json();
  const access = data.access || data.tokens?.access || null;
  const refresh = data.refresh || data.tokens?.refresh || refreshToken;

  if (!access) {
    clearAuthToken();
    return null;
  }

  const username = getAuthUsername() || "";
  setAuthToken(access, refresh, username);
  return access;
};

const fetchWithAuth = async (url: string, options: RequestInit = {}) => {
  const mergedOptions = {
    ...options,
    headers: {
      ...((options.headers as Record<string, string>) || {}),
      ...authHeader(),
    },
  };

  let response: Response;
  try {
    response = await fetch(url, mergedOptions);
  } catch {
    throw new Error(
      `Unable to reach the HireLens AI server at ${API_BASE}. Please make sure the Django backend is running.`
    );
  }

  if (response.status === 401) {
    const newAccess = await refreshAuthToken();
    if (!newAccess) {
      throw new Error("Session expired. Please sign in again.");
    }

    try {
      response = await fetch(url, {
        ...mergedOptions,
        headers: {
          ...((mergedOptions.headers as Record<string, string>) || {}),
          Authorization: `Bearer ${newAccess}`,
        },
      });
    } catch {
      throw new Error(
        `Unable to reach the HireLens AI server at ${API_BASE}. Please make sure the Django backend is running.`
      );
    }
  }

  return response;
};

const normalizeResume = (raw: any): Resume => ({
  id: String(raw.id),
  companyName: raw.company_name || "",
  jobTitle: raw.job_title || "",
  jobDescription: raw.job_description || "",
  imagePath: raw.image_file || "",
  resumePath: raw.pdf_file || "",
  feedback: raw.feedback ?? null,
  uploadedAt: raw.uploaded_at || "",
});

export const isAuthenticated = () => Boolean(getAuthToken());

export const getCurrentUsername = () => getAuthUsername() || "";

const extractErrorMessage = async (response: Response, fallback: string): Promise<string> => {
  try {
    const text = await response.text();
    if (!text) return fallback;
    const parsed = JSON.parse(text);
    if (typeof parsed.error === "string") return parsed.error;
    if (typeof parsed.detail === "string") return parsed.detail;
    if (typeof parsed.message === "string") return parsed.message;
    for (const [key, val] of Object.entries(parsed)) {
      if (Array.isArray(val) && val.length > 0) {
        return `${key.replace(/_/g, " ")}: ${val[0]}`;
      }
      if (typeof val === "string") {
        return val;
      }
    }
    return fallback;
  } catch {
    return fallback;
  }
};

export const signIn = async (identifier: string, password: string) => {
  const response = await fetch(`${API_BASE}/auth/login/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ identifier, password }),
  });

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Invalid email/username or password."));
  }

  const data = await response.json();
  const accessToken = data.access || data.tokens?.access || null;
  const refreshToken = data.refresh || data.tokens?.refresh || null;

  if (!accessToken || !refreshToken) {
    throw new Error("Missing authentication tokens from login response");
  }

  const resolvedUsername = data.user?.username || identifier;
  setAuthToken(accessToken, refreshToken, resolvedUsername);
  return { token: accessToken, username: resolvedUsername, user: data.user as UserProfile | undefined };
};

export const registerUser = async (payload: {
  email: string;
  password: string;
  username?: string;
  first_name?: string;
  last_name?: string;
}) => {
  const response = await fetch(`${API_BASE}/auth/register/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Registration failed."));
  }

  const data = await response.json();
  if (data.access && data.refresh) {
    const resolvedUsername = data.user?.username || payload.username || payload.email;
    setAuthToken(data.access, data.refresh, resolvedUsername);
  }
  return data;
};

export const signInWithGoogle = async (credential: string) => {
  const response = await fetch(`${API_BASE}/auth/google/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ credential }),
  });

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Google Sign-In failed."));
  }

  const data = await response.json();
  const accessToken = data.access || null;
  const refreshToken = data.refresh || null;
  if (!accessToken || !refreshToken) {
    throw new Error("Missing authentication tokens from Google Sign-In response.");
  }

  const resolvedUsername = data.user?.username || data.user?.email || "";
  setAuthToken(accessToken, refreshToken, resolvedUsername);
  return data;
};

export const requestPasswordReset = async (email: string): Promise<{ message: string }> => {
  const response = await fetch(`${API_BASE}/auth/password-reset/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Failed to request password reset."));
  }

  return response.json();
};

export const confirmPasswordReset = async (payload: {
  uid: string;
  token: string;
  new_password: string;
}): Promise<{ message: string }> => {
  const response = await fetch(`${API_BASE}/auth/password-reset/confirm/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });

  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Failed to reset password."));
  }

  return response.json();
};

export const getProfile = async (): Promise<UserProfile> => {
  const response = await fetchWithAuth(`${API_BASE}/auth/me/`);
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Failed to load profile."));
  }
  return response.json();
};

export const updateProfile = async (payload: {
  first_name: string;
  last_name: string;
}): Promise<UserProfile> => {
  const response = await fetchWithAuth(`${API_BASE}/auth/me/`, {
    method: "PATCH",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Failed to update profile."));
  }
  return response.json();
};

export const requestEmailChange = async (
  newEmail: string
): Promise<{ pending_email: string; smtp_configured: boolean; message: string }> => {
  const response = await fetchWithAuth(`${API_BASE}/auth/email-change/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ new_email: newEmail }),
  });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Failed to request email change."));
  }
  return response.json();
};

export const confirmEmailChange = async (
  token: string
): Promise<{ message: string; user: UserProfile }> => {
  const response = await fetch(`${API_BASE}/auth/email-change/confirm/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Failed to confirm email change."));
  }
  return response.json();
};

export const verifyRegistrationEmail = async (
  token: string
): Promise<{ message: string; email: string }> => {
  const response = await fetch(`${API_BASE}/auth/verify-email/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ token }),
  });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Failed to verify email."));
  }
  return response.json();
};

export const changePassword = async (payload: {
  old_password?: string;
  new_password: string;
}): Promise<{ message: string }> => {
  const response = await fetchWithAuth(`${API_BASE}/auth/change-password/`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  if (!response.ok) {
    throw new Error(await extractErrorMessage(response, "Failed to change password."));
  }
  const data = await response.json();
  if (data.access && data.refresh) {
    setAuthToken(data.access, data.refresh, getAuthUsername() || "");
  }
  return data;
};

export const signOut = () => {
  clearAuthToken();
};

export const listResumes = async (): Promise<Resume[]> => {
  const response = await fetchWithAuth(`${API_BASE}/resumes/`, {
    headers: {},
  });

  if (!response.ok) {
    throw new Error("Failed to load resumes");
  }

  const data = await response.json();
  if (!Array.isArray(data)) return [];
  return data.map(normalizeResume);
};

export const getResume = async (id: string): Promise<Resume> => {
  const response = await fetchWithAuth(`${API_BASE}/resumes/${id}/`, {
    headers: {},
  });

  if (!response.ok) {
    throw new Error("Failed to load resume");
  }

  const data = await response.json();
  return normalizeResume(data);
};

export const uploadResume = async (
  resumeFile: File,
  metadata: { company_name: string; job_title: string; job_description: string }
) => {
  const formData = new FormData();
  formData.append("pdf_file", resumeFile);
  formData.append("company_name", metadata.company_name);
  formData.append("job_title", metadata.job_title);
  formData.append("job_description", metadata.job_description);

  const response = await fetchWithAuth(`${API_BASE}/resumes/upload/`, {
    method: "POST",
    body: formData,
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Resume upload failed");
  }

  const data = await response.json();
  return {
    id: String(data.resume_id),
    pdfPath: data.pdf_path,
    imagePath: data.image_path || "",
  };
};

export const analyzeResume = async (resumeId: string, message: string) => {
  const response = await fetchWithAuth(`${API_BASE}/resumes/${resumeId}/analyze/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ message }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(body || "Analyze request failed");
  }

  return response.json();
};

export const deleteResume = async (id: string): Promise<void> => {
  const response = await fetchWithAuth(`${API_BASE}/resumes/${id}/delete/`, {
    method: "DELETE",
  });

  // 204 No Content is success, anything else that's not ok is an error
  if (!response.ok && response.status !== 204) {
    const body = await response.text();
    throw new Error(body || "Failed to delete resume");
  }
};

export const fetchFile = async (path: string): Promise<Blob> => {
  const response = await fetchWithAuth(`${API_BASE}/resumes/file/${encodeURIComponent(path)}/`, {
    headers: {},
  });

  if (!response.ok) {
    throw new Error("File not found");
  }

  return response.blob();
};

export const getJobMatch = async (resumeId: string): Promise<JobMatchResult> => {
  const response = await fetchWithAuth(`${API_BASE}/resumes/${resumeId}/match/`, {
    headers: {},
  });

  if (!response.ok) {
    let message = "Failed to compute job description match";
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore JSON parse failure
    }
    throw new Error(message);
  }

  return response.json();
};

export const generateResumeImprovements = async (
  resumeId: string,
  focus?: string
): Promise<ResumeImprovementResult> => {
  const response = await fetchWithAuth(`${API_BASE}/resumes/${resumeId}/improve/`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ focus: focus || "" }),
  });

  if (!response.ok) {
    let message = "Failed to generate resume improvements";
    try {
      const data = await response.json();
      if (data?.error) message = data.error;
    } catch {
      // ignore parse failure
    }
    throw new Error(message);
  }

  return response.json();
};
