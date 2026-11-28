import { Link, useNavigate, useLocation } from "react-router";
import { isAuthenticated, signOut, getCurrentUsername } from "~/lib/api";

const IconDashboard = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <rect x="3" y="3" width="7" height="7" />
    <rect x="14" y="3" width="7" height="7" />
    <rect x="14" y="14" width="7" height="7" />
    <rect x="3" y="14" width="7" height="7" />
  </svg>
);

const IconUpload = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
    <polyline points="17 8 12 3 7 8" />
    <line x1="12" y1="3" x2="12" y2="15" />
  </svg>
);

const IconHistory = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
    <polyline points="14 2 14 8 20 8" />
    <line x1="16" y1="13" x2="8" y2="13" />
    <line x1="16" y1="17" x2="8" y2="17" />
  </svg>
);

const IconProfile = () => (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
    <circle cx="12" cy="7" r="4" />
  </svg>
);

const IconLogout = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
    <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
    <polyline points="16 17 21 12 16 7" />
    <line x1="21" y1="12" x2="9" y2="12" />
  </svg>
);

const DashboardSidebar = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const username = getCurrentUsername();

  const handleLogout = () => {
    signOut();
    navigate("/auth?next=/", { replace: true });
  };

  const links = [
    { label: "Dashboard", path: "/", icon: <IconDashboard /> },
    { label: "Analyze Resume", path: "/upload", icon: <IconUpload /> },
    { label: "Resume History", path: "/history", icon: <IconHistory /> },
    { label: "Profile Settings", path: "/profile", icon: <IconProfile /> },
  ];

  const initials = username
    ? username.slice(0, 2).toUpperCase()
    : "U";

  return (
    <aside className="dashboard-sidebar">
      {/* Logo */}
      <Link to="/" className="dashboard-logo">
        HireLens AI<span>.</span>
      </Link>

      {/* Navigation */}
      <div className="sidebar-nav-section">
        <p className="sidebar-heading">Workspace</p>
        <nav className="sidebar-links">
          {links.map((link) => (
            <Link
              key={link.path}
              to={link.path}
              className={`sidebar-link ${location.pathname === link.path ? "active" : ""}`}
            >
              {link.icon}
              {link.label}
            </Link>
          ))}
        </nav>
      </div>

      {/* Bottom: user info + logout */}
      <div className="sidebar-bottom">
        {isAuthenticated() && username && (
          <Link
            to="/profile"
            className="sidebar-user-info no-underline hover:bg-[#f7f8fc] rounded-lg transition-colors"
          >
            <div className="sidebar-user-avatar">{initials}</div>
            <div className="min-w-0">
              <p className="sidebar-user-name">{username}</p>
              <p className="sidebar-user-role">Manage profile</p>
            </div>
          </Link>
        )}

        {isAuthenticated() && (
          <button onClick={handleLogout} className="sidebar-logout">
            <IconLogout />
            Sign out
          </button>
        )}
      </div>
    </aside>
  );
};

export default DashboardSidebar;
