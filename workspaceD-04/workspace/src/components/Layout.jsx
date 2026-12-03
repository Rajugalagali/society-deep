import { useEffect, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import Icon from "./Icons";
import { Avatar, Drawer, IconButton } from "./UI";
import { useRole } from "../RoleContext";
import { useTheme } from "../ThemeContext";
import { apiGet } from "../api";
import { fmtDate, inr } from "../utils";
import MobileTabs from "./MobileTabs";
import InstallBanner from "./InstallBanner";

const GROUPS = [
  {
    label: "Workspace",
    items: [
      { to: "/", label: "Dashboard", icon: "overview", end: true },
      { to: "/members", label: "Residents", icon: "users" },
      { to: "/buildings", label: "Buildings & flats", icon: "building" },
      { to: "/complaints", label: "Complaints", icon: "alert" },
      { to: "/notices", label: "Notices", icon: "bell" },
      { to: "/visitors", label: "Visitors & gate", icon: "shield" },
      { to: "/parking", label: "Parking", icon: "building" },
      { to: "/amenities", label: "Amenities", icon: "sparkles" },
      { to: "/services", label: "Services", icon: "tool" },
    ],
  },
  {
    label: "Finance",
    items: [
      { to: "/billing", label: "Billing & invoices", icon: "invoice" },
      { to: "/payments", label: "Payments", icon: "wallet" },
      { to: "/bank-accounts", label: "Bank accounts", icon: "bank" },
      { to: "/reconciliation", label: "Reconciliation", icon: "scale" },
      { to: "/reports", label: "Reports", icon: "chart" },
      { to: "/expenses", label: "Expenses", icon: "receipt" },
      { to: "/expense-categories", label: "Expense categories", icon: "folder" },
    ],
  },
  {
    label: "Community",
    items: [
      { to: "/staff", label: "Staff & vendors", icon: "users" },
      { to: "/documents", label: "Documents", icon: "receipt" },
      { to: "/meetings", label: "Meetings & events", icon: "calendar" },
      { to: "/resolutions", label: "Resolutions", icon: "scale" },
      { to: "/polls", label: "Polls & voting", icon: "chart" },
      { to: "/pets", label: "Pets", icon: "paw" },
    ],
  },
  {
    label: "My workspace",
    items: [
      { to: "/portal", label: "My home", icon: "home" },
      { to: "/tasks", label: "My tasks", icon: "invoice" },
      { to: "/licenses", label: "License Manager", icon: "key" },
      { to: "/societies", label: "Societies", icon: "building" },
      { to: "/users", label: "Users Management", icon: "users" },
      { to: "/ads", label: "Ad Management", icon: "megaphone" },
      { to: "/delivery-companies", label: "Delivery Companies", icon: "sparkles" },
      { to: "/roles", label: "Roles & access", icon: "shield" },
      { to: "/languages", label: "Language", icon: "globe" },
      { to: "/subscriptions", label: "Subscription Management", icon: "wallet" },
      { to: "/notifications", label: "Notification Settings", icon: "bell" },
      { to: "/system-update", label: "System Update", icon: "refresh" },
      { to: "/system-settings", label: "System Settings", icon: "settings" },
    ],
  },
  {
    label: "System",
    items: [
      { to: "/access", label: "Users & access", icon: "shield" },
      { to: "/team", label: "Team management", icon: "users" },
      { to: "/assets", label: "Assets & inventory", icon: "building" },
      { to: "/audit", label: "Audit log", icon: "receipt" },
      { to: "/settings", label: "Settings", icon: "settings" },
    ],
  },
];

const TITLES = {
  "/": "Dashboard",
  "/dashboard": "Dashboard",
  "/members": "Residents",
  "/billing": "Billing & invoices",
  "/payments": "Payments",
  "/bank-accounts": "Bank accounts",
  "/reconciliation": "Reconciliation",
  "/reports": "Reports",
  "/complaints": "Complaints",
  "/notices": "Notices",
  "/visitors": "Visitors & gate",
  "/amenities": "Amenities",
  "/services": "Services",
  "/staff": "Staff & vendors",
  "/documents": "Documents",
  "/meetings": "Meetings & events",
  "/settings": "Settings",
  "/portal": "My home",
  "/tasks": "My tasks",
  "/societies": "Societies",
  "/societies/new": "Create New Society",
  "/users": "Users Management",
  "/users/new": "Create User",
  "/ads": "Ad Management",
  "/ads/new": "Create Ad Campaign",
  "/delivery-companies": "Delivery Companies",
  "/roles": "Roles & access",
  "/languages": "Language",
  "/subscriptions": "Subscription Management",
  "/notifications": "Notification Settings",
  "/system-update": "System Update",
  "/system-settings": "System Settings",
  "/licenses": "License Manager",
  "/parking": "Parking",
  "/assets": "Assets & inventory",
  "/expenses": "Expenses",
  "/expense-categories": "Expense categories",
  "/resolutions": "Resolutions",
  "/polls": "Polls & voting",
  "/pets": "Pets",
  "/audit": "Audit log",
  "/buildings": "Buildings & flats",
  "/access": "Users & access",
  "/team": "Team management",
  "/profile": "My Profile",
};

export default function Layout() {
  const [open, setOpen] = useState(false);
  const [roleOpen, setRoleOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifItems, setNotifItems] = useState([]);
  const [query, setQuery] = useState("");
  const [society, setSociety] = useState({ name: "Deep-Kiran Society", units: 56, city: "Thane" });
  const location = useLocation();
  const navigate = useNavigate();
  const { role, logout } = useRole();
  const { mode, toggle } = useTheme();
  const title = TITLES[location.pathname]
    || (location.pathname.startsWith("/users/") && location.pathname.endsWith("/edit") ? "Edit User" : "")
    || (location.pathname.startsWith("/ads/") && location.pathname.endsWith("/edit") ? "Edit Ad Campaign" : "")
    || (location.pathname.startsWith("/notifications/") ? "Configure Template" : "")
    || "Dashboard";
  const canSearch = role.access.includes("/members");
  const canFinance = role.access.includes("/billing") || role.access.includes("/reports");
  const showTabs = role.key === "resident" || role.key === "tenant" || role.key === "security";

  const groups = GROUPS.map((group) => ({
    ...group,
    items: group.items.filter((item) => role.access.includes(item.to)),
  })).filter((group) => group.items.length);

  useEffect(() => {
    setOpen(false);
    setRoleOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    apiGet("/api/settings")
      .then((data) => {
        const s = data?.society || {};
        setSociety({
          name: s.name || "Deep-Kiran Society",
          units: s.units || 56,
          city: /thane/i.test(s.address || "") ? "Thane" : ((s.address || "Thane").split(",").pop()?.trim() || "Thane"),
        });
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const path = location.pathname === "/dashboard" ? "/" : location.pathname;
    const allowed = role.access.includes(path)
      || (path.startsWith("/users/") && role.access.includes("/users"))
      || (path.startsWith("/ads/") && role.access.includes("/ads"))
      || (path.startsWith("/notifications/") && role.access.includes("/notifications"));
    if (!allowed) navigate(role.home, { replace: true });
  }, [role, location.pathname, navigate]);

  useEffect(() => {
    let active = true;
    const can = (path) => role.access.includes(path);
    const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;

    if (role.memberId) {
      apiGet(`/api/portal/${role.memberId}`)
        .then((portal) => {
          if (!active) return;
          const items = [];
          if (portal.outstanding > 0) {
            items.push({
              icon: "wallet", tone: "amber",
              title: `₹${portal.outstanding.toLocaleString("en-IN")} outstanding`,
              meta: portal.currentInvoice ? `${portal.currentInvoice.periodLabel} bill · due ${fmtDate(portal.currentInvoice.dueDate)}` : "Maintenance dues pending",
              to: "/portal",
            });
          }
          const open = portal.complaints.filter((c) => c.status !== "Resolved");
          if (open.length) {
            items.push({ icon: "alert", tone: "blue", title: `${plural(open.length, "complaint")} in progress`, meta: open[0].title, to: "/complaints" });
          }
          const upcoming = portal.bookings.filter((b) => b.date >= "2026-10-23" && b.status !== "Cancelled");
          if (upcoming.length) {
            items.push({ icon: "calendar", tone: "violet", title: `${plural(upcoming.length, "booking")} coming up`, meta: `${upcoming[0].amenityName} · ${upcoming[0].date}`, to: "/amenities" });
          }
          if (portal.notices[0]) {
            items.push({ icon: "bell", tone: "green", title: portal.notices[0].title, meta: `Notice · ${portal.notices[0].category}`, to: "/notices" });
          }
          setNotifItems(items);
        })
        .catch(() => {});
      return () => { active = false; };
    }

    apiGet("/api/operations-summary")
      .then((summary) => {
        if (!active) return;
        const items = [];
        if (can("/complaints") && summary.complaints.open) {
          items.push({
            icon: "alert", tone: "amber",
            title: `${plural(summary.complaints.open, "open complaint")}`,
            meta: summary.complaints.urgent ? `${summary.complaints.urgent} urgent · needs attention` : "Review the queue",
            to: "/complaints",
          });
        }
        if (can("/visitors") && summary.visitors.expected) {
          items.push({ icon: "shield", tone: "blue", title: `${plural(summary.visitors.expected, "visitor")} expected`, meta: "Pre-approved and waiting at the gate", to: "/visitors" });
        }
        if (can("/amenities") && summary.bookings.pending) {
          items.push({ icon: "calendar", tone: "violet", title: `${plural(summary.bookings.pending, "booking")} pending`, meta: "Confirm amenity requests", to: "/amenities" });
        }
        if (can("/expenses") && summary.expenses?.pending) {
          items.push({
            icon: "receipt", tone: "amber",
            title: `${plural(summary.expenses.pending, "expense")} pending approval`,
            meta: `${inr(summary.expenses.pendingAmount)} awaiting a decision`,
            to: "/expenses",
          });
        }
        if (can("/resolutions") && summary.resolutions?.open) {
          items.push({
            icon: "scale", tone: "violet",
            title: `${plural(summary.resolutions.open, "resolution")} open for voting`,
            meta: "Members can vote until the closing date",
            to: "/resolutions",
          });
        }
        if (can("/meetings") && summary.nextMeeting) {
          items.push({ icon: "users", tone: "blue", title: summary.nextMeeting.title, meta: `${fmtDate(summary.nextMeeting.date)} at ${summary.nextMeeting.time} · ${summary.nextMeeting.venue}`, to: "/meetings" });
        }
        if (can("/notices") && summary.notices.latest) {
          items.push({ icon: "bell", tone: "green", title: summary.notices.latest.title, meta: `Notice · ${summary.notices.latest.category}`, to: "/notices" });
        }
        setNotifItems(items);
      })
      .catch(() => {});
    return () => { active = false; };
  }, [role, notifOpen]);

  const submitSearch = (e) => {
    e.preventDefault();
    if (query.trim()) navigate(`/members?q=${encodeURIComponent(query.trim())}`);
  };

  return (
    <div className={`app-shell ${showTabs ? "has-mobile-tabs" : ""}`}>
      <aside className={`sidebar ${open ? "open" : ""}`}>
        <div className="brand">
          <span className="brand-mark">
            <svg viewBox="0 0 32 32" width="26" height="26" fill="none">
              <path d="M16 3c6 2.4 9.5 7 9.5 12.4C25.5 22 21.3 27 16 29c-5.3-2-9.5-7-9.5-13.6C6.5 10 10 5.4 16 3Z" stroke="currentColor" strokeWidth="1.6" />
              <path d="M16 26V11M16 17l4.5-4M16 20l-4-3.5" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </span>
          <div className="brand-copy">
            <strong>Deep-Kiran</strong>
            <span>Society Console</span>
          </div>
          <button className="sidebar-close" onClick={() => setOpen(false)} aria-label="Close menu">
            <Icon name="close" size={18} />
          </button>
        </div>

        <div className="society-pill">
          <span className="society-badge">{role.key === "super_admin" ? "MC" : "DK"}</span>
          <div>
            <strong>{role.key === "super_admin" ? "Societify" : society.name}</strong>
            <span>{role.key === "super_admin" ? "5 societies · Platform" : `${society.units} units · ${society.city}`}</span>
          </div>
          <Icon name="chevronDown" size={15} />
        </div>

        <nav className="nav">
          {groups.map((group, gi) => (
            <div key={group.label}>
              <p className={`nav-label ${gi > 0 ? "nav-label-gap" : ""}`}>{group.label}</p>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) => `nav-item ${isActive ? "active" : ""}`}
                >
                  <Icon name={item.icon} size={18} />
                  <span>{item.label}</span>
                </NavLink>
              ))}
            </div>
          ))}
        </nav>

        <div className="sidebar-card">
          <span className="sidebar-card-icon">
            <Icon name={role.card.icon} size={16} />
          </span>
          <p className="sidebar-card-title">{role.card.title}</p>
          <p className="sidebar-card-copy">{role.card.copy}</p>
          <button onClick={() => navigate(role.card.link)} className="sidebar-card-link">
            {role.card.linkLabel} <Icon name="arrowRight" size={14} />
          </button>
        </div>

        <button type="button" className="sidebar-foot" onClick={() => navigate("/profile")}>
          <Avatar name={role.person} src={role.avatar} size={36} />
          <div>
            <strong>{role.person}</strong>
            <span>{role.label}</span>
          </div>
          <Icon name="chevronRight" size={16} />
        </button>
      </aside>

      {open && <div className="sidebar-scrim" onClick={() => setOpen(false)} />}

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="menu-btn" onClick={() => setOpen(true)} aria-label="Open menu">
              <Icon name="menu" size={20} />
            </button>
            <div className="crumb">
              <span>{role.key === "super_admin" ? "Platform" : "Console"}</span>
              <Icon name="chevronRight" size={13} />
              <strong>{title}</strong>
            </div>
          </div>
          <div className="topbar-right">
            {canSearch && (
              <form className="global-search" onSubmit={submitSearch}>
                <Icon name="search" size={16} />
                <input
                  placeholder="Search residents, units or invoices"
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <kbd>⌘K</kbd>
              </form>
            )}
            {canFinance && (
              <span className="fy-chip">
                <Icon name="calendar" size={14} /> FY 2026–27
              </span>
            )}
            <IconButton
              icon={mode === "dark" ? "sun" : "moon"}
              label={mode === "dark" ? "Switch to light mode" : "Switch to dark mode"}
              className="theme-toggle"
              size={18}
              onClick={toggle}
            />
            <div className="bell-wrap">
              <IconButton icon="bell" label="Notifications" className="bell" size={19} onClick={() => setNotifOpen(true)} />
              {notifItems.length > 0 && <span className="bell-count">{notifItems.length}</span>}
            </div>
            <div className="role-switch">
              <button
                className={`topbar-user ${roleOpen ? "open" : ""}`}
                onClick={() => setRoleOpen((v) => !v)}
                aria-label="Switch role"
              >
                <Avatar name={role.person} src={role.avatar} size={34} />
                <div>
                  <strong>{role.person}</strong>
                  <span>{role.short}</span>
                </div>
                <Icon name="chevronDown" size={14} />
              </button>
              {roleOpen && (
                <>
                  <div className="menu-scrim" onClick={() => setRoleOpen(false)} />
                  <div className="role-menu account-menu">
                    <button
                      type="button"
                      className="role-menu-item"
                      onClick={() => {
                        setRoleOpen(false);
                        navigate("/profile");
                      }}
                    >
                      <Icon name="user" size={16} />
                      <div>
                        <strong>Profile</strong>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="role-menu-item"
                      onClick={() => {
                        setRoleOpen(false);
                        navigate("/profile#password");
                      }}
                    >
                      <Icon name="settings" size={16} />
                      <div>
                        <strong>Change Password</strong>
                      </div>
                    </button>
                    <button
                      type="button"
                      className="role-menu-item is-danger"
                      onClick={() => {
                        setRoleOpen(false);
                        logout();
                        navigate("/login");
                      }}
                    >
                      <Icon name="logOut" size={16} />
                      <div>
                        <strong>Log out</strong>
                      </div>
                    </button>
                  </div>
                </>
              )}
            </div>
          </div>
        </header>

        <main className="content">
          <InstallBanner />
          <Outlet />
        </main>
      </div>
      {showTabs && <MobileTabs roleKey={role.key} onMore={() => setOpen(true)} />}

      <Drawer open={notifOpen} onClose={() => setNotifOpen(false)} title="Notifications" subtitle="What needs your attention today">
        {!notifItems.length ? (
          <div className="notif-empty">
            <span className="notif-empty-icon"><Icon name="check" size={20} /></span>
            <p>You are all caught up.</p>
            <span>New alerts about complaints, visitors and bookings will appear here.</span>
          </div>
        ) : (
          <div className="notif-list">
            {notifItems.map((item) => (
              <button
                key={item.title}
                type="button"
                className="notif-item"
                onClick={() => {
                  setNotifOpen(false);
                  navigate(item.to);
                }}
              >
                <span className={`notif-icon notif-${item.tone}`}><Icon name={item.icon} size={17} /></span>
                <span className="notif-copy">
                  <strong>{item.title}</strong>
                  <span>{item.meta}</span>
                </span>
                <Icon name="chevronRight" size={15} />
              </button>
            ))}
          </div>
        )}</Drawer>
    </div>
  );
}
