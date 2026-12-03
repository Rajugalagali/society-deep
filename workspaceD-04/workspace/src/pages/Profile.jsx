import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { apiSend } from "../api";
import { useFetch } from "../utils";
import { useRole } from "../RoleContext";
import { useTheme } from "../ThemeContext";
import Icon from "../components/Icons";
import { Avatar, Button, Card, Field, Input, LoadingBlock, PageHeader, useToast } from "../components/UI";

const PHOTO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_PHOTO = 2 * 1024 * 1024;

const splitPhone = (value = "") => {
  const raw = String(value).replace(/\s/g, "");
  if (raw.startsWith("+91")) return { code: "+91", number: raw.slice(3) };
  if (raw.startsWith("91") && raw.length > 10) return { code: "+91", number: raw.slice(2) };
  return { code: "+91", number: raw.replace(/^\+/, "") };
};

const readFile = (file) => new Promise((resolve, reject) => {
  const reader = new FileReader();
  reader.onload = () => resolve(reader.result);
  reader.onerror = () => reject(new Error("Could not read the image"));
  reader.readAsDataURL(file);
});

export default function Profile() {
  const toast = useToast();
  const location = useLocation();
  const { role, updateProfile } = useRole();
  const { preference, setPreference } = useTheme();
  const { data, loading, reload } = useFetch("/api/profile");
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const photoRef = useRef(null);
  const passwordRef = useRef(null);

  useEffect(() => {
    if (!data) return;
    const phone = splitPhone(data.phone);
    setForm({
      name: data.name || role.person || "",
      email: data.email || "",
      phoneCode: phone.code,
      phone: phone.number,
      password: "",
      confirmPassword: "",
      avatar: data.avatar || role.avatar || "",
      photoName: data.avatarName || "",
      photoFile: null,
      removePhoto: false,
    });
    updateProfile({ person: data.name || role.person, avatar: data.avatar || role.avatar || "" });
  }, [data, updateProfile]);

  useEffect(() => {
    if (location.hash === "#password" && passwordRef.current) {
      passwordRef.current.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }, [location.hash, form]);

  if (loading && !form) {
    return (
      <div className="page">
        <PageHeader eyebrow="Account" title="My Profile" description="Update your personal information and security credentials." />
        <Card><LoadingBlock rows={6} /></Card>
      </div>
    );
  }
  if (!form) return null;

  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const pickPhoto = async (file) => {
    if (!file) return;
    if (!PHOTO_TYPES.includes(file.type)) return toast("Use a JPG, PNG, WEBP or GIF image", "error");
    if (file.size > MAX_PHOTO) return toast("Image must be 2 MB or smaller", "error");
    try {
      const dataUrl = await readFile(file);
      setForm((f) => ({
        ...f,
        avatar: dataUrl,
        photoName: file.name,
        photoFile: { name: file.name, type: file.type, size: file.size, dataUrl },
        removePhoto: false,
      }));
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const save = async () => {
    if (form.password || form.confirmPassword) {
      if (form.password !== form.confirmPassword) return toast("Passwords do not match", "error");
      if (form.password.length < 8) return toast("Password must be at least 8 characters", "error");
    }
    setSaving(true);
    try {
      const saved = await apiSend("/api/profile", {
        name: form.name.trim(),
        email: form.email.trim(),
        phone: `${form.phoneCode} ${form.phone}`.replace(/\s+/g, " ").trim(),
        password: form.password || undefined,
        confirmPassword: form.confirmPassword || undefined,
        photo: form.photoFile || undefined,
        removePhoto: form.removePhoto || undefined,
      }, "PATCH");
      updateProfile({ person: saved.name, avatar: saved.avatar || "" });
      setForm((f) => ({
        ...f,
        password: "",
        confirmPassword: "",
        avatar: saved.avatar || "",
        photoName: saved.avatarName || "",
        photoFile: null,
        removePhoto: false,
      }));
      toast("Profile saved");
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Account"
        title="My Profile"
        description="Update your photo, personal information and security credentials."
      >
        <Button icon="save" onClick={save} disabled={saving || !form.name.trim() || !form.email.trim()}>
          {saving ? "Saving…" : "Save Changes"}
        </Button>
      </PageHeader>

      <Card className="profile-card">
        <div className="profile-card-head">
          <span className="profile-card-icon is-green"><Icon name="camera" size={16} /></span>
          <h2>Profile photo</h2>
        </div>
        <div className="profile-photo">
          <Avatar name={form.name} src={form.avatar} size={88} />
          <div className="profile-photo-copy">
            <strong>{form.photoName || (form.avatar ? "Current photo" : "No photo uploaded")}</strong>
            <span>JPG, PNG, WEBP or GIF · max 2 MB. Upload a new file to replace the current image.</span>
            <div className="profile-photo-actions">
              <Button type="button" variant="outline" icon="upload" onClick={() => photoRef.current?.click()}>
                {form.avatar ? "Change photo" : "Upload photo"}
              </Button>
              {form.avatar && (
                <Button
                  type="button"
                  variant="ghost"
                  onClick={() => setForm((f) => ({ ...f, avatar: "", photoName: "", photoFile: null, removePhoto: true }))}
                >
                  Remove
                </Button>
              )}
            </div>
            <input
              ref={photoRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif"
              hidden
              onChange={(e) => {
                pickPhoto(e.target.files[0]);
                e.target.value = "";
              }}
            />
          </div>
        </div>
      </Card>

      <Card className="profile-card">
        <div className="profile-card-head">
          <span className="profile-card-icon is-green"><Icon name="user" size={16} /></span>
          <h2>Basic Information</h2>
        </div>
        <div className="form-grid">
          <Field label="Full Name">
            <div className="input-icon">
              <Icon name="user" size={15} />
              <Input value={form.name} onChange={set("name")} placeholder="Full name" />
            </div>
          </Field>
          <Field label="Email Address">
            <div className="input-icon">
              <Icon name="mail" size={15} />
              <Input type="email" value={form.email} onChange={set("email")} placeholder="name@example.com" />
            </div>
          </Field>
          <Field label="Phone Number">
            <div className="phone-field">
              <span className="phone-code">{form.phoneCode}</span>
              <div className="input-icon">
                <Icon name="phone" size={15} />
                <Input value={form.phone} onChange={set("phone")} placeholder="9876543210" />
              </div>
            </div>
          </Field>
          <div className="access-chip">
            <span className="access-chip-icon"><Icon name="building" size={16} /></span>
            <div>
              <strong>{data.society || "Deep-Kiran Society"}</strong>
              <span>{(data.access || role.label || "Society admin access").toUpperCase()}</span>
            </div>
          </div>
        </div>
      </Card>

      <Card className="profile-card">
        <div className="profile-card-head">
          <span className="profile-card-icon is-green"><Icon name="sun" size={16} /></span>
          <h2>Appearance</h2>
        </div>
        <p className="profile-theme-copy">Choose how Deep-Kiran looks on this device. Auto follows your system setting.</p>
        <div className="theme-choice">
          {[
            { key: "light", icon: "sun", label: "Light", hint: "Bright console" },
            { key: "dark", icon: "moon", label: "Dark", hint: "Low-light console" },
            { key: "auto", icon: "settings", label: "Auto", hint: "Match system" },
          ].map((opt) => (
            <button
              key={opt.key}
              type="button"
              className={`theme-choice-btn ${preference === opt.key ? "on" : ""}`}
              onClick={() => setPreference(opt.key)}
            >
              <Icon name={opt.icon} size={16} />
              <strong>{opt.label}</strong>
              <span>{opt.hint}</span>
            </button>
          ))}
        </div>
      </Card>

      <Card className="profile-card" id="password">
        <div className="profile-card-head" ref={passwordRef}>
          <span className="profile-card-icon is-amber"><Icon name="lock" size={16} /></span>
          <h2>Change Password</h2>
        </div>
        <div className="form-grid">
          <Field label="New Password">
            <div className="input-icon">
              <Icon name="lock" size={15} />
              <Input type="password" value={form.password} onChange={set("password")} placeholder="Leave blank to keep current" autoComplete="new-password" />
            </div>
          </Field>
          <Field label="Confirm Password">
            <div className="input-icon">
              <Icon name="lock" size={15} />
              <Input type="password" value={form.confirmPassword} onChange={set("confirmPassword")} placeholder="Repeat new password" autoComplete="new-password" />
            </div>
          </Field>
        </div>
      </Card>
    </div>
  );
}
