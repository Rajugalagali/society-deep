import { useEffect, useState } from "react";
import { apiSend } from "../api";
import { inr, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, PageHeader, Select, useToast,
} from "../components/UI";

const TABS = [
  { key: "society", label: "Society profile" },
  { key: "billing", label: "Billing rules" },
  { key: "payments", label: "Payments" },
  { key: "notifications", label: "Notifications" },
];

export default function Settings() {
  const toast = useToast();
  const { role } = useRole();
  const [tab, setTab] = useState("society");
  const { data, loading, reload } = useFetch("/api/settings");
  const { data: bankData } = useFetch("/api/bank-accounts");
  const [form, setForm] = useState(null);
  const [dirty, setDirty] = useState(false);
  const [saving, setSaving] = useState(false);
  const [sampleUnit, setSampleUnit] = useState("2BHK");

  useEffect(() => {
    if (data) setForm(data);
  }, [data]);

  if (loading && !data) return <Card><LoadingBlock rows={8} /></Card>;
  if (!form) return null;

  const set = (section) => (key) => (e) => {
    const isCheck = e.target.type === "checkbox";
    const value = isCheck ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [section]: { ...f[section], [key]: value } }));
    setDirty(true);
  };

  const save = async () => {
    setSaving(true);
    try {
      await apiSend("/api/settings", form, "PUT");
      toast("Settings saved");
      setDirty(false);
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
        eyebrow="System"
        title="Settings"
        description="Society identity, billing rules, payment gateways and notification preferences."
      >
        <Button variant="outline" disabled={!dirty} onClick={() => { setForm(data); setDirty(false); }}>Discard</Button>
        <Button icon="check" disabled={!dirty || saving} onClick={save}>{saving ? "Saving…" : "Save changes"}</Button>
      </PageHeader>

      {dirty && (
        <div className="unsaved-bar">
          <Icon name="alert" size={15} />
          You have unsaved changes. Save to apply them across the society.
        </div>
      )}

      <div className="settings-layout">
        <nav className="settings-nav">
          {TABS.map((t) => (
            <button
              key={t.key}
              type="button"
              className={`settings-nav-item ${tab === t.key ? "active" : ""}`}
              onClick={() => setTab(t.key)}
            >
              {t.label}
              {tab === t.key && <Icon name="chevronRight" size={15} />}
            </button>
          ))}
          <div className="settings-note">
            <Icon name="shield" size={15} />
            <p>Changes are recorded in the audit trail with your role ({role.label}).</p>
          </div>
        </nav>

        <div className="settings-body">
          {tab === "society" && (
            <Card title="Society profile" subtitle="Legal identity and contact details used on invoices and notices.">
              <div className="form-grid">
                <Field label="Society name" className="span-2">
                  <Input value={form.society.name} onChange={set("society")("name")} />
                </Field>
                <Field label="Registration number">
                  <Input value={form.society.registration} onChange={set("society")("registration")} />
                </Field>
                <Field label="PAN">
                  <Input value={form.society.pan} onChange={set("society")("pan")} />
                </Field>
                <Field label="Registered address" className="span-2">
                  <Input value={form.society.address} onChange={set("society")("address")} />
                </Field>
                <Field label="Office email">
                  <Input type="email" value={form.society.email} onChange={set("society")("email")} />
                </Field>
                <Field label="Office phone">
                  <Input value={form.society.phone} onChange={set("society")("phone")} />
                </Field>
              </div>
              <div className="info-box">
                <Icon name="invoice" size={16} />
                <p>These details appear on every maintenance invoice PDF and official notice.</p>
              </div>
            </Card>
          )}

          {tab === "billing" && (
            <BillingRules form={form} set={set} sampleUnit={sampleUnit} setSampleUnit={setSampleUnit} />
          )}

          {tab === "payments" && (
            <Card title="Payment collection" subtitle="Gateway, UPI and reconciliation behaviour.">
              <div className="form-grid">
                <Field label="Payment gateway">
                  <Select value={form.payments.gateway} onChange={set("payments")("gateway")}>
                    {["Razorpay", "Cashfree", "PayU", "Stripe", "Manual / bank only"].map((g) => <option key={g}>{g}</option>)}
                  </Select>
                </Field>
                <Field label="Society UPI ID">
                  <Input value={form.payments.upiId} onChange={set("payments")("upiId")} />
                </Field>
                <label className="check-row span-2">
                  <input type="checkbox" checked={form.payments.autoReconcile} onChange={set("payments")("autoReconcile")} />
                  <span>Auto-match bank receipts with invoices every night</span>
                </label>
                <label className="check-row span-2">
                  <input type="checkbox" checked={form.payments.allowCash} onChange={set("payments")("allowCash")} />
                  <span>Allow cash payments at the society office</span>
                </label>
              </div>
              <div className="info-box">
                <Icon name="bank" size={16} />
                <p>
                  {bankData?.summary?.primary
                    ? `${bankData.summary.primary.bankName} · ${bankData.summary.primary.name} · A/c ${bankData.summary.primary.maskedNumber} · connected for statement import.`
                    : "No primary bank account set. Add one under Bank accounts."}
                </p>
              </div>
            </Card>
          )}

          {tab === "notifications" && (
            <Card title="Notifications" subtitle="How residents hear about dues, notices and complaints.">
              <div className="toggle-list">
                {[
                  ["email", "Email", "Invoices, receipts and official notices"],
                  ["sms", "SMS", "Due reminders and urgent alerts"],
                  ["whatsapp", "WhatsApp", "Notices and payment links"],
                  ["push", "App push", "Real-time updates in the resident app"],
                ].map(([key, label, hint]) => (
                  <label key={key} className="toggle-row">
                    <div>
                      <strong>{label}</strong>
                      <span>{hint}</span>
                    </div>
                    <input type="checkbox" checked={form.notifications[key]} onChange={set("notifications")(key)} />
                  </label>
                ))}
              </div>
              <div className="form-grid" style={{ marginTop: 18 }}>
                <Field label="Send due reminder before (days)">
                  <Input type="number" min="0" max="15" value={form.notifications.dueReminderDays} onChange={set("notifications")("dueReminderDays")} />
                </Field>
              </div>
            </Card>
          )}

        </div>
      </div>
    </div>
  );
}

