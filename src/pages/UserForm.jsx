import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiGet, apiSend } from "../api";
import { useFetch } from "../utils";
import Icon from "../components/Icons";
import { Button, Field, Input, LoadingBlock, PageHeader, Select, useToast } from "../components/UI";

const splitPhone = (value = "") => {
  const raw = String(value).replace(/\s/g, "");
  if (raw.startsWith("+91")) return raw.slice(3);
  if (raw.startsWith("91") && raw.length > 10) return raw.slice(2);
  return raw.replace(/^\+/, "");
};

const emptyForm = {
  name: "",
  email: "",
  phone: "",
  roleKey: "",
  societyId: "",
  status: "Active",
  directoryVisible: true,
  password: "",
  confirmPassword: "",
};

export default function UserForm() {
  const toast = useToast();
  const navigate = useNavigate();
  const { id } = useParams();
  const editing = Boolean(id);
  const { data } = useFetch("/api/platform-users");
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  useEffect(() => {
    if (!editing) return;
    let active = true;
    apiGet(`/api/platform-users/${id}`)
      .then((user) => {
        if (!active) return;
        setForm({
          name: user.name || "",
          email: user.email || "",
          phone: splitPhone(user.phone),
          roleKey: user.roleKey || "",
          societyId: user.societyId || "",
          status: user.status || "Active",
          directoryVisible: user.directoryVisible !== false,
          password: "",
          confirmPassword: "",
        });
      })
      .catch((err) => {
        toast(err.message, "error");
        navigate("/users");
      })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [editing, id, navigate, toast]);

  const societies = data?.societies || [];
  const roles = data?.roles || [];
  const valid = form.name.trim() && form.phone.trim() && form.roleKey && (editing || (form.password.length >= 8 && form.password === form.confirmPassword));

  const submit = async () => {
    if (!form.name.trim()) return toast("Full name is required", "error");
    if (!form.phone.trim()) return toast("Phone number is required", "error");
    if (!form.roleKey) return toast("Role is required", "error");
    if (!editing || form.password || form.confirmPassword) {
      if (form.password.length < 8) return toast("Password must be at least 8 characters", "error");
      if (form.password !== form.confirmPassword) return toast("Passwords do not match", "error");
    }
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: `+91 ${form.phone.trim()}`,
        roleKey: form.roleKey,
        societyId: form.societyId,
        status: form.status,
        directoryVisible: form.directoryVisible,
        password: form.password || undefined,
        confirmPassword: form.confirmPassword || undefined,
      };
      if (editing) await apiSend(`/api/platform-users/${id}`, payload, "PATCH");
      else await apiSend("/api/platform-users", payload);
      toast(editing ? "User updated" : "User created");
      navigate("/users");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page">
        <PageHeader title={editing ? "Edit User" : "Create User"} description="Add a new user to the system and assign roles." />
        <LoadingBlock rows={6} />
      </div>
    );
  }

  return (
    <div className="page user-form-page">
      <PageHeader
        title={editing ? "Edit User" : "Create User"}
        description="Add a new user to the system and assign roles."
      >
        <Button variant="outline" icon="arrowLeft" onClick={() => navigate("/users")}>Back to Users</Button>
      </PageHeader>

      <div className="user-form-layout">
        <div className="user-form-main">
          <section className="user-form-card">
            <header>
              <span className="profile-card-icon is-green"><Icon name="user" size={16} /></span>
              <h2>User Information</h2>
            </header>
            <Field label="Full Name *">
              <div className="input-icon">
                <Icon name="user" size={15} />
                <Input placeholder="Enter full name" value={form.name} onChange={set("name")} />
              </div>
            </Field>
            <div className="society-grid-2 user-form-grid">
              <Field label="Email Address">
                <div className="input-icon">
                  <Icon name="mail" size={15} />
                  <Input type="email" placeholder="Enter email address" value={form.email} onChange={set("email")} />
                </div>
              </Field>
              <Field label="Phone Number *">
                <div className="phone-field">
                  <span className="phone-code">+91</span>
                  <div className="input-icon">
                    <Icon name="phone" size={15} />
                    <Input placeholder="Enter phone number" value={form.phone} onChange={set("phone")} />
                  </div>
                </div>
              </Field>
              <Field label="Role *">
                <Select value={form.roleKey} onChange={set("roleKey")}>
                  <option value="">Select Role</option>
                  {roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
                </Select>
              </Field>
              <Field label="Society" hint="Optional: Select only if user belongs to a specific society.">
                <Select value={form.societyId} onChange={set("societyId")}>
                  <option value="">Select Society (Optional)</option>
                  {societies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                </Select>
              </Field>
            </div>
          </section>

          <section className="user-form-card">
            <header>
              <span className="profile-card-icon is-green"><Icon name="lock" size={16} /></span>
              <h2>Security</h2>
            </header>
            <div className="society-grid-2 user-form-grid">
              <Field label={editing ? "New Password" : "Password *"}>
                <div className="input-icon">
                  <Icon name="lock" size={15} />
                  <Input
                    type="password"
                    placeholder={editing ? "Leave blank to keep current" : "Enter password"}
                    value={form.password}
                    onChange={set("password")}
                    autoComplete="new-password"
                  />
                </div>
              </Field>
              <Field label={editing ? "Confirm New Password" : "Confirm Password *"}>
                <div className="input-icon">
                  <Icon name="lock" size={15} />
                  <Input
                    type="password"
                    placeholder="Confirm password"
                    value={form.confirmPassword}
                    onChange={set("confirmPassword")}
                    autoComplete="new-password"
                  />
                </div>
              </Field>
            </div>
          </section>
        </div>

        <aside className="user-form-side">
          <section className="user-form-card">
            <header>
              <span className="profile-card-icon is-violet"><Icon name="shield" size={16} /></span>
              <h2>Account Settings</h2>
            </header>
            <Field label="Account Status">
              <div className="status-select">
                <Icon name="check" size={14} />
                <Select value={form.status} onChange={set("status")}>
                  {["Active", "Inactive", "Suspended"].map((s) => <option key={s}>{s}</option>)}
                </Select>
              </div>
            </Field>
            <label className={`directory-toggle ${form.directoryVisible ? "on" : ""}`}>
              <div>
                <strong>Directory Visibility</strong>
                <span>Show in public directory</span>
              </div>
              <input
                type="checkbox"
                checked={form.directoryVisible}
                onChange={(e) => setForm((f) => ({ ...f, directoryVisible: e.target.checked }))}
              />
            </label>
            <Button className="user-create-btn" icon="save" onClick={submit} disabled={saving || !valid}>
              {saving ? (editing ? "Saving…" : "Creating…") : (editing ? "Save User" : "Create User")}
            </Button>
          </section>

          <section className="role-permissions">
            <header>
              <span className="profile-card-icon is-green"><Icon name="shield" size={16} /></span>
              <h2>Role Permissions</h2>
            </header>
            <p>The selected role determines access levels. Admin roles have full access to society features, while guard roles are limited to visitor management.</p>
          </section>
        </aside>
      </div>
    </div>
  );
}
