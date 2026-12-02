import { NavLink } from "react-router-dom";
import Icon from "./Icons";

const SETS = {
  member: [
    { to: "/portal", label: "Home", icon: "home", end: false },
    { to: "/billing", label: "Bills", icon: "invoice" },
    { to: "/payments", label: "Pay", icon: "wallet" },
    { to: "/complaints", label: "Help", icon: "alert" },
    { to: "/profile", label: "Me", icon: "user" },
  ],
  security: [
    { to: "/visitors", label: "Gate", icon: "shield" },
    { to: "/notices", label: "Notices", icon: "bell" },
    { to: "/complaints", label: "Help", icon: "alert" },
    { to: "/profile", label: "Me", icon: "user" },
  ],
};

export default function MobileTabs({ roleKey, onMore }) {
  const items = roleKey === "security" ? SETS.security : roleKey === "resident" || roleKey === "tenant" ? SETS.member : null;
  if (!items) return null;

  return (
    <nav className="mobile-tabs" aria-label="App shortcuts">
      {items.map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) => `mobile-tab ${isActive ? "active" : ""}`}
        >
          <Icon name={item.icon} size={20} />
          <span>{item.label}</span>
        </NavLink>
      ))}
      {onMore && (
        <button type="button" className="mobile-tab" onClick={onMore} aria-label="Open menu">
          <Icon name="menu" size={20} />
          <span>More</span>
        </button>
      )}
    </nav>
  );
}