function BillingRules({ form, set, sampleUnit, setSampleUnit }) {
  const b = form.billing;
  const { data: componentData, reload: reloadComponents } = useFetch("/api/billing-components");
  const activeComponents = (componentData?.components || []).filter((c) => c.active !== false && Number(c.amount) > 0);
  const base = sampleUnit === "4BHK" ? b.maintenance4bhk : sampleUnit === "3BHK" ? b.maintenance3bhk : b.maintenance2bhk;
  const sinking = Math.round((Number(base) || 0) * ((Number(b.sinkingFundPct) || 0) / 100));
  const lines = [
    { label: `${sampleUnit} maintenance`, value: Number(base) || 0, icon: "home" },
    { label: "Water & sewage", value: Number(b.water) || 0, icon: "droplet" },
    { label: "Parking", value: Number(b.parking) || 0, icon: "car" },
    { label: `Sinking fund (${b.sinkingFundPct}%)`, value: sinking, icon: "bank" },
    { label: "Security", value: Number(b.security) || 0, icon: "shield" },
    ...activeComponents.map((c) => ({ label: c.name, value: Number(c.amount) || 0, icon: "invoice" })),
  ];
  const total = lines.reduce((sum, l) => sum + l.value, 0);
  const dueLabel = `Due on the ${ordinal(b.dueDay)} of every month`;
  const lateNote = Number(b.lateFee) > 0
    ? `${inr(b.lateFee)} late fee after a ${b.graceDays}-day grace period`
    : "No late fee applied";

  return (
    <div className="billing-rules">
      <div className="billing-cards">
        <Card title="Billing configuration" subtitle="Cycle, due date and late payment policy." className="billing-card">
          <div className="form-grid">
            <Field label="Due day of month">
              <Input type="number" min="1" max="28" value={b.dueDay} onChange={set("billing")("dueDay")} />
            </Field>
            <Field label="Grace period (days)">
              <Input type="number" min="0" max="30" value={b.graceDays} onChange={set("billing")("graceDays")} />
            </Field>
            <Field label="Late fee">
              <Input type="number" min="0" value={b.lateFee} onChange={set("billing")("lateFee")} />
            </Field>
            <Field label="Sinking fund (%)">
              <Input type="number" min="0" max="100" value={b.sinkingFundPct} onChange={set("billing")("sinkingFundPct")} />
            </Field>
          </div>
          <div className="billing-rule-notes">
            <span><Icon name="calendar" size={14} />{dueLabel}</span>
            <span><Icon name="clock" size={14} />{lateNote}</span>
          </div>
          <label className="check-row">
            <input type="checkbox" checked={b.autoGenerate} onChange={set("billing")("autoGenerate")} />
            <span>Auto-generate invoices on the 1st of every month</span>
          </label>
        </Card>

        <Card title="Maintenance rates" subtitle="Base charge by flat configuration." className="billing-card">
          <div className="billing-rate-list">
            {[
              ["2BHK", "maintenance2bhk", "Compact 2 bedroom unit"],
              ["3BHK", "maintenance3bhk", "Family 3 bedroom unit"],
              ["4BHK", "maintenance4bhk", "Premium 4 bedroom unit"],
            ].map(([label, key, hint]) => (
              <div key={key} className="billing-rate-row">
                <div className="billing-rate-id">
                  <strong>{label}</strong>
                  <span>{hint}</span>
                </div>
                <Input type="number" value={b[key]} onChange={set("billing")(key)} className="billing-rate-input" />
              </div>
            ))}
          </div>
        </Card>
      </div>

      <div className="billing-cards">
        <Card title="Billing components" subtitle="Recurring add-ons applied to every invoice." className="billing-card">
          <div className="form-grid billing-components">
            <Field label="Water charge" hint="Per flat, per month">
              <Input type="number" value={b.water} onChange={set("billing")("water")} />
            </Field>
            <Field label="Parking charge" hint="Per allotted slot">
              <Input type="number" value={b.parking} onChange={set("billing")("parking")} />
            </Field>
            <Field label="Security charge" hint="Shared guard cost">
              <Input type="number" value={b.security} onChange={set("billing")("security")} />
            </Field>
          </div>
          <div className="billing-rule-notes">
            <span><Icon name="droplet" size={14} />Water billed per flat every cycle</span>
            <span><Icon name="car" size={14} />Parking applies to allotted slots only</span>
          </div>
        </Card>

        <Card
          title="Formula preview"
          subtitle="How a monthly maintenance invoice is calculated."
          className="billing-card"
          action={
            <div className="billing-unit-switch">
              {["2BHK", "3BHK", "4BHK"].map((u) => (
                <button
                  key={u}
                  type="button"
                  className={`billing-unit ${sampleUnit === u ? "active" : ""}`}
                  onClick={() => setSampleUnit(u)}
                >
                  {u}
                </button>
              ))}
            </div>
          }
        >
          <ul className="billing-formula">
            {lines.map((line) => (
              <li key={line.label}>
                <span><Icon name={line.icon} size={14} />{line.label}</span>
                <strong>{inr(line.value)}</strong>
              </li>
            ))}
          </ul>
          <div className="billing-formula-total">
            <span>Sample {sampleUnit} invoice</span>
            <strong>{inr(total)}</strong>
          </div>
          <p className="billing-formula-note">
            Maintenance + water + parking + sinking fund + security{activeComponents.length ? ` + ${activeComponents.length} custom component${activeComponents.length > 1 ? "s" : ""}` : ""}. Charges are recalculated whenever a rate changes.
          </p>
        </Card>
      </div>

      <MaintenanceComponents onChanged={reloadComponents} />
    </div>
  );
}

