import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { useFetch } from "../utils";
import Icon from "../components/Icons";
import {
  Badge, Button, EmptyState, Field, Input, LoadingBlock, Modal, PageHeader, Select, useToast,
} from "../components/UI";

const TABS = [
  { key: "plans", label: "Subscription Plans", icon: "package" },
  { key: "requests", label: "Payment Requests", icon: "invoice" },
];

const GATEWAYS = ["Razorpay", "Stripe", "PayU", "Cashfree", "Manual Payment"];

const money = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const emptyPlan = () => ({
  name: "",
  slug: "",
  tagline: "",
  monthly: "",
  quarterly: "",
  yearly: "",
  validityDays: "30",
  users: "100",
  units: "100",
  buildings: "1",
  storageGb: "5",
  features: "",
  gateways: ["Manual Payment"],
  active: true,
});

export default function Subscriptions() {
  const toast = useToast();
  const { data, loading, reload } = useFetch("/api/subscriptions");
  const [tab, setTab] = useState("plans");
  const [draft, setDraft] = useState({ query: "", status: "all" });
  const [filters, setFilters] = useState({ query: "", status: "all" });
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [viewing, setViewing] = useState(null);
  const [confirming, setConfirming] = useState(null);

  const plans = data?.plans || [];
  const requests = data?.requests || [];

  const visiblePlans = useMemo(() => {
    const search = filters.query.trim().toLowerCase();
    return plans.filter((plan) => {
      const matchStatus =
        filters.status === "all"
        || (filters.status === "active" && plan.active)
        || (filters.status === "inactive" && !plan.active);
      const matchSearch = !search || `${plan.name} ${plan.slug} ${plan.tagline}`.toLowerCase().includes(search);
      return matchStatus && matchSearch;
    });
  }, [plans, filters]);

  const remove = async () => {
    if (!confirming) return;
    try {
      await apiSend(`/api/subscriptions/${confirming.id}`, null, "DELETE");
      toast(`${confirming.name} removed`);
      setConfirming(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const decide = async (request, status) => {
    try {
      await apiSend(`/api/subscriptions/requests/${request.id}`, { status }, "PATCH");
      toast(status === "Approved" ? "Payment approved" : "Payment declined");
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page sub-page">
      <PageHeader
        title="Subscription Management"
        description="Manage pricing tiers and review manual payment requests"
      >
        {tab === "plans" && <Button icon="plus" onClick={() => setCreating(true)}>Add Plan</Button>}
      </PageHeader>

      <div className="sub-tabs">
        {TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            className={`sub-tab ${tab === item.key ? "active" : ""}`}
            onClick={() => setTab(item.key)}
          >
            <Icon name={item.icon} size={15} />
            {item.label}
          </button>
        ))}
      </div>

      {tab === "plans" ? (
        <>
          <section className="sub-filters">
            <div className="input-icon">
              <Icon name="search" size={15} />
              <Input
                placeholder="Search plans..."
                value={draft.query}
                onChange={(e) => setDraft((f) => ({ ...f, query: e.target.value }))}
              />
            </div>
            <Select value={draft.status} onChange={(e) => setDraft((f) => ({ ...f, status: e.target.value }))}>
              <option value="all">All Status</option>
              <option value="active">Active</option>
              <option value="inactive">Inactive</option>
            </Select>
            <Button variant="subtle" onClick={() => setFilters(draft)}>Apply</Button>
          </section>

          {loading && !data ? (
            <LoadingBlock rows={4} />
          ) : !visiblePlans.length ? (
            <EmptyState icon="package" title="No plans found" description="Add a pricing tier or adjust filters." />
          ) : (
            <div className="sub-grid">
              {visiblePlans.map((plan) => (
                <PlanCard
                  key={plan.id}
                  plan={plan}
                  onView={() => setViewing(plan)}
                  onEdit={() => setEditing(plan)}
                  onRemove={() => setConfirming(plan)}
                />
              ))}
            </div>
          )}
        </>
      ) : (
        <RequestsTable requests={requests} loading={loading && !data} onDecide={decide} />
      )}

      {(creating || editing) && (
        <PlanModal
          plan={editing}
          onClose={() => { setCreating(false); setEditing(null); }}
          onDone={(message) => {
            toast(message);
            setCreating(false);
            setEditing(null);
            reload(true);
          }}
        />
      )}

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.name || "Plan"}
        subtitle={viewing?.slug}
        footer={<Button variant="outline" onClick={() => setViewing(null)}>Close</Button>}
      >
        {viewing && <PlanOverview plan={viewing} />}
      </Modal>

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Remove plan"
        subtitle="Societies on this plan will need to be reassigned."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="dark" icon="trash" onClick={remove}>Remove</Button>
          </>
        }
      >
        <p className="confirm-copy">Remove <strong>{confirming?.name}</strong> from subscription plans?</p>
      </Modal>
    </div>
  );
}

