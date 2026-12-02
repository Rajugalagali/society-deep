import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiSend } from "../api";
import Icon from "../components/Icons";
import { Button, Field, Input, PageHeader, Select, useToast } from "../components/UI";

const PLANS = [
  { name: "Trial", price: 0, users: "100 Users", storage: "5 GB Storage" },
  { name: "White Label Plan", price: 4500, users: "3 Users", storage: "5 GB Storage" },
  { name: "Delygo smart", price: 999, users: "100 Users", storage: "2 GB Storage" },
  { name: "Basic Plan", price: 0, users: "100 Users", storage: "5 GB Storage" },
  { name: "Premium Plan", price: 5000, users: "500 Users", storage: "50 GB Storage" },
  { name: "Enterprise Plan", price: 15000, users: "Unlimited Users", storage: "200 GB Storage" },
];

const COUNTRIES = ["India (IN)", "United Arab Emirates (AE)", "Singapore (SG)", "United States (US)"];
const SOCIETY_STATUSES = ["Pending", "Active", "Suspended", "Trial"];
const SUB_STATUSES = ["Trial", "Active", "Expired", "Cancelled"];
const CYCLES = ["Monthly", "Quarterly", "Yearly"];

const isoToday = () => {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
};

const addMonths = (iso, months) => {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  date.setMonth(date.getMonth() + months);
  return date.toISOString().slice(0, 10);
};

