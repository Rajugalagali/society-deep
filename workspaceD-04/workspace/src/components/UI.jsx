import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icons";
import { avatarColor, fmtDateDMY, initials } from "../utils";

/* ---------------------------------- Toast --------------------------------- */

const ToastContext = createContext(null);

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const idRef = useRef(0);

  const toast = useCallback((message, tone = "success") => {
    const id = ++idRef.current;
    setToasts((t) => [...t, { id, message, tone }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3800);
  }, []);

  return (
    <ToastContext.Provider value={toast}>
      {children}
      <div className="toast-stack">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            <span className="toast-icon">
              <Icon name={t.tone === "error" ? "alert" : "check"} size={15} />
            </span>
            {t.message}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = () => useContext(ToastContext);

/* --------------------------------- Button --------------------------------- */

export function Button({
  children,
  variant = "primary",
  size = "md",
  icon,
  iconRight,
  className = "",
  type = "button",
  ...rest
}) {
  return (
    <button type={type} className={`btn btn-${variant} btn-${size} ${className}`} {...rest}>
      {icon && <Icon name={icon} size={size === "sm" ? 15 : 17} />}
      <span>{children}</span>
      {iconRight && <Icon name={iconRight} size={size === "sm" ? 15 : 17} />}
    </button>
  );
}

export function IconButton({ icon, label, className = "", size = 18, ...rest }) {
  return (
    <button type="button" className={`icon-btn ${className}`} aria-label={label} title={label} {...rest}>
      <Icon name={icon} size={size} />
    </button>
  );
}

/* ---------------------------------- Card ---------------------------------- */

export function Card({ children, className = "", title, subtitle, action, bodyClass = "" }) {
  return (
    <section className={`card ${className}`}>
      {(title || action) && (
        <header className="card-head">
          <div>
            {title && <h2 className="card-title">{title}</h2>}
            {subtitle && <p className="card-subtitle">{subtitle}</p>}
          </div>
          {action && <div className="card-action">{action}</div>}
        </header>
      )}
      <div className={`card-body ${bodyClass}`}>{children}</div>
    </section>
  );
}

export function PageHeader({ eyebrow, title, description, children }) {
  return (
    <div className="page-head">
      <div className="page-head-copy">
        {eyebrow && <p className="eyebrow">{eyebrow}</p>}
        <h1 className="page-title">{title}</h1>
        {description && <p className="page-desc">{description}</p>}
      </div>
      {children && <div className="page-head-actions">{children}</div>}
    </div>
  );
}

/* --------------------------------- Badges --------------------------------- */

const badgeTones = {
  Paid: "green",
  Success: "green",
  Active: "green",
  Matched: "green",
  Pending: "amber",
  Unmatched: "amber",
  Overdue: "red",
  Inactive: "gray",
  Owner: "blue",
  Tenant: "violet",
  All: "gray",
};

export function Badge({ children, tone, dot = false }) {
  const resolved = tone || badgeTones[children] || "gray";
  return (
    <span className={`badge badge-${resolved}`}>
      {dot && <i className="badge-dot" />}
      {children}
    </span>
  );
}

export function Avatar({ name, size = 36, src }) {
  if (src) {
    return (
      <img
        className="avatar avatar-img"
        src={src}
        alt={name || ""}
        style={{ width: size, height: size }}
      />
    );
  }
  return (
    <span className="avatar" style={{ ...avatarColor(name), width: size, height: size, fontSize: size * 0.34 }}>
      {initials(name)}
    </span>
  );
}

/* --------------------------------- Modal ---------------------------------- */

export function Modal({ open, onClose, title, subtitle, children, footer, size = "md" }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="overlay" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`modal modal-${size}`} role="dialog" aria-modal="true">
        <div className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <IconButton icon="close" label="Close" onClick={onClose} size={19} />
        </div>
        <div className="modal-body">{children}</div>
        {footer && <div className="modal-foot">{footer}</div>}
      </div>
    </div>,
    document.body
  );
}