function PlanCard({ plan, onView, onEdit, onRemove }) {
  return (
    <article className="sub-card">
      <header>
        <span className="sub-mark"><Icon name="package" size={16} /></span>
        <div>
          <strong>{plan.name}</strong>
          <span>{plan.slug}</span>
        </div>
        <Badge tone={plan.active ? "green" : "gray"}>{plan.active ? "Active" : "Inactive"}</Badge>
      </header>

      {plan.tagline && <p className="sub-tagline">{plan.tagline}</p>}

      <div className="sub-price">
        <em>{money(plan.monthly)}</em>
        <small>/mo</small>
      </div>
      <div className="sub-price-meta">
        {Number(plan.quarterly) > 0 && <span>{money(plan.quarterly)}/quarter</span>}
        {Number(plan.yearly) > 0 && <span>{money(plan.yearly)}/year</span>}
        <span><Icon name="clock" size={13} /> {plan.validityDays} days validity</span>
      </div>

      <p className="sub-label">Limits</p>
      <div className="sub-limits">
        <div><Icon name="users" size={14} /><strong>{plan.users}</strong><span>Users</span></div>
        <div><Icon name="home" size={14} /><strong>{plan.units}</strong><span>Units</span></div>
        <div><Icon name="building" size={14} /><strong>{plan.buildings}</strong><span>Buildings</span></div>
        <div><Icon name="folder" size={14} /><strong>{plan.storageGb} GB</strong><span>Storage</span></div>
      </div>

      <p className="sub-label">Features</p>
      <div className="sub-features">
        {(plan.features || []).length
          ? plan.features.map((feature) => <span key={feature}>{feature}</span>)
          : <em>No features listed</em>}
      </div>

      <p className="sub-label">Payment gateways</p>
      <div className="sub-gates">
        {(plan.gateways || []).map((gate) => <span key={gate}>{gate}</span>)}
      </div>

      <footer>
        <span>{plan.societies} {plan.societies === 1 ? "society" : "societies"}</span>
        <div>
          <button type="button" className="icon-btn" onClick={onView} title="View"><Icon name="eye" size={15} /></button>
          <button type="button" className="icon-btn" onClick={onEdit} title="Edit"><Icon name="edit" size={15} /></button>
          <button type="button" className="icon-btn danger-ghost" onClick={onRemove} title="Delete"><Icon name="trash" size={15} /></button>
        </div>
      </footer>
    </article>
  );
}

function PlanOverview({ plan }) {
  return (
    <div className="sub-overview">
      <p><strong>Status</strong><span>{plan.active ? "Active" : "Inactive"}</span></p>
      <p><strong>Monthly</strong><span>{money(plan.monthly)}</span></p>
      <p><strong>Quarterly</strong><span>{Number(plan.quarterly) ? money(plan.quarterly) : "—"}</span></p>
      <p><strong>Yearly</strong><span>{Number(plan.yearly) ? money(plan.yearly) : "—"}</span></p>
      <p><strong>Validity</strong><span>{plan.validityDays} days</span></p>
      <p><strong>Limits</strong><span>{plan.users} users · {plan.units} units · {plan.buildings} buildings · {plan.storageGb} GB</span></p>
      <p><strong>Gateways</strong><span>{(plan.gateways || []).join(", ") || "—"}</span></p>
      <p><strong>Societies</strong><span>{plan.societies}</span></p>
    </div>
  );
}