const money = (value) =>
  `₹${Number(value).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const emptyForm = () => ({
  name: "",
  registration: "",
  country: "India (IN)",
  city: "",
  state: "",
  pincode: "",
  status: "Pending",
  address: "",
  adminPhone: "",
  adminPassword: "",
  gst: "",
  pan: "",
  supportPhone: "",
  supportEmail: "",
  plan: "Trial",
  billingCycle: "Monthly",
  startDate: isoToday(),
  subscriptionStatus: "Trial",
});

export default function CreateSociety() {
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [planOpen, setPlanOpen] = useState(true);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const endDate = useMemo(() => {
    const months = form.billingCycle === "Yearly" ? 12 : form.billingCycle === "Quarterly" ? 3 : 1;
    return addMonths(form.startDate, months);
  }, [form.billingCycle, form.startDate]);

  const valid =
    form.name.trim() &&
    form.registration.trim() &&
    form.city.trim() &&
    form.state.trim() &&
    form.pincode.trim() &&
    form.address.trim() &&
    form.adminPhone.trim() &&
    form.adminPassword.length >= 8 &&
    form.plan;

  const submit = async () => {
    if (!valid) return toast("Please fill all required fields", "error");
    if (form.adminPassword.length < 8) return toast("Admin password must be at least 8 characters", "error");
    setSaving(true);
    try {
      await apiSend("/api/societies", {
        ...form,
        name: form.name.trim(),
        registration: form.registration.trim(),
        city: form.city.trim(),
        state: form.state.trim(),
        pincode: form.pincode.trim(),
        address: form.address.trim(),
        admin: form.adminPhone.trim(),
        adminPhone: form.adminPhone.trim(),
        gst: form.gst.trim(),
        pan: form.pan.trim(),
        supportPhone: form.supportPhone.trim(),
        supportEmail: form.supportEmail.trim(),
        endDate,
        units: 40,
      });
      toast("Society created");
      navigate("/societies");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="page society-create">
      <PageHeader
        title="Create New Society"
        description="Add a new society to the system with subscription plan"
      >
        <Button variant="outline" icon="arrowLeft" onClick={() => navigate("/societies")}>
          Back to List
        </Button>
      </PageHeader>

      <section className="society-panel">
        <header className="society-panel-head">
          <i className="society-dot green" />
          <h2>Society Information</h2>
        </header>
        <div className="society-grid-2">
          <Field label="Society Name *">
            <Input placeholder="Enter society name" value={form.name} onChange={set("name")} />
          </Field>
          <Field label="Registration Number *">
            <Input placeholder="e.g., MH/RES/2025/001" value={form.registration} onChange={set("registration")} />
          </Field>
        </div>
        <div className="society-grid-2">
          <Field label="Country *">
            <div className="country-select">
              <Icon name="globe" size={15} />
              <Select value={form.country} onChange={set("country")}>
                {COUNTRIES.map((c) => <option key={c}>{c}</option>)}
              </Select>
            </div>
          </Field>
          <div />
        </div>
        <div className="society-grid-4">
          <Field label="City *">
            <Input placeholder="Enter city" value={form.city} onChange={set("city")} />
          </Field>
          <Field label="State *">
            <Input placeholder="Enter state" value={form.state} onChange={set("state")} />
          </Field>
          <Field label="Pincode *">
            <Input placeholder="Enter pincode" value={form.pincode} onChange={set("pincode")} />
          </Field>
          <Field label="Status *">
            <Select value={form.status} onChange={set("status")}>
              {SOCIETY_STATUSES.map((s) => <option key={s}>{s}</option>)}
            </Select>
          </Field>
        </div>
        <Field label="Address *" className="span-all">
          <textarea
            className="input textarea"
            rows="3"
            placeholder="Enter full address"
            value={form.address}
            onChange={set("address")}
          />
        </Field>
      </section>

      <section className="society-panel">
        <header className="society-panel-head">
          <i className="society-dot blue" />
          <h2>Primary Administrator</h2>
        </header>
        <div className="society-grid-2">
          <Field label="Admin Phone *">
            <div className="phone-field">
              <span className="phone-code">+91</span>
              <Input placeholder="Enter admin phone number" value={form.adminPhone} onChange={set("adminPhone")} />
            </div>
          </Field>
          <Field label="Admin Password *" hint="Minimum 8 characters">
            <Input
              type="password"
              placeholder="Enter admin password"
              value={form.adminPassword}
              onChange={set("adminPassword")}
              autoComplete="new-password"
            />
          </Field>
        </div>
      </section>

      <section className="society-panel">
        <header className="society-panel-head">
          <i className="society-dot amber" />
          <h2>Additional Details</h2>
        </header>
        <div className="society-grid-2">
          <Field label="GST Number">
            <Input placeholder="Optional" value={form.gst} onChange={set("gst")} />
          </Field>
          <Field label="PAN Number">
            <Input placeholder="Optional" value={form.pan} onChange={set("pan")} />
          </Field>
          <Field label="Society Support Phone">
            <div className="phone-field">
              <span className="phone-code">+91</span>
              <Input placeholder="Optional" value={form.supportPhone} onChange={set("supportPhone")} />
            </div>
          </Field>
          <Field label="Society Support Email">
            <Input type="email" placeholder="Optional" value={form.supportEmail} onChange={set("supportEmail")} />
          </Field>
        </div>
      </section>

      <section className="society-panel society-plan-panel">
        <button type="button" className="society-panel-head society-panel-toggle" onClick={() => setPlanOpen((v) => !v)}>
          <span>
            <i className="society-dot green" />
            <h2>Subscription Plan</h2>
          </span>
          <Icon name="chevronDown" size={16} className={planOpen ? "is-open" : ""} />
        </button>
        {planOpen && (
          <div className="society-plan-body">
            <p className="field-label">Select Plan *</p>
            <div className="society-plan-grid">
              {PLANS.map((plan) => (
                <button
                  type="button"
                  key={plan.name}
                  className={`society-plan-card ${form.plan === plan.name ? "is-selected" : ""}`}
                  onClick={() => setForm((f) => ({ ...f, plan: plan.name }))}
                >
                  {form.plan === plan.name && (
                    <span className="society-plan-check"><Icon name="check" size={12} /></span>
                  )}
                  <strong>{plan.name === "Trial" ? "Trail" : plan.name}</strong>
                  <em>{money(plan.price)} <small>/mo</small></em>
                  <ul>
                    <li>{plan.users}</li>
                    <li>{plan.storage}</li>
                  </ul>
                </button>
              ))}
            </div>
            <div className="society-grid-2 society-plan-meta">
              <Field label="Billing Cycle">
                <Select value={form.billingCycle} onChange={set("billingCycle")}>
                  {CYCLES.map((c) => <option key={c}>{c}</option>)}
                </Select>
              </Field>
              <Field label="Start Date">
                <Input type="date" value={form.startDate} onChange={set("startDate")} />
              </Field>
              <Field label="End Date (Auto)">
                <Input value={endDate} readOnly />
              </Field>
              <Field label="Subscription Status">
                <Select value={form.subscriptionStatus} onChange={set("subscriptionStatus")}>
                  {SUB_STATUSES.map((s) => <option key={s}>{s}</option>)}
                </Select>
              </Field>
            </div>
          </div>
        )}
      </section>

      <div className="society-create-actions">
        <Button variant="outline" onClick={() => navigate("/societies")}>Cancel</Button>
        <Button onClick={submit} disabled={saving || !valid}>{saving ? "Creating…" : "Create Society"}</Button>
      </div>
    </div>
  );
}
