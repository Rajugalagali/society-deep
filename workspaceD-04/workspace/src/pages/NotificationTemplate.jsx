import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiGet, apiSend } from "../api";
import Icon from "../components/Icons";
import { Button, Field, LoadingBlock, PageHeader, useToast } from "../components/UI";

const RECIPIENTS = [
  "Accountant", "Collector", "Guard", "Resident", "Society Admin", "Staff",
  "Sub Admin", "Vendor", "Owner", "Tenant", "Family Member",
];

const CHANNELS = [
  { key: "inapp", label: "In-App Alerts", icon: "bell", tone: "amber" },
  { key: "email", label: "Email Messaging", icon: "mail", tone: "blue" },
  { key: "push", label: "Push (FCM)", icon: "bell", tone: "pink" },
  { key: "sms", label: "SMS Gateway", icon: "message", tone: "green" },
];

const VARIABLES = ["name", "amount", "currency", "bill_no", "transaction_id"];

export default function NotificationTemplate() {
  const toast = useToast();
  const navigate = useNavigate();
  const { id } = useParams();
  const [template, setTemplate] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    recipients: [],
    channels: [],
    subject: "",
    body: "",
  });
  const focusRef = useRef("body");
  const subjectRef = useRef(null);
  const bodyRef = useRef(null);

  useEffect(() => {
    let active = true;
    apiGet(`/api/notification-templates/${id}`)
      .then((item) => {
        if (!active) return;
        setTemplate(item);
        setForm({
          recipients: item.recipients || [],
          channels: item.channels || [],
          subject: item.subject || "",
          body: item.body || "",
        });
      })
      .catch((err) => {
        toast(err.message, "error");
        navigate("/notifications");
      })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [id, navigate, toast]);

  const toggleRecipient = (value) => {
    setForm((f) => ({
      ...f,
      recipients: f.recipients.includes(value) ? f.recipients.filter((r) => r !== value) : [...f.recipients, value],
    }));
  };

  const toggleChannel = (key) => {
    setForm((f) => ({
      ...f,
      channels: f.channels.includes(key) ? f.channels.filter((c) => c !== key) : [...f.channels, key],
    }));
  };

  const insertVariable = (name) => {
    const token = `{${name}}`;
    const field = focusRef.current === "subject" ? "subject" : "body";
    const el = field === "subject" ? subjectRef.current : bodyRef.current;
    setForm((f) => {
      const value = f[field] || "";
      if (!el) return { ...f, [field]: value + token };
      const start = el.selectionStart ?? value.length;
      const end = el.selectionEnd ?? value.length;
      const next = `${value.slice(0, start)}${token}${value.slice(end)}`;
      requestAnimationFrame(() => {
        el.focus();
        const pos = start + token.length;
        el.setSelectionRange(pos, pos);
      });
      return { ...f, [field]: next };
    });
  };

  const submit = async () => {
    setSaving(true);
    try {
      await apiSend(`/api/notification-templates/${id}`, form, "PATCH");
      toast("Configuration updated");
      navigate("/notifications");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page">
        <PageHeader title="Configure Template" description="Customize who receives this notification and through which channels." />
        <LoadingBlock rows={8} />
      </div>
    );
  }

  return (
    <div className="page notify-config-page">
      <PageHeader
        title={`Configure ${template?.name || "Template"}`}
        description="Customize who receives this notification and through which channels."
      >
        <Button variant="outline" icon="arrowLeft" onClick={() => navigate("/notifications")}>Back</Button>
      </PageHeader>

      <section className="notify-config">
        <p className="notify-section-label"><Icon name="users" size={14} /> Recipients</p>
        <div className="notify-recipient-grid">
          {RECIPIENTS.map((item) => {
            const on = form.recipients.includes(item);
            return (
              <label key={item} className={`notify-pick ${on ? "on" : ""}`}>
                <input type="checkbox" checked={on} onChange={() => toggleRecipient(item)} />
                <span>{item}</span>
              </label>
            );
          })}
        </div>

        <p className="notify-section-label"><Icon name="megaphone" size={14} /> Delivery Channels</p>
        <div className="notify-channel-grid">
          {CHANNELS.map((channel) => {
            const on = form.channels.includes(channel.key);
            return (
              <label key={channel.key} className={`notify-channel-card ${on ? "on" : ""}`}>
                <span className={`notify-channel ${channel.tone}`}>
                  <Icon name={channel.icon} size={14} />
                </span>
                <strong>{channel.label}</strong>
                <span className={`live-toggle ${on ? "on" : ""}`}>
                  <input type="checkbox" checked={on} onChange={() => toggleChannel(channel.key)} />
                  <i />
                </span>
              </label>
            );
          })}
        </div>

        <Button className="notify-update" icon="check" onClick={submit} disabled={saving}>
          {saving ? "Updating…" : "Update Configuration"}
        </Button>

        <div className="notify-currency">
          <strong><Icon name="sparkles" size={14} /> Automatic Estate Currency</strong>
          <p>
            The {"{amount}"} placeholder automatically renders with each estate's configured currency symbol (e.g. G 500.00, N 500.00, $ 500.00, ₹ 500.00) based on that estate's country. You do not need to hardcode currency prefixes like "GHS." or "Rs." in the template text. Use {"{currency}"} if you need the ISO code (e.g. GHS).
          </p>
        </div>
      </section>

      <section className="notify-email">
        <p className="notify-section-label"><Icon name="mail" size={14} /> Email Template</p>
        <Field label="Subject line">
          <input
            ref={subjectRef}
            className="input"
            value={form.subject}
            onFocus={() => { focusRef.current = "subject"; }}
            onChange={(e) => setForm((f) => ({ ...f, subject: e.target.value }))}
          />
        </Field>
        <Field label="Message body">
          <textarea
            ref={bodyRef}
            className="input textarea"
            rows="8"
            value={form.body}
            onFocus={() => { focusRef.current = "body"; }}
            onChange={(e) => setForm((f) => ({ ...f, body: e.target.value }))}
          />
        </Field>
        <p className="notify-var-hint">Click variable to insert:</p>
        <div className="notify-vars">
          {VARIABLES.map((name) => (
            <button key={name} type="button" onClick={() => insertVariable(name)}>{`{${name}}`}</button>
          ))}
        </div>
      </section>
    </div>
  );
}