function RequestsTable({ requests, loading, onDecide }) {
  if (loading) return <LoadingBlock rows={5} />;
  if (!requests.length) {
    return <EmptyState icon="invoice" title="No payment requests" description="Manual payment requests from societies will appear here." />;
  }
  return (
    <div className="sub-panel">
      <div className="table-wrap">
        <table className="table">
          <thead>
            <tr>
              <th>Society</th>
              <th>Plan</th>
              <th>Amount</th>
              <th>Requested</th>
              <th>Status</th>
              <th className="right">Action</th>
            </tr>
          </thead>
          <tbody>
            {requests.map((request) => (
              <tr key={request.id}>
                <td>
                  <strong>{request.societyName}</strong>
                  <div className="muted">{request.city}</div>
                </td>
                <td>{request.planName}</td>
                <td>{money(request.amount)}</td>
                <td>{request.requestedAt}</td>
                <td><Badge tone={request.status === "Approved" ? "green" : request.status === "Declined" ? "red" : "amber"}>{request.status}</Badge></td>
                <td className="right">
                  {request.status === "Pending" ? (
                    <div className="row-actions">
                      <Button size="sm" onClick={() => onDecide(request, "Approved")}>Approve</Button>
                      <Button size="sm" variant="outline" onClick={() => onDecide(request, "Declined")}>Decline</Button>
                    </div>
                  ) : (
                    <span className="muted">Reviewed</span>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

function PlanModal({ plan, onClose, onDone }) {
  const toast = useToast();
  const editing = Boolean(plan);
  const [form, setForm] = useState(plan ? {
    name: plan.name || "",
    slug: plan.slug || "",
    tagline: plan.tagline || "",
    monthly: plan.monthly ?? "",
    quarterly: plan.quarterly ?? "",
    yearly: plan.yearly ?? "",
    validityDays: plan.validityDays ?? "30",
    users: plan.users ?? "100",
    units: plan.units ?? "100",
    buildings: plan.buildings ?? "1",
    storageGb: plan.storageGb ?? "5",
    features: (plan.features || []).join(", "),
    gateways: plan.gateways || ["Manual Payment"],
    active: plan.active !== false,
  } : emptyPlan());
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => {
    const value = e.target.type === "checkbox" ? e.target.checked : e.target.value;
    setForm((f) => ({ ...f, [key]: value }));
  };

  const toggleGate = (gate) => {
    setForm((f) => ({
      ...f,
      gateways: f.gateways.includes(gate) ? f.gateways.filter((g) => g !== gate) : [...f.gateways, gate],
    }));
  };

  const submit = async () => {
    if (!form.name.trim()) return toast("Plan name is required", "error");
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        slug: form.slug.trim() || form.name.trim(),
        tagline: form.tagline.trim(),
        monthly: Number(form.monthly) || 0,
        quarterly: Number(form.quarterly) || 0,
        yearly: Number(form.yearly) || 0,
        validityDays: Number(form.validityDays) || 30,
        users: Number(form.users) || 0,
        units: Number(form.units) || 0,
        buildings: Number(form.buildings) || 0,
        storageGb: Number(form.storageGb) || 0,
        features: form.features.split(",").map((s) => s.trim()).filter(Boolean),
        gateways: form.gateways,
        active: form.active,
      };
      if (editing) await apiSend(`/api/subscriptions/${plan.id}`, payload, "PATCH");
      else await apiSend("/api/subscriptions", payload);
      onDone(editing ? "Plan updated" : "Plan created");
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
      title={editing ? "Edit Plan" : "Add Plan"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={saving || !form.name.trim()}>
            {saving ? (editing ? "Saving…" : "Creating…") : (editing ? "Save" : "Create")}
          </Button>
        </>
      }
    >
      <div className="sub-form">
        <div className="form-grid">
          <Field label="Plan name">
            <Input value={form.name} onChange={set("name")} placeholder="e.g. Delygo smart" />
          </Field>
          <Field label="Slug">
            <Input value={form.slug} onChange={set("slug")} placeholder="e.g. Delygo" />
          </Field>
          <Field label="Tagline" className="span-2">
            <Input value={form.tagline} onChange={set("tagline")} placeholder="Optional short description" />
          </Field>
          <Field label="Monthly (₹)">
            <Input type="number" min="0" value={form.monthly} onChange={set("monthly")} />
          </Field>
          <Field label="Quarterly (₹)">
            <Input type="number" min="0" value={form.quarterly} onChange={set("quarterly")} />
          </Field>
          <Field label="Yearly (₹)">
            <Input type="number" min="0" value={form.yearly} onChange={set("yearly")} />
          </Field>
          <Field label="Validity (days)">
            <Input type="number" min="1" value={form.validityDays} onChange={set("validityDays")} />
          </Field>
          <Field label="Users">
            <Input type="number" min="0" value={form.users} onChange={set("users")} />
          </Field>
          <Field label="Units">
            <Input type="number" min="0" value={form.units} onChange={set("units")} />
          </Field>
          <Field label="Buildings">
            <Input type="number" min="0" value={form.buildings} onChange={set("buildings")} />
          </Field>
          <Field label="Storage (GB)">
            <Input type="number" min="0" value={form.storageGb} onChange={set("storageGb")} />
          </Field>
          <Field label="Features" className="span-2" hint="Comma-separated">
            <Input value={form.features} onChange={set("features")} placeholder="e.g. Resident app, SSO" />
          </Field>
        </div>
        <p className="sub-label">Payment gateways</p>
        <div className="sub-gate-picks">
          {GATEWAYS.map((gate) => (
            <label key={gate} className="check-row">
              <input type="checkbox" checked={form.gateways.includes(gate)} onChange={() => toggleGate(gate)} />
              <span>{gate}</span>
            </label>
          ))}
        </div>
        <label className={`live-toggle ${form.active ? "on" : ""}`}>
          <input type="checkbox" checked={form.active} onChange={set("active")} />
          <i />
          <em>Active</em>
        </label>
      </div>
    </Modal>
  );
}
