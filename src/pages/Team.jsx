import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Avatar, Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, ProgressBar, Select, useToast,
} from "../components/UI";

const STATUS_TONE = { Active: "green", Invited: "amber", Suspended: "red" };
const ROLE_TONE = {
  admin: "violet",
  chairman: "violet",
  accountant: "blue",
  manager: "blue",
  security: "amber",
  maintenance: "gray",
};

const emptyForm = {
  name: "",
  roleKey: "maintenance",
  email: "",
  phone: "",
  station: "Society-wide access",
  username: "",
  password: "",
  confirmPassword: "",
  sendInvite: true,
};

const slugUsername = (name = "") =>
  name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9.\-_\s]/g, "")
    .replace(/\s+/g, ".")
    .replace(/\.{2,}/g, ".")
    .replace(/^\.|\.$/g, "")
    .slice(0, 32);

const passwordChecks = (password) => ({
  length: password.length >= 8,
  letter: /[A-Za-z]/.test(password),
  number: /[0-9]/.test(password),
});

const randomPassword = () => {
  const letters = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";
  const digits = "23456789";
  const all = letters + digits + "!@#$%&*";
  const pick = (set) => set[Math.floor(Math.random() * set.length)];
  let value = `${pick(letters)}${pick(letters)}${pick(digits)}${pick(digits)}`;
  for (let i = 0; i < 6; i += 1) value += pick(all);
  return value.split("").sort(() => Math.random() - 0.5).join("");
};

const joinedLabel = (value) => {
  if (!value) return "Not yet joined";
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return `Joined ${date.toLocaleDateString("en-IN", { month: "short", year: "numeric" })}`;
};

