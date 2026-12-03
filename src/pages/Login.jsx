import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiGet, apiSend } from "../api";
import { useRole } from "../RoleContext";
import { useTheme } from "../ThemeContext";
import Icon from "../components/Icons";

const FEATURES = [
  { icon: "users", title: "Multi-Society", copy: "Manage multiple communities" },
  { icon: "shield", title: "Secure & Safe", copy: "Enterprise-grade security" },
  { icon: "bell", title: "Smart Alerts", copy: "Real-time notifications" },
  { icon: "chart", title: "Analytics", copy: "Comprehensive reports" },
];

const FALLBACK_DEMOS = [
  { key: "admin", label: "Admin", email: "admin@deepkiran.in", password: "Admin@123" },
  { key: "chairman", label: "Chairman", email: "chairman@deepkiran.in", password: "Chair@123" },
  { key: "accountant", label: "Accounts", email: "accounts@deepkiran.in", password: "Books@123" },
  { key: "resident", label: "Resident", email: "resident@deepkiran.in", password: "Home@123" },
  { key: "tenant", label: "Tenant", email: "tenant@deepkiran.in", password: "Stay@123" },
  { key: "security", label: "Security", email: "security@deepkiran.in", password: "Gate@123" },
  { key: "maintenance", label: "Maintenance", email: "maintenance@deepkiran.in", password: "Work@123" },
  { key: "super_admin", label: "Super Admin", email: "ops@societify.app", password: "Platform@123" },
];

function LogoMark({ src, name }) {
  if (src) return <img className="login-logo-img" src={src} alt={name} />;
  return (
    <svg className="login-logo-svg" viewBox="0 0 64 64" aria-hidden="true">
      <defs>
        <linearGradient id="dkSun" x1="12" y1="4" x2="52" y2="28">
          <stop offset="0%" stopColor="#f59e0b" />
          <stop offset="100%" stopColor="#fb7185" />
        </linearGradient>
      </defs>
      <path d="M18 40c0-10 6.5-18 14-18s14 8 14 18" fill="none" stroke="#1a8a9c" strokeWidth="5" strokeLinecap="round" />
      <path d="M14 44c2-9 8-16 18-16 10 0 16 7 18 16" fill="none" stroke="#22a0b3" strokeWidth="5" strokeLinecap="round" />
      <circle cx="32" cy="18" r="8" fill="url(#dkSun)" />
      <path d="M32 6v3M44 18h3M20 18h-3M41 9l2-2M23 9l-2-2" stroke="#f59e0b" strokeWidth="2.4" strokeLinecap="round" />
    </svg>
  );
}

export default function Login() {
  const navigate = useNavigate();
  const { authed, login } = useRole();
  const { preference, mode, setPreference } = useTheme();
  const [brand, setBrand] = useState({ name: "Deep-Kiran Society", logo: "" });
  const [demos, setDemos] = useState(FALLBACK_DEMOS);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPass, setShowPass] = useState(false);
  const [remember, setRemember] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [picked, setPicked] = useState("");

  useEffect(() => {
    if (authed) navigate("/", { replace: true });
  }, [authed, navigate]);

  useEffect(() => {
    apiGet("/api/auth/branding").then(setBrand).catch(() => {});
    apiGet("/api/auth/demo").then((data) => setDemos(data.users?.length ? data.users : FALLBACK_DEMOS)).catch(() => {});
  }, []);

  const fillDemo = (user) => {
    setPicked(user.key);
    setEmail(user.email);
    setPassword(user.password);
    setError("");
  };

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const result = await apiSend("/api/auth/login", { email, password });
      login(result.roleKey, { remember });
      navigate(result.home || "/", { replace: true });
    } catch (err) {
      setError(err.message || "Invalid email or password");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className={`login-page ${mode === "dark" ? "is-dark" : ""}`}>
      <div className="login-top">
        <div className="login-tools">
          <button type="button" className="login-chip"><Icon name="globe" size={14} /> English</button>
          <div className="login-theme">
            <button type="button" className={preference === "light" ? "on" : ""} onClick={() => setPreference("light")}>
              <Icon name="sun" size={13} /> Light
            </button>
            <button type="button" className={preference === "dark" ? "on" : ""} onClick={() => setPreference("dark")}>
              <Icon name="moon" size={13} /> Dark
            </button>
            <button type="button" className={preference === "auto" ? "on" : ""} onClick={() => setPreference("auto")}>
              <Icon name="settings" size={13} /> Auto
            </button>
          </div>
        </div>
      </div>

      <div className="login-grid">
        <section className="login-hero">
          <div className="login-brand">
            <LogoMark src={brand.logo} name={brand.name} />
            <div>
              <strong>{brand.name || "Deep-Kiran Society"}</strong>
            </div>
          </div>

          <h1>
            Transform Your<br />
            <em>Community Living</em>
          </h1>
          <p>
            Experience seamless society management with our all-in-one platform. Manage bills, visitors, maintenance, and community engagement effortlessly.
          </p>

          <div className="login-features">
            {FEATURES.map((item) => (
              <article key={item.title}>
                <span><Icon name={item.icon} size={18} /></span>
                <div>
                  <strong>{item.title}</strong>
                  <em>{item.copy}</em>
                </div>
              </article>
            ))}
          </div>
        </section>

        <section className="login-card">
          <h2>Welcome back</h2>
          <p>Sign in to access your society dashboard</p>

          <div className="login-demo">
            <span><Icon name="sparkles" size={13} /> Demo accounts — tap to sign in as</span>
            <div>
              {demos.map((user) => (
                <button
                  key={user.key}
                  type="button"
                  className={picked === user.key ? "on" : ""}
                  onClick={() => fillDemo(user)}
                >
                  {user.label}
                </button>
              ))}
            </div>
            <ul>
              {demos.map((user) => (
                <li key={`cred-${user.key}`}>
                  <strong>{user.label}</strong>
                  <span>{user.email}</span>
                  <code>{user.password}</code>
                </li>
              ))}
            </ul>
          </div>

          <form onSubmit={submit}>
            <label>
              Email address
              <span className="login-field">
                <Icon name="mail" size={16} />
                <input
                  type="email"
                  autoComplete="username"
                  placeholder="name@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </span>
            </label>

            <label>
              <span className="login-pass-label">
                Password
                <button type="button" className="login-link" onClick={() => setError("Use a demo account password shown above.")}>Forgot password?</button>
              </span>
              <span className="login-field">
                <Icon name="lock" size={16} />
                <input
                  type={showPass ? "text" : "password"}
                  autoComplete="current-password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                />
                <button type="button" className="login-eye" onClick={() => setShowPass((v) => !v)} aria-label="Toggle password">
                  <Icon name={showPass ? "eyeOff" : "eye"} size={16} />
                </button>
              </span>
            </label>

            <label className="login-remember">
              <input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} />
              Remember me for 30 days
            </label>

            {error && <p className="login-error">{error}</p>}

            <button type="submit" className="login-submit" disabled={busy}>
              {busy ? "Signing in…" : "Sign in"}
            </button>
          </form>

          <p className="login-secure"><Icon name="lock" size={12} /> Protected by enterprise-grade security</p>
          <p className="login-foot">
            Don't have an account? <button type="button" className="login-link" onClick={() => setError("Ask your society administrator to create an account.")}>Create one</button>
          </p>
          <p className="login-help">Need help? Contact your society administrator</p>
        </section>
      </div>
    </div>
  );
}
