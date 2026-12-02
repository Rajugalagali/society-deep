import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Avatar, Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, StatCard, Tabs, useToast,
} from "../components/UI";

const PURPOSES = ["Guest", "Delivery", "Cab", "Domestic Help", "Service"];
const PURPOSE_TONE = { Delivery: "amber", Cab: "blue", "Domestic Help": "violet", Service: "gray", Guest: "green" };

export default function Visitors() {
  const { role } = useRole();
  const toast = useToast();
  const [tab, setTab] = useState("All");
  const [search, setSearch] = useState("");
  const [modal, setModal] = useState(null);
  const { data, loading, reload } = useFetch("/api/visitors");

  const all = data?.visitors || [];
  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return all.filter((v) => {
      const matchTab = tab === "All" || v.status === tab;
      const matchSearch =
        !q ||
        v.name.toLowerCase().includes(q) ||
        v.unit.toLowerCase().includes(q) ||
        (v.vehicle || "").toLowerCase().includes(q);
      return matchTab && matchSearch;
    });
  }, [all, tab, search]);

  const summary = data?.summary || { inside: 0, expected: 0, today: all.length, deliveries: 0, vehicles: 0 };

  const move = async (visitor, action) => {
    try {
      await apiSend(`/api/visitors/${visitor.id}`, { action }, "PATCH");
      toast(action === "exit" ? `${visitor.name} checked out` : `${visitor.name} checked in at the gate`);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Security & gate"
        title="Visitors & gate"
        description="Real-time visitor log for every gate — guests, deliveries, cabs, domestic help and service staff."
      >
        <Button variant="outline" icon="calendar" onClick={() => setModal({ preapprove: true })}>Pre-approve visitor</Button>
        <Button icon="plus" onClick={() => setModal({ preapprove: false })}>Check in visitor</Button>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Inside the society" value={summary.inside} tone="green" icon="users" sub="Currently checked in" />
        <StatCard label="Expected" value={summary.expected} tone="amber" icon="clock" sub="Pre-approved by residents" />
        <StatCard label="Entries today" value={all.length} tone="blue" icon="shield" sub={`${summary.vehicles} with vehicles`} />
        <StatCard label="Deliveries" value={summary.deliveries} tone="violet" icon="receipt" sub="Logged at both gates" />
      </div>

      <Card bodyClass="flush">
        <div className="toolbar toolbar-wrap">
          <Tabs
            value={tab}
            onChange={setTab}
            items={["All", "Inside", "Expected", "Exited"].map((t) => ({
              key: t,
              label: t,
              count: t === "All" ? all.length : all.filter((v) => v.status === t).length,
            }))}
          />
          <div className="search-field search-sm">
            <Icon name="search" size={15} />
            <input placeholder="Search visitor, unit or vehicle" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={7} /></div>
        ) : !rows.length ? (
          <EmptyState icon="shield" title="No visitors in this view" description="The gate log is clear for the selected filter." />
        ) : (
          <div className="table-wrap">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>Visitor</th>
                  <th>Visiting</th>
                  <th>Purpose</th>
                  <th>Vehicle</th>
                  <th>Entry / exit</th>
                  <th>Gate</th>
                  <th>Status</th>
                  <th className="right">Action</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((v) => (
                  <tr key={v.id}>
                    <td>
                      <div className="cell-person">
                        <Avatar name={v.name} size={32} />
                        <div>
                          <strong>{v.name}</strong>
                          <span className="mono">{v.phone || v.id}</span>
                        </div>
                      </div>
                    </td>
                    <td className="mono">{v.unit}</td>
                    <td><Badge tone={PURPOSE_TONE[v.purpose]}>{v.purpose}</Badge></td>
                    <td className={v.vehicle ? "mono" : "muted"}>{v.vehicle || "—"}</td>
                    <td>
                      <strong className="mono">{v.entryAt || "—"}</strong>
                      <div className="cell-sub">{v.exitAt ? `Exited ${v.exitAt}` : "Not exited"}</div>
                    </td>
                    <td className="muted">{v.gate}</td>
                    <td>
                      <Badge dot tone={v.status === "Inside" ? "green" : v.status === "Expected" ? "amber" : "gray"}>{v.status}</Badge>
                    </td>
                    <td className="right">
                      {v.status === "Inside" && (
                        <Button size="sm" variant="ghost" icon="arrowRight" onClick={() => move(v, "exit")}>Check out</Button>
                      )}
                      {v.status === "Expected" && (
                        <Button size="sm" variant="subtle" icon="check" onClick={() => move(v, "entry")}>Check in</Button>
                      )}
                      {v.status === "Exited" && <span className="muted small">Completed</span>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="table-note">
          Gate pass requests are approved by residents. Emergency entries are logged with the duty supervisor's approval.
        </div>
      </Card>

      {modal && (
        <VisitorModal
          preapprove={modal.preapprove}
          onClose={() => setModal(null)}
          onDone={(msg) => {
            toast(msg);
            setModal(null);
            reload(true);
          }}
        />
      )}
    </div>
  );
}

function VisitorModal({ preapprove, onClose, onDone }) {
  const toast = useToast();
  const { data } = useFetch("/api/members");
  const members = data?.members || [];
  const [form, setForm] = useState({
    name: "",
    unit: "",
    purpose: "Guest",
    phone: "",
    vehicle: "",
    expected: preapprove,
  });
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async () => {
    setSaving(true);
    try {
      await apiSend("/api/visitors", form);
      onDone(preapprove ? "Visitor pre-approved — they can check in at the gate" : `${form.name} checked in`);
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
      title={preapprove ? "Pre-approve a visitor" : "Check in a visitor"}
      subtitle={preapprove ? "The gate will be notified and the visitor can enter on arrival." : "Record the entry in the gate log with time."}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon={preapprove ? "calendar" : "check"} onClick={submit} disabled={saving || !form.name || !form.unit}>
            {saving ? "Saving…" : preapprove ? "Pre-approve" : "Check in"}
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Visitor name" className="span-2">
          <Input placeholder="Full name" value={form.name} onChange={set("name")} />
        </Field>
        <Field label="Visiting unit">
          <Select value={form.unit} onChange={set("unit")} required>
            <option value="">Select unit</option>
            {members.map((m) => <option key={m.id} value={m.unit}>{m.unit} — {m.name}</option>)}
          </Select>
        </Field>
        <Field label="Purpose">
          <Select value={form.purpose} onChange={set("purpose")}>
            {PURPOSES.map((p) => <option key={p}>{p}</option>)}
          </Select>
        </Field>
        <Field label="Phone">
          <Input placeholder="+91" value={form.phone} onChange={set("phone")} />
        </Field>
        <Field label="Vehicle number">
          <Input placeholder="MH 12 AB 1234" value={form.vehicle} onChange={set("vehicle")} />
        </Field>
        <div className="info-box span-2">
          <Icon name="shield" size={16} />
          <p>{preapprove ? "Pre-approved visitors appear under “Expected” and check in quickly." : "Entry time is stamped automatically when the visitor is checked in."}</p>
        </div>
      </div>
    </Modal>
  );
}