export default function Team() {
  const { role } = useRole();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [status, setStatus] = useState("All");
  const [tab, setTab] = useState("all");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const { data, loading, reload } = useFetch("/api/team");

  const team = data?.team || [];
  const summary = data?.summary || { total: 0, active: 0, activePct: 0, admins: 0, accounts: 0, privileged: 0, privilegedPct: 0, guards: 0, staff: 0 };
  const roles = data?.roles || [];
  const stations = data?.stations || [];
  const canManage = ["admin", "chairman"].includes(role.key);

  const tabs = [
    { key: "all", label: "All members", count: summary.total, icon: "users" },
    { key: "active", label: "Active", count: summary.active, icon: "check" },
    { key: "admin", label: "Admins & accounts", count: summary.privileged, icon: "shield" },
    { key: "security", label: "Security guards", count: summary.guards, icon: "eye" },
    { key: "operations", label: "Operations / staff", count: summary.staff, icon: "tool" },
  ];

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    const groups = Object.fromEntries(roles.map((r) => [r.key, r.group]));
    return team.filter((member) => {
      const matchSearch =
        !search ||
        `${member.name} ${member.email} ${member.phone} ${member.roleLabel} ${member.station}`.toLowerCase().includes(search);
      const matchRole = roleFilter === "All" || member.roleKey === roleFilter;
      const matchStatus = status === "All" || member.status === status;
      let matchTab = true;
      if (tab === "active") matchTab = member.status === "Active";
      else if (tab === "admin") matchTab = groups[member.roleKey] === "admin";
      else if (tab === "security") matchTab = member.roleKey === "security";
      else if (tab === "operations") matchTab = groups[member.roleKey] === "operations";
      return matchSearch && matchRole && matchStatus && matchTab;
    });
  }, [team, query, roleFilter, status, tab, roles]);

  const update = async (member, patch, message) => {
    try {
      await apiSend(`/api/team/${member.id}`, patch, "PATCH");
      toast(message);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const remove = async (member) => {
    try {
      await apiSend(`/api/team/${member.id}`, null, "DELETE");
      toast(`${member.name} removed from the team`);
      setConfirming(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const copy = async (value, label) => {
    try {
      await navigator.clipboard.writeText(value);
      toast(`${label} copied`);
    } catch {
      toast("Copy not available in this browser", "error");
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="People & permissions"
        title="Team management"
        description="Manage administrative personnel, accountants, facility staff, and gate security guards for your society."
      >
        {canManage && (
          <Button icon="plus" onClick={() => setCreating(true)}>Add team member</Button>
        )}
      </PageHeader>

      <div className="stat-grid team-summary">
        <div className="stat-card stat-blue team-stat">
          <div className="stat-top">
            <span className="stat-icon"><Icon name="users" size={17} /></span>
            <span className="stat-label">Total members</span>
            <span className="team-tag tag-blue">{summary.total} staff</span>
          </div>
          <div className="stat-value">{summary.total}</div>
          <div className="stat-sub">Onboarded personnel</div>
          <ProgressBar value={100} tone="blue" />
        </div>
        <div className="stat-card stat-green team-stat">
          <div className="stat-top">
            <span className="stat-icon"><Icon name="check" size={17} /></span>
            <span className="stat-label">Active access</span>
            <span className="team-tag tag-green">{summary.activePct}% active</span>
          </div>
          <div className="stat-value">{summary.active}</div>
          <div className="stat-sub">Authorized &amp; active</div>
          <ProgressBar value={summary.activePct} tone="green" />
        </div>
        <div className="stat-card stat-violet team-stat">
          <div className="stat-top">
            <span className="stat-icon"><Icon name="shield" size={17} /></span>
            <span className="stat-label">Admins &amp; accounts</span>
            <span className="team-tag tag-violet">Privileged</span>
          </div>
          <div className="stat-value">{summary.privileged}</div>
          <div className="stat-sub">{summary.admins} admins · {summary.accounts} accounts</div>
          <ProgressBar value={summary.privilegedPct} tone="violet" />
        </div>
        <div className="stat-card stat-amber team-stat">
          <div className="stat-top">
            <span className="stat-icon"><Icon name="eye" size={17} /></span>
            <span className="stat-label">Security guards</span>
            <span className="team-tag tag-amber">Gate control</span>
          </div>
          <div className="stat-value">{summary.guards}</div>
          <div className="stat-sub">Gate check-in guards</div>
          <ProgressBar value={summary.total ? Math.round((summary.guards / summary.total) * 100) : 0} tone="amber" />
        </div>
      </div>

      <Card bodyClass="flush">
        <div className="team-tabs">
          {tabs.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`team-tab ${tab === item.key ? "active" : ""}`}
              onClick={() => setTab(item.key)}
            >
              <Icon name={item.icon} size={15} />
              {item.label}
              <span className="team-tab-count">{item.count}</span>
            </button>
          ))}
          <span className="team-showing">Showing {visible.length} of {summary.total}</span>
        </div>

        <div className="toolbar team-toolbar">
          <div className="input-icon team-search">
            <Icon name="search" size={16} />
            <Input
              placeholder="Search staff by name, phone, email…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="toolbar-right">
            <div className="team-filter">
              <Icon name="filter" size={15} />
              <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
                <option value="All">All assigned roles</option>
                {roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </Select>
            </div>
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              {["All", "Active", "Invited", "Suspended"].map((s) => (
                <option key={s} value={s}>{s === "All" ? "All statuses" : s}</option>
              ))}
            </Select>
          </div>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={7} /></div>
        ) : !visible.length ? (
          <EmptyState icon="users" title="No team members match" description="Try a different tab, role or search term." />
        ) : (
          <div className="table-wrap">
            <table className="table team-table">
              <thead>
                <tr>
                  <th>Team member</th>
                  <th>Role &amp; access</th>
                  <th>Contact details</th>
                  <th>Gate / station</th>
                  <th>Status</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((member) => (
                  <tr key={member.id}>
                    <td>
                      <div className="cell-person">
                        <span className="team-avatar">
                          <Avatar name={member.name} size={34} />
                          <i className={`team-dot dot-${member.status.toLowerCase()}`} />
                        </span>
                        <div>
                          <strong>{member.name}</strong>
                          <span className="mono cell-sub">{member.id} · {joinedLabel(member.joined)}</span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <Badge tone={ROLE_TONE[member.roleKey] || "gray"}>
                        <Icon name={member.roleKey === "security" ? "eye" : member.roleKey === "maintenance" ? "tool" : "shield"} size={12} />
                        {member.roleLabel}
                      </Badge>
                      <div className="cell-sub">{member.access}</div>
                    </td>
                    <td>
                      <div className="team-contact">
                        <span className="mono"><Icon name="phone" size={12} />{member.phone || "No phone"}</span>
                        <button type="button" className="icon-btn tiny" onClick={() => copy(member.phone, "Phone number")} aria-label="Copy phone" title="Copy phone">
                          <Icon name="link" size={13} />
                        </button>
                        <button type="button" className="icon-btn tiny" onClick={() => copy(member.email || member.name, "Contact")} aria-label="Copy email" title="Copy email">
                          <Icon name="mail" size={13} />
                        </button>
                      </div>
                      <div className="cell-sub">{member.email || "No email provided"}</div>
                      <div className="cell-sub team-login">
                        <Icon name="shield" size={11} />
                        {member.username ? `@${member.username}` : "No login created"}
                      </div>
                    </td>
                    <td className="muted">{member.station}</td>
                    <td>
                      <Badge tone={STATUS_TONE[member.status] || "gray"} dot>{member.status}</Badge>
                    </td>
                    <td className="right">
                      {canManage ? (
                        <div className="row-actions">
                          {member.status !== "Active" && (
                            <Button size="sm" variant="ghost" onClick={() => update(member, { status: "Active" }, `${member.name} activated`)}>
                              Activate
                            </Button>
                          )}
                          {member.status === "Active" && (
                            <Button size="sm" variant="ghost" onClick={() => update(member, { status: "Suspended" }, `${member.name} suspended`)}>
                              Suspend
                            </Button>
                          )}
                          <Button size="sm" variant="subtle" icon="settings" onClick={() => setEditing(member)}>
                            Edit
                          </Button>
                          <button className="icon-btn" onClick={() => setConfirming(member)} aria-label={`Remove ${member.name}`} title="Remove">
                            <Icon name="close" size={16} />
                          </button>
                        </div>
                      ) : (
                        <span className="muted small">—</span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {creating && (
        <TeamFormModal
          roles={roles}
          stations={stations}
          onClose={() => setCreating(false)}
          onDone={(message) => {
            toast(message);
            setCreating(false);
            reload(true);
          }}
        />
      )}

      {editing && (
        <TeamFormModal
          member={editing}
          roles={roles}
          stations={stations}
          onClose={() => setEditing(null)}
          onDone={(message) => {
            toast(message);
            setEditing(null);
            reload(true);
          }}
        />
      )}

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Remove team member"
        subtitle="They immediately lose console access."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="danger" icon="close" onClick={() => remove(confirming)}>Remove member</Button>
          </>
        }
      >
        <p className="confirm-copy">
          Remove <strong>{confirming?.name}</strong> from the society team? Their audit history is retained.
        </p>
      </Modal>
    </div>
  );
}

function TeamFormModal({ member, roles, stations, onClose, onDone }) {
  const toast = useToast();
  const editing = Boolean(member);
  const [form, setForm] = useState(() =>
    member
      ? {
          name: member.name,
          roleKey: member.roleKey,
          email: member.email || "",
          phone: member.phone || "",
          station: member.station || "Society-wide access",
          username: member.username || "",
          password: "",
          confirmPassword: "",
          sendInvite: false,
        }
      : emptyForm
  );
  const [saving, setSaving] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [usernameTouched, setUsernameTouched] = useState(editing);

  const checks = passwordChecks(form.password);
  const passwordValid = checks.length && checks.letter && checks.number;
  const passwordMatch = form.password === form.confirmPassword;
  const usernameValid = /^[a-z0-9._-]{4,32}$/.test(form.username.trim());
  const credentialsValid = editing
    ? usernameValid && (!form.password || (passwordValid && passwordMatch))
    : usernameValid && passwordValid && passwordMatch;
  const canSubmit = form.name.trim().length >= 2 && credentialsValid;

  const set = (key) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => {
      const next = { ...f, [key]: value };
      if (key === "name" && !editing && !usernameTouched) next.username = slugUsername(value);
      return next;
    });
  };

  const setUsername = (e) => {
    setUsernameTouched(true);
    setForm((f) => ({ ...f, username: e.target.value.toLowerCase().replace(/\s+/g, ".") }));
  };

  const generatePassword = () => {
    const password = randomPassword();
    setForm((f) => ({ ...f, password, confirmPassword: password }));
    setShowPassword(true);
    toast("Strong password generated — copy it before saving");
  };

  const copyCredentials = async () => {
    const lines = [
      `Society console login`,
      `Name: ${form.name || "—"}`,
      `Username: ${form.username || "—"}`,
      form.password ? `Temporary password: ${form.password}` : null,
      form.sendInvite ? "An invitation will be emailed to the member." : null,
    ].filter(Boolean);
    try {
      await navigator.clipboard.writeText(lines.join("\n"));
      toast("Login credentials copied");
    } catch {
      toast("Copy not available in this browser", "error");
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      if (editing) {
        const patch = {
          name: form.name,
          roleKey: form.roleKey,
          email: form.email,
          phone: form.phone,
          station: form.station,
        };
        await apiSend(`/api/team/${member.id}`, patch, "PATCH");
        if (form.username !== member.username || form.password) {
          await apiSend(
            `/api/team/${member.id}/credentials`,
            { username: form.username, password: form.password || undefined },
            "PATCH"
          );
        }
        onDone(`${form.name} updated`);
      } else {
        await apiSend("/api/team", {
          name: form.name,
          roleKey: form.roleKey,
          email: form.email,
          phone: form.phone,
          station: form.station,
          username: form.username,
          password: form.password,
          sendInvite: form.sendInvite,
        });
        onDone(`${form.name} added — login credentials created`);
      }
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const stationOptions = [...new Set([...stations, "Society-wide access", "Main gate", "Night gate", "Society office"])];

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={editing ? "Edit team member" : "Add team member"}
      subtitle={editing ? "Update role, station, contact details or login credentials." : "Create the console login and personal details for a new team member."}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="team-member-form" icon="check" disabled={saving || !canSubmit}>
            {saving ? "Saving…" : editing ? "Save changes" : "Add member"}
          </Button>
        </>
      }
    >
      <form id="team-member-form" className="team-form" onSubmit={submit}>
        <section className="team-form-section">
          <header>
            <h3>Member details</h3>
            <p>Identity, role and where they are posted.</p>
          </header>
          <div className="form-grid">
            <Field label="Full name" className="span-2">
              <Input value={form.name} onChange={set("name")} placeholder="e.g. Neha Kulkarni" required />
            </Field>
            <Field label="Role" hint="Controls what they can access">
              <Select value={form.roleKey} onChange={set("roleKey")}>
                {roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
              </Select>
            </Field>
            <Field label="Gate / station">
              <Select value={form.station} onChange={set("station")}>
                {stationOptions.map((s) => <option key={s}>{s}</option>)}
              </Select>
            </Field>
            <Field label="Email address" hint="Invoices and notices are sent here">
              <Input type="email" value={form.email} onChange={set("email")} placeholder="name@deepkiran.in" />
            </Field>
            <Field label="Phone">
              <Input value={form.phone} onChange={set("phone")} placeholder="+91" />
            </Field>
          </div>
        </section>

        <section className="team-form-section credentials">
          <header className="credentials-head">
            <div>
              <h3><Icon name="shield" size={15} />Login credentials</h3>
              <p>They use these to sign in to the society console.</p>
            </div>
            {!editing && (
              <Button size="sm" variant="outline" type="button" icon="sparkles" onClick={generatePassword}>
                Generate password
              </Button>
            )}
          </header>
          <div className="form-grid">
            <Field label="Username" hint="4–32 characters: letters, numbers, dot, dash or underscore" className="span-2">
              <div className="credential-input">
                <Icon name="users" size={15} />
                <input
                  className="input"
                  value={form.username}
                  onChange={setUsername}
                  placeholder="e.g. neha.kulkarni"
                  autoComplete="off"
                  spellCheck="false"
                  required
                />
                <span className={`credential-status ${usernameValid ? "ok" : ""}`}>
                  {usernameValid ? "Available format" : "Min 4 chars"}
                </span>
              </div>
            </Field>
            <Field label={editing ? "New password" : "Password"} hint={editing ? "Leave blank to keep the current password" : "At least 8 characters with a letter and a number"}>
              <div className="credential-input">
                <Icon name="link" size={15} />
                <input
                  className="input"
                  type={showPassword ? "text" : "password"}
                  value={form.password}
                  onChange={set("password")}
                  placeholder={editing ? "Unchanged" : "Create a password"}
                  autoComplete="new-password"
                />
                <button
                  type="button"
                  className="icon-btn tiny"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  title={showPassword ? "Hide password" : "Show password"}
                >
                  <Icon name="eye" size={14} />
                </button>
              </div>
            </Field>
            <Field label="Confirm password">
              <div className="credential-input">
                <Icon name="check" size={15} />
                <input
                  className="input"
                  type={showPassword ? "text" : "password"}
                  value={form.confirmPassword}
                  onChange={set("confirmPassword")}
                  placeholder="Re-enter password"
                  autoComplete="new-password"
                />
              </div>
            </Field>
          </div>

          {(form.password || !editing) && (
            <ul className="password-checks">
              <li className={checks.length ? "ok" : ""}><Icon name={checks.length ? "check" : "close"} size={12} />8+ characters</li>
              <li className={checks.letter ? "ok" : ""}><Icon name={checks.letter ? "check" : "close"} size={12} />One letter</li>
              <li className={checks.number ? "ok" : ""}><Icon name={checks.number ? "check" : "close"} size={12} />One number</li>
              <li className={form.confirmPassword && passwordMatch ? "ok" : ""}>
                <Icon name={form.confirmPassword && passwordMatch ? "check" : "close"} size={12} />Passwords match
              </li>
            </ul>
          )}

          {!editing && (
            <label className="check-row">
              <input type="checkbox" checked={form.sendInvite} onChange={set("sendInvite")} />
              <span>Email the login details and mark the account as invited</span>
            </label>
          )}

          <div className="credentials-hint">
            <Icon name="alert" size={14} />
            <p>
              The member must change this password at first sign-in. Credentials are stored securely and never shown again after saving.
            </p>
          </div>

          {!editing && form.username && form.password && (
            <button type="button" className="credential-copy" onClick={copyCredentials}>
              <Icon name="link" size={14} />
              Copy credentials to share with the member
            </button>
          )}
        </section>
      </form>
    </Modal>
  );
}
