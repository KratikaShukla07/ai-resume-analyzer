import { type RouteConfig, index, route} from "@react-router/dev/routes";

export default [
  index("routes/home.tsx"),
  route("auth", "routes/auth.tsx"),
  route("forgot-password", "routes/forgot-password.tsx"),
  route("reset-password", "routes/reset-password.tsx"),
  route("verify-email", "routes/verify-email.tsx"),
  route("profile", "routes/profile.tsx"),
  route("history", "routes/history.tsx"),
  route("upload", "routes/upload.tsx"),
  route("/resume/:id", "routes/resume.tsx"),
  route("wipe", "routes/wipe.tsx"),
] satisfies RouteConfig;
