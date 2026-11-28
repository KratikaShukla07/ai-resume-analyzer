import {
  isRouteErrorResponse,
  Links,
  Meta,
  Outlet,
  Scripts,
  ScrollRestoration,
} from "react-router";

import type { Route } from "./+types/root";
import "./app.css";

export const links: Route.LinksFunction = () => [
  { rel: "preconnect", href: "https://fonts.googleapis.com" },
  {
    rel: "preconnect",
    href: "https://fonts.gstatic.com",
    crossOrigin: "anonymous",
  },
  {
    rel: "stylesheet",
    href: "https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&display=swap",
  },
];

export function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="description" content="HireLens AI — AI-powered resume analysis and career improvement platform. Get ATS scores, detailed feedback, and actionable suggestions to land your next role." />
        <meta name="theme-color" content="#6366f1" />
        <Meta />
        <Links />
      </head>
      <body>
        {children}
        <ScrollRestoration />
        <Scripts />
      </body>
    </html>
  );
}

export default function App() {
  return <Outlet />;
}

export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  let message = "Oops!";
  let details = "An unexpected error occurred.";
  let stack: string | undefined;

  if (isRouteErrorResponse(error)) {
    message = error.status === 404 ? "404" : "Error";
    details =
      error.status === 404
        ? "The requested page could not be found."
        : error.statusText || details;
  } else if (import.meta.env.DEV && error && error instanceof Error) {
    details = error.message;
    stack = error.stack;
  }

  return (
    <main style={{ padding: "2rem", maxWidth: "600px", margin: "4rem auto", fontFamily: "Inter, sans-serif" }}>
      <h1 style={{ color: "#1a1d2e", fontSize: "2rem", fontWeight: 700 }}>{message}</h1>
      <p style={{ color: "#6b7280", marginTop: "0.5rem" }}>{details}</p>
      {stack && (
        <pre style={{ background: "#f7f8fc", padding: "1rem", borderRadius: "8px", overflowX: "auto", fontSize: "0.8rem", marginTop: "1rem" }}>
          <code>{stack}</code>
        </pre>
      )}
    </main>
  );
}
