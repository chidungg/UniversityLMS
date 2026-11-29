import { useEffect, useRef, useState } from "react";
import { Link, NavLink, useLocation, useNavigate } from "react-router-dom";
import { ChevronDown, MessagesSquare, Search, UserRound } from "lucide-react";
import { useAuth } from "../../app/AuthContext";
import { ChangePasswordDialog } from "../../features/auth/AuthenticationPage";

export const Topbar = () => {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const { pathname } = useLocation();
  const account = useRef(null);
  const accountSummary = useRef(null);
  const [passwordDialogOpen, setPasswordDialogOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const [logoutError, setLogoutError] = useState("");
  const displayName = user?.fullName?.trim() || "Student Account";

  useEffect(() => {
    account.current.open = false;
  }, [pathname]);

  useEffect(() => {
    const disclosure = account.current;
    function dismiss(event) {
      if (!disclosure.contains(event.target)) disclosure.open = false;
    }

    document.addEventListener("pointerdown", dismiss);
    return () => document.removeEventListener("pointerdown", dismiss);
  }, []);

  function openPasswordDialog() {
    account.current.open = false;
    accountSummary.current.focus();
    setPasswordDialogOpen(true);
  }

  async function signOut() {
    if (loggingOut) return;
    setLoggingOut(true);
    setLogoutError("");
    try {
      await logout();
      navigate("/login");
    } catch (error) {
      setLogoutError(error.message || "Unable to sign out. Please try again.");
      setLoggingOut(false);
    }
  }

  return (
    <>
      <header className="student-header">
        <div className="student-header-inner">
          <Link to="/student/courses" className="student-brand">
            <img className="student-brand-logo" src="/logoUTE.webp" alt="HCM-UTE" width="82" height="82" />
            <span>University LMS</span>
          </Link>

          <nav className="student-primary-nav" aria-label="Student navigation">
            <NavLink to="/student/courses">My Courses</NavLink>
            <NavLink to="/student/dashboard">Dashboard</NavLink>
          </nav>

          <div className="student-header-tools">
            <NavLink className="student-header-tool" to="/student/messages" aria-label="Messages" title="Messages">
              <MessagesSquare size={19} aria-hidden="true" />
            </NavLink>
            <Link className="student-header-tool" to="/student/search" aria-label="Search coursework" title="Search coursework">
              <Search size={19} aria-hidden="true" />
            </Link>
            <details
              className="student-account"
              ref={account}
              onKeyDown={(event) => {
                if (event.key === "Escape" && event.currentTarget.open) {
                  event.currentTarget.open = false;
                  accountSummary.current.focus();
                }
              }}
            >
              <summary ref={accountSummary} aria-label={`Account options for ${displayName}`}>
                <UserRound size={18} aria-hidden="true" />
                <span>{displayName}</span>
                <ChevronDown size={15} aria-hidden="true" />
              </summary>
              <div className="student-account-panel">
                {user?.email && <span>{user.email}</span>}
                <button type="button" aria-haspopup="dialog" onClick={openPasswordDialog}>Change password</button>
                <button type="button" disabled={loggingOut} onClick={signOut}>
                  {loggingOut ? "Signing out…" : "Log out"}
                </button>
              </div>
            </details>
          </div>
        </div>
        {logoutError && <p role="alert" className="student-logout-error">{logoutError}</p>}
      </header>
      {passwordDialogOpen && <ChangePasswordDialog onDismiss={() => setPasswordDialogOpen(false)} />}
    </>
  );
};
