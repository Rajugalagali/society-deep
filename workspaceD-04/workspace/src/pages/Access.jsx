import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { downloadCsv, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Avatar, Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, StatCard, Tabs, useToast,
} from "../components/UI";

const STATUS_TONE = { Active: "green", Suspended: "red", Invited: "amber" };
const ROLE_OPTIONS = [
  ["admin", "Society Admin"],
  ["chairman", "Chairman"],
  ["accountant", "Accountant"],
  ["resident", "Resident / Owner"],
  ["tenant", "Tenant"],
  ["security", "Security Staff"],
  ["maintenance", "Maintenance Staff"],
];

const stamp = (iso) => {
  if (!iso) return "Never";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}, ${date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}`;
};

export default function Access() {
  const { role } = useRole();
  const toast = useToast();
  const [tab, setTab] = useState("Users");
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("All");
  const [result, setResult] = useState("All");
  const [inviting, setInviting] = useState(false);
  const { data, loading, reload } = useFetch("/api/access");

  const users = data?.users || [];
  const history = data?.loginHistory || [];
  const summary = data?.summary || { total: 0, active: 0, suspended: 0, invited: 0, mfa: 0, failedLogins: 0 };

  const visibleUsers = useMemo(() => {
    const search = query.trim().toLowerCase();
    return users.filter((user) => {
      const matchStatus = status === "All" || user.status === status;
      const matchSearch = !search || `${user.name} ${user.email} ${user.phone} ${user.role}`.toLowerCase().includes(search);
      return matchStatus && matchSearch;
    });
  }, [users, query, status]);

  const visibleHistory = useMemo(() => {
    const search = query.trim().toLowerCase();
    return history.filter((entry) => {
      const matchResult = result === "All" || entry.result === result;
      const matchSearch = !search || `${entry.name} ${entry.role} ${entry.ip} ${entry.device} ${entry.location}`.toLowerCase().includes(search);
      return matchResult && matchSearch;
    });
  }, [history, query, result]);

  const act = async (user, action, message) => {
    try {
      await apiSend(`/api/access/${user.id}`, { action }, "PATCH");
      toast(message);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const exportData = () => {
    if (tab === "Users") {
      downloadCsv(
        "deep-kiran-users.csv",
        visibleUsers.map((user) => ({
          Name: user.name,
          Email: user.email,
          Phone: user.phone,
          Role: user.role,
          Status: user.status,
          MFA: user.mfa ? "Enabled" : "Disabled",
          "Last login": user.lastLogin || "Never",
        }))
      );
      toast("User register exported");
    } else {
      downloadCsv(
        "deep-kiran-login-history.csv",
        visibleHistory.map((entry) => ({
          Time: entry.at,
          User: entry.name,
          Role: entry.role,
          Device: entry.device,
          IP: entry.ip,
          Location: entry.location,
          Result: entry.result,
        }))
      );
      toast("Login history exported");
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="People & permissions"
        title="Users & access"
        description="Society accounts, role assignments, multi-factor security and the complete sign-in history."
      >
        <Button variant="outline" icon="download" onClick={exportData}>Export</Button>
        <Button icon="plus" onClick={() => setInviting(true)}>Invite user</Button>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="User accounts" value={summary.total} tone="blue" icon="users" sub={`${summary.invited} invitation pending`} />
        <StatCard label="Active users" value={summary.active} tone="green" icon="check" sub="Can sign in right now" />
        <StatCard label="MFA protected" value={`${summary.mfa}/${summary.total}`} tone="violet" icon="shield" sub="Multi-factor enabled" />
        <StatCard label="Suspended" value={summary.suspended} tone="amber" icon="alert" sub={`${summary.failedLogins} unusual sign-in attempts`} />
      </div>

      <Card bodyClass="flush">
        <div className="toolbar toolbar-wrap">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { key: "Users", label: "User accounts", count: users.length },
              { key: "History", label: "Login history", count: history.length },
            ]}
          />
          <span className="muted small">Sessions expire after 30 minutes of inactivity</span>
        </div>

        <div className="toolbar toolbar-wrap card-toolbar">
          <div className="input-icon">
            <Icon name="search" size={16} />
            <Input
              placeholder={tab === "Users" ? "Search name, email or role" : "Search user, IP or device"}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="toolbar-right">
            {tab === "Users" ? (
              <Select value={status} onChange={(e) => setStatus(e.target.value)}>
                {["All", "Active", "Invited", "Suspended"].map((s) => <option key={s}>{s}</option>)}
              </Select>
            ) : (
              <Select value={result} onChange={(e) => setResult(e.target.value)}>
                {["All", "Success", "Failed", "Blocked"].map((r) => <option key={r}>{r}</option>)}
              </Select>
            )}
          </div>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={7} /></div>
        ) : tab === "Users" ? (
          !visibleUsers.length ? (
            <EmptyState icon="users" title="No users match" description="Try a different status or search term." />
          ) : (
            <div className="table-wrap">
              <table className="table table-hover">
                <thead>
                  <tr>
                    <th>User</th>
                    <th>Role</th>
                    <th>Last sign-in</th>
                    <th>MFA</th>
                    <th>Status</th>
                    <th className="right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleUsers.map((user) => {
                    const isSelf = user.name === role.person;
                    return (
                      <tr key={user.id}>
                        <td>
                          <div className="cell-person">
                            <Avatar name={user.name} size={34} />
                            <div>
                              <strong>{user.name} {isSelf && <span className="you-tag">You</span>}</strong>
                              <span>{user.email}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          {user.role}
                          <div className="cell-sub mono">{user.id}</div>
                        </td>
                        <td>
                          <span className="mono">{stamp(user.lastLogin).split(",")[0]}</span>
                          <div className="cell-sub">{user.lastLogin ? stamp(user.lastLogin).split(", ")[1] : "Invitation pending"}</div>
                        </td>
                        <td>
                          <Badge tone={user.mfa ? "green" : "gray"} dot>{user.mfa ? "Enabled" : "Off"}</Badge>
                        </td>
                        <td><Badge tone={STATUS_TONE[user.status]} dot>{user.status}</Badge></td>
                        <td className="right nowrap">
                          <Button size="sm" variant="ghost" onClick={() => act(user, "reset", `Password reset link sent to ${user.email}`)}>
                            Reset
                          </Button>
                          {!isSelf && user.status !== "Suspended" && (
                            <Button size="sm" variant="ghost" onClick={() => act(user, "suspend", `${user.name} suspended`)}>
                              Suspend
                            </Button>
                          )}
                          {user.status !== "Active" && (
                            <Button size="sm" variant="subtle" onClick={() => act(user, "activate", `${user.name} activated`)}>
                              Activate
                            </Button>
                          )}
                          {isSelf && <span className="muted small">Current session</span>}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        ) : !visibleHistory.length ? (
          <EmptyState icon="shield" title="No sign-in events" description="Adjust the filter or search term." />
        ) : (
          <div className="table-wrap">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>When</th>
                  <th>User</th>
                  <th>Role</th>
                  <th>Device</th>
                  <th>IP & location</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {visibleHistory.map((entry) => (
                  <tr key={entry.id}>
                    <td>
                      <strong className="mono">{stamp(entry.at).split(",")[0]}</strong>
                      <div className="cell-sub">{stamp(entry.at).split(", ")[1]}</div>
                    </td>
                    <td>
                      <div className="cell-person">
                        <Avatar name={entry.name} size={30} />
                        <strong>{entry.name}</strong>
                      </div>
                    </td>
                    <td className="muted">{entry.role}</td>
                    <td>{entry.device}</td>
                    <td>
                      <span className="mono">{entry.ip}</span>
                      <div className="cell-sub">{entry.location}</div>
                    </td>
                    <td>
                      <Badge
                        tone={entry.result === "Success" ? "green" : entry.result === "Blocked" ? "red" : "amber"}
                        dot
                      >
                        {entry.result}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {inviting && (
        <InviteModal
          onClose={() => setInviting(false)}
          onDone={() => {
            toast("Invitation sent — the user can activate their account");
            setInviting(false);
            reload(true);
          }}
        />
      )}
    </div>
  );
}

function InviteModal({ onClose, onDone }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: "", email: "", phone: "", roleKey: "resident" });
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async (event) => {
    event.preventDefault();
    setSaving(true);
    try {
      await apiSend("/api/access/invite", form);
      onDone();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title="Invite a user"
      subtitle="They receive an email invitation and must set a password before signing in."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="invite-user" icon="send" disabled={saving || !form.name || !form.email}>
            {saving ? "Sending…" : "Send invitation"}
          </Button>
        </>
      }
    >
      <form id="invite-user" className="form-grid" onSubmit={submit}>
        <Field label="Full name" className="span-2">
          <Input placeholder="e.g. Neha Kulkarni" value={form.name} onChange={set("name")} required />
        </Field>
        <Field label="Email address">
          <Input type="email" placeholder="name@example.com" value={form.email} onChange={set("email")} required />
        </Field>
        <Field label="Phone">
          <Input placeholder="+91" value={form.phone} onChange={set("phone")} />
        </Field>
        <Field label="Role" className="span-2" hint="Roles control which modules and actions the user can access.">
          <Select value={form.roleKey} onChange={set("roleKey")}>
            {ROLE_OPTIONS.map(([key, label]) => <option key={key} value={key}>{label}</option>)}
          </Select>
        </Field>
        <p className="form-note span-2">For security, new accounts start with MFA disabled. The user is prompted to enable it after first sign-in.</p>
      </form>
    </Modal>
  );
}
