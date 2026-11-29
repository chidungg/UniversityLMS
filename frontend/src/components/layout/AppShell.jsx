import { Outlet } from "react-router-dom";
import { Topbar } from "./Topbar";
import "../../pages/student/student.css";

export const AppShell = () => {
  return (
    <div className="lms-workspace lms-portal-student student-workspace student-shell">
      <a className="skip-link" href="#student-main">Skip to main content</a>
      <Topbar />
      <main id="student-main" tabIndex={-1} className="lms-main student-main">
        <div className="lms-main-inner">
          <Outlet />
        </div>
      </main>
      <footer className="student-footer">
        <div className="student-footer-inner">
          <div>
            <p className="student-footer-label">University LMS</p>
            <p>Project on Software Engineering · Group 18</p>
          </div>
          <div className="student-footer-supervisor">
            <p className="student-footer-label">Project Supervisor</p>
            <p>Dr. Le Van Vinh</p>
          </div>
        </div>
        <p className="student-footer-copyright">Copyright © 2026 University LMS</p>
      </footer>
    </div>
  );
};