export function Drawer({ open, onClose, title, subtitle, children }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => e.key === "Escape" && onClose();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="overlay overlay-right" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <aside className="drawer">
        <div className="modal-head">
          <div>
            <h2>{title}</h2>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <IconButton icon="close" label="Close" onClick={onClose} size={19} />
        </div>
        <div className="drawer-body">{children}</div>
      </aside>
    </div>,
    document.body
  );
}

/* --------------------------------- Fields --------------------------------- */

export function Field({ label, hint, children, className = "" }) {
  return (
    <label className={`field ${className}`}>
      {label && <span className="field-label">{label}</span>}
      {children}
      {hint && <span className="field-hint">{hint}</span>}
    </label>
  );
}

export function Input({ className = "", ...rest }) {
  return <input className={`input ${className}`} {...rest} />;
}

export function Select({ children, className = "", ...rest }) {
  return (
    <div className={`select-wrap ${className}`}>
      <select className="input select" {...rest}>
        {children}
      </select>
      <Icon name="chevronDown" size={15} />
    </div>
  );
}

/* ---------------------------------- Misc ---------------------------------- */

export function Tabs({ items, value, onChange }) {
  return (
    <div className="tabs">
      {items.map((item) => {
        const key = typeof item === "string" ? item : item.key;
        const label = typeof item === "string" ? item : item.label;
        const count = typeof item === "string" ? null : item.count;
        return (
          <button
            key={key}
            type="button"
            className={`tab ${value === key ? "active" : ""}`}
            onClick={() => onChange(key)}
          >
            {label}
            {count != null && <span className="tab-count">{count}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function ProgressBar({ value, tone = "green" }) {
  return (
    <div className="progress">
      <span className={`progress-fill progress-${tone}`} style={{ width: `${Math.min(100, value)}%` }} />
    </div>
  );
}

export function EmptyState({ icon = "search", title, description }) {
  return (
    <div className="empty">
      <span className="empty-icon">
        <Icon name={icon} size={22} />
      </span>
      <p className="empty-title">{title}</p>
      {description && <p className="empty-desc">{description}</p>}
    </div>
  );
}

export function LoadingBlock({ rows = 5 }) {
  return (
    <div className="skeleton-list">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="skeleton-row">
          <span className="skeleton skeleton-sm" />
          <span className="skeleton" />
          <span className="skeleton skeleton-md" />
        </div>
      ))}
    </div>
  );
}

export function TableWrap({ children }) {
  return <div className="table-wrap">{children}</div>;
}

export function StatCard({ label, value, sub, icon, tone = "green", spark, children }) {
  return (
    <div className={`stat-card stat-${tone}`}>
      <div className="stat-top">
        <span className="stat-icon">
          <Icon name={icon} size={17} />
        </span>
        <span className="stat-label">{label}</span>
        {children}
      </div>
      <div className="stat-value">{value}</div>
      <div className="stat-bottom">
        {sub && <div className="stat-sub">{sub}</div>}
        {spark && <div className="stat-spark">{spark}</div>}
      </div>
    </div>
  );
}

export function DateRangeModal({
  open = true,
  onClose,
  onExport,
  dates = [],
  title = "Export",
  subtitle = "Choose a date range. Dates show as DD-MM-YYYY on the downloaded file.",
  copy = "Records from {from} to {to} will be exported.",
}) {
  const sorted = dates.map((d) => String(d || "").slice(0, 10)).filter(Boolean).sort();
  const [from, setFrom] = useState(sorted[0] || "2025-05-01");
  const [to, setTo] = useState(sorted[sorted.length - 1] || "2025-06-01");
  const invalid = from && to && from > to;

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={title}
      subtitle={subtitle}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon="download" onClick={() => onExport(from, to)} disabled={!from || !to || invalid}>
            Export
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="From date" hint={fmtDateDMY(from) || "01-05-2025"}>
          <Input type="date" value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="To date" hint={fmtDateDMY(to) || "01-06-2025"}>
          <Input type="date" value={to} onChange={(e) => setTo(e.target.value)} min={from} />
        </Field>
      </div>
      {invalid ? (
        <p className="warning-text">From date must be on or before To date.</p>
      ) : (
        <p className="muted">{copy.replace("{from}", fmtDateDMY(from)).replace("{to}", fmtDateDMY(to))}</p>
      )}
    </Modal>
  );
}