function MaintenanceComponents({ onChanged }) {
  const toast = useToast();
  const { data, loading, reload } = useFetch("/api/billing-components");
  const [adding, setAdding] = useState(false);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({ name: "", chargeType: "Fixed amount", formula: "Standard calculate (none)", amount: "0" });

  const components = data?.components || [];
  const summary = data?.summary || { total: 0, active: 0, fixedTotal: 0, types: [] };
  const chargeTypes = data?.chargeTypes || ["Fixed amount"];
  const formulas = data?.formulas || ["Standard calculate (none)"];

  const change = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const openAdd = () => {
    setForm({ name: "", chargeType: "Fixed amount", formula: "Standard calculate (none)", amount: "0" });
    setAdding(true);
  };

  const closeAdd = () => {
    setAdding(false);
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiSend("/api/billing-components", {
        name: form.name,
        chargeType: form.chargeType,
        formula: form.formula,
        amount: Number(form.amount) || 0,
      });
      toast(`Component “${form.name.trim()}” added`);
      setAdding(false);
      await reload(true);
      onChanged?.();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const toggle = async (component) => {
    try {
      await apiSend(`/api/billing-components/${component.id}`, { active: component.active === false }, "PATCH");
      toast(`${component.name} ${component.active === false ? "reactivated" : "paused"}`);
      await reload(true);
      onChanged?.();
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const remove = async (component) => {
    try {
      await apiSend(`/api/billing-components/${component.id}`, null, "DELETE");
      toast(`${component.name} removed`);
      await reload(true);
      onChanged?.();
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <Card
      title="Maintenance components"
      subtitle="Define the charge components that make up your maintenance bills."
      className="billing-card billing-components-card"
      action={<Button icon="plus" onClick={openAdd} disabled={adding}>Add component</Button>}
    >
      <div className="component-chips">
        <span className="component-chip chip-blue">{summary.active} active billing components</span>
        <span className="component-chip chip-green">{inr(summary.fixedTotal)} total fixed charges</span>
        <span className="component-chip chip-violet">
          {summary.types.length > 1 ? "Mixed" : summary.types[0] || "Fixed"} billing type
        </span>
      </div>

      {adding && (
        <form className="component-form" onSubmit={submit}>
          <div className="component-form-head">
            <h3>Add new component</h3>
            <button type="button" className="icon-btn" onClick={closeAdd} aria-label="Close">
              <Icon name="close" size={17} />
            </button>
          </div>
          <div className="component-form-grid">
            <Field label="Component name" hint="Shown as a line item on invoices">
              <Input
                value={form.name}
                onChange={change("name")}
                placeholder="e.g. Sinking fund"
                autoFocus
                maxLength={60}
              />
            </Field>
            <Field label="Charge type" hint="How the amount is derived">
              <Select value={form.chargeType} onChange={change("chargeType")}>
                {chargeTypes.map((t) => <option key={t}>{t}</option>)}
              </Select>
            </Field>
            <Field label="Amount (₹)" hint="Charged per invoice cycle">
              <Input type="number" min="0" step="1" value={form.amount} onChange={change("amount")} />
            </Field>
            <Field label="Custom billing formula" hint="Optional rounding or tax rule" className="span-2">
              <Select value={form.formula} onChange={change("formula")}>
                {formulas.map((f) => <option key={f}>{f}</option>)}
              </Select>
            </Field>
          </div>
          <div className="component-form-actions">
            <Button variant="outline" type="button" onClick={closeAdd}>Cancel</Button>
            <Button icon="check" type="submit" disabled={saving}>{saving ? "Adding…" : "Add component"}</Button>
          </div>
        </form>
      )}

      {loading && !data ? (
        <LoadingBlock rows={3} />
      ) : components.length === 0 ? (
        <EmptyState icon="invoice" title="No components yet" description="Add a charge component to include it on every maintenance invoice." />
      ) : (
        <div className="table-wrap">
          <table className="table component-table">
            <thead>
              <tr>
                <th>Component</th>
                <th>Charge type</th>
                <th>Formula</th>
                <th className="right">Amount</th>
                <th>Status</th>
                <th className="right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {components.map((component) => (
                <tr key={component.id}>
                  <td><strong>{component.name}</strong></td>
                  <td>{component.chargeType}</td>
                  <td className="muted small">{component.formula}</td>
                  <td className="right mono">{inr(component.amount)}</td>
                  <td>
                    <Badge tone={component.active === false ? "gray" : "green"} dot>
                      {component.active === false ? "Paused" : "Active"}
                    </Badge>
                  </td>
                  <td className="right">
                    <div className="row-actions">
                      <Button size="sm" variant="ghost" onClick={() => toggle(component)}>
                        {component.active === false ? "Resume" : "Pause"}
                      </Button>
                      <button className="icon-btn" onClick={() => remove(component)} aria-label={`Remove ${component.name}`} title="Remove">
                        <Icon name="close" size={16} />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function ordinal(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0) return "—";
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  const suffix = { 1: "st", 2: "nd", 3: "rd" }[n % 10] || "th";
  return `${n}${suffix}`;
}
