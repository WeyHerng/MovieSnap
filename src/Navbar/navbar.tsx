import { NavLink } from "react-router-dom";
import "./navbar.css";

export default function Navbar() {
  return (
    <nav className="navbar">
      <div className="navbar__brand">
        <NavLink className="navbar__brand-link" to="/">
          MovieSnap
        </NavLink>
      </div>

      <div className="navbar__links">
        <NavLink
          to="/"
          className={({ isActive }) =>
            `navbar__link ${isActive ? "navbar__link--active" : ""}`
          }
          end
        >
          Upload
        </NavLink>

        <NavLink
          to="/results"
          className={({ isActive }) =>
            `navbar__link ${isActive ? "navbar__link--active" : ""}`
          }
        >
          Results
        </NavLink>

        <NavLink
          to="/history"
          className={({ isActive }) =>
            `navbar__link ${isActive ? "navbar__link--active" : ""}`
          }
        >
          History
        </NavLink>
      </div>
    </nav>
  );
}
