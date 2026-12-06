import { useMemo, useState } from "react";
import { apiSend, readFileAsDataUrl } from "../api";
import { fmtDate, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Avatar, Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, StatCard, Tabs, useToast,
} from "../components/UI";

const PRIORITY_TONE = { Urgent: "red", High: "amber", Medium: "blue", Low: "gray" };
const STATUS_TONE = { Open: "blue", "In Progress": "amber", Escalated: "red", Resolved: "green" };
const CATEGORIES = ["Plumbing", "Electrical", "Lift", "Housekeeping", "Security", "Parking", "Internet", "Other"];
const ASSIGNEES = ["Ramesh Pawar", "Sunita More", "Ravi Kadam", "Santosh Jadhav", "Otis Elevators", "SecurePro Services"];
const TABS = ["All", "Open", "In Progress", "Escalated", "Resolved"];

export default function Complaints() {
  const { role } = useRole();
  const toast = useToast();
  const [tab, setTab] = useState("All");
  const [priority, setPriority] = useState("All");
  const [search, setSearch] = useState("");
  const [creating, setCreating] = useState(false);
  const [selected, setSelected] = useState(null);
  const [confirming, setConfirming] = useState(null);

  const memberScope = role.memberId || "";
  const assigneeScope = role.key === "maintenance" ? "Ramesh Pawar" : "";
  const query = new URLSearchParams({ search, memberId: memberScope, assignedTo: assigneeScope }).toString();
  const { data, loading, reload } = useFetch(`/api/complaints?${query}`);

  const canManage = ["admin", "chairman"].includes(role.key);
  const all = useMemo(() => data?.complaints || [], [data]);
  const rows = useMemo(
    () =>
      all.filter((c) => {
        const matchesTab =
          tab === "All" || (tab === "Open" ? c.status !== "Resolved" : c.status === tab);
        const matchesPriority = priority === "All" || c.priority === priority;
        return matchesTab && matchesPriority;
      }),
    [all, tab, priority]
  );

  const summary = useMemo(
    () => ({
      open: all.filter((c) => c.status !== "Resolved").length,
      resolved: all.filter((c) => c.status === "Resolved").length,
      escalated: all.filter((c) => c.status === "Escalated").length,
      urgent: all.filter((c) => c.priority === "Urgent" && c.status !== "Resolved").length,
      avg: (() => {
        const rated = all.filter((c) => c.rating);
        return rated.length ? (rated.reduce((s, c) => s + c.rating, 0) / rated.length).toFixed(1) : "—";
      })(),
    }),
    [all]
  );

  const update = async (id, patch, message) => {
    try {
      await apiSend(`/api/complaints/${id}`, patch, "PATCH");
      toast(message);
      setSelected(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const remove = async () => {
    if (!confirming) return;
    try {
      await apiSend(`/api/complaints/${confirming.id}`, {}, "DELETE");
      toast(`Complaint ${confirming.id} deleted`);
      setConfirming(null);
      setSelected(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
      setConfirming(null);
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Operations"
        title={role.key === "maintenance" ? "My assigned tasks" : "Complaints"}
        description={
          memberScope
            ? "Track the issues you have raised and follow their resolution."
            : assigneeScope
            ? "Work orders assigned to the maintenance team, with deadlines and progress."
            : "Resident complaints across the society — triage, assign and resolve within SLA."
        }
      >
        <Button variant="outline" icon="chart" onClick={() => toast("Complaint report queued for export")}>Export report</Button>
        {role.key !== "security" && (
          <Button icon="plus" onClick={() => setCreating(true)}>Raise complaint</Button>
        )}
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Open complaints" value={summary.open} tone="amber" icon="alert" sub={`${summary.urgent} marked urgent`} />
        <StatCard label="Resolved" value={summary.resolved} tone="green" icon="check" sub="Closed with resident sign-off" />
        <StatCard label="Escalated" value={summary.escalated} tone="violet" icon="arrowUpRight" sub="Needs committee attention" />
        <StatCard label="Satisfaction" value={summary.avg} tone="blue" icon="sparkles" sub="Average resident rating" />
      </div>

      <Card bodyClass="flush">
        <div className="toolbar toolbar-wrap">
          <Tabs
            value={tab}
            onChange={setTab}
            items={TABS.map((t) => ({
              key: t,
              label: t,
              count: all.filter((c) => (t === "All" ? true : t === "Open" ? c.status !== "Resolved" : c.status === t)).length,
            }))}
          />
          <div className="toolbar-right">
            <div className="search-field search-sm">
              <Icon name="search" size={15} />
              <input placeholder="Search complaint, resident or unit" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="All">All priorities</option>
              <option>Urgent</option>
              <option>High</option>
              <option>Medium</option>
              <option>Low</option>
            </Select>
          </div>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={7} /></div>
        ) : !rows.length ? (
          <EmptyState icon="check" title="No complaints here" description="Nothing matches this filter — the queue is clear." />
        ) : (
          <div className="table-wrap">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>Complaint</th>
                  <th>Resident</th>
                  <th>Category</th>
                  <th>Priority</th>
                  <th>Assigned to</th>
                  <th>Due</th>
                  <th>Status</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {rows.map((c) => (
                  <tr key={c.id} onClick={() => setSelected(c)}>
                    <td>
                      <strong>{c.title}</strong>
                      <div className="cell-sub mono">{c.id}</div>
                    </td>
                    <td>
                      <div className="cell-person">
                        <Avatar name={c.memberName} size={32} />
                        <div>
                          <strong>{c.memberName}</strong>
                          <span>{c.unit}</span>
                        </div>
                      </div>
                    </td>
                    <td><span className="method">{c.category}</span></td>
                    <td><Badge tone={PRIORITY_TONE[c.priority]} dot>{c.priority}</Badge></td>
                    <td className={c.assignedTo ? "" : "muted"}>{c.assignedTo || "Unassigned"}</td>
                    <td className={c.status !== "Resolved" && c.dueDate < "2026-10-21" ? "warning-text" : "muted"}>
                      {fmtDate(c.dueDate, { day: "numeric", month: "short" })}
                    </td>
                    <td><Badge tone={STATUS_TONE[c.status]} dot>{c.status}</Badge></td>
                    <td className="right" onClick={(e) => e.stopPropagation()}>
                      <div className="row-actions">
                        {canManage && (
                          <Button
                            size="sm"
                            variant="danger"
                            onClick={() => setConfirming(c)}
                          >
                            Delete record
                          </Button>
                        )}
                        <Icon name="chevronRight" size={15} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {creating && (
        <RaiseComplaintModal
          role={role}
          onClose={() => setCreating(false)}
          onCreated={() => {
            setCreating(false);
            reload(true);
            toast("Complaint registered — the society office has been notified");
          }}
        />
      )}

      {selected && (
        <ComplaintModal
          complaint={selected}
          role={role}
          onClose={() => setSelected(null)}
          onUpdate={update}
          onDelete={() => setConfirming(selected)}
        />
      )}

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Delete record"
        subtitle={confirming?.id}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="danger" onClick={remove}>Delete record</Button>
          </>
        }
      >
        <p className="confirm-copy">
          Permanently delete <strong>{confirming?.title}</strong> ({confirming?.id}) raised by {confirming?.memberName}? This cannot be undone.
        </p>
      </Modal>
    </div>
  );
}

function RaiseComplaintModal({ role, onClose, onCreated }) {
  const toast = useToast();
  const { data } = useFetch("/api/members");
  const members = data?.members || [];
  const [form, setForm] = useState({
    memberId: role.memberId || "",
    category: "Plumbing",
    priority: "Medium",
    title: "",
    description: "",
  });
  const [saving, setSaving] = useState(false);
  const [photos, setPhotos] = useState([]);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));
  const current = members.find((m) => m.id === form.memberId);

  const pickPhotos = async (e) => {
    const files = Array.from(e.target.files || []);
    e.target.value = "";
    if (!files.length) return;
    const images = files.filter((f) => f.type.startsWith("image/"));
    if (images.length !== files.length) toast("Only image files can be attached", "error");
    const room = Math.max(0, 4 - photos.length);
    if (images.length > room) toast("You can attach up to 4 photos", "error");
    try {
      const added = await Promise.all(images.slice(0, room).map(readFileAsDataUrl));
      setPhotos((list) => [...list, ...added]);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const removePhoto = (index) => setPhotos((list) => list.filter((_, i) => i !== index));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiSend("/api/complaints", { ...form, photos: photos.length ? photos : undefined });
      onCreated();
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
      title="Raise a complaint"
      subtitle="The society office assigns a team and tracks it to closure."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon="send" onClick={submit} disabled={saving || !form.title}>
            {saving ? "Submitting…" : "Submit complaint"}
          </Button>
        </>
      }
    >
      <form className="form-grid" onSubmit={submit}>
        {!role.memberId && (
          <Field label="Resident" className="span-2">
            <Select value={form.memberId} onChange={set("memberId")} required>
              <option value="">Select a resident</option>
              {members.map((m) => (
                <option key={m.id} value={m.id}>{m.name} — {m.unit}</option>
              ))}
            </Select>
          </Field>
        )}
        {role.memberId && current && (
          <div className="info-box span-2">
            <Icon name="home" size={16} />
            <p><strong>{current.name}</strong> · {current.unit} · {current.email}</p>
          </div>
        )}
        <Field label="Category">
          <Select value={form.category} onChange={set("category")}>
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Priority">
          <Select value={form.priority} onChange={set("priority")}>
            {["Low", "Medium", "High", "Urgent"].map((p) => <option key={p}>{p}</option>)}
          </Select>
        </Field>
        <Field label="Title" className="span-2">
          <Input required placeholder="e.g. Water leakage in bathroom" value={form.title} onChange={set("title")} />
        </Field>
        <Field label="Describe the issue" className="span-2">
          <textarea className="input textarea" rows="4" placeholder="Add details that will help the team respond faster" value={form.description} onChange={set("description")} />
        </Field>
        <Field label="Photos (up to 4)" className="span-2">
          <input type="file" className="input" accept="image/*" multiple onChange={pickPhotos} />
          {photos.length > 0 && (
            <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginTop: 10 }}>
              {photos.map((p, i) => (
                <div key={`${p.name}-${i}`} style={{ position: "relative" }}>
                  <img
                    src={p.dataUrl}
                    alt={p.name}
                    style={{ width: 72, height: 72, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }}
                  />
                  <button
                    type="button"
                    onClick={() => removePhoto(i)}
                    title="Remove photo"
                    style={{ position: "absolute", top: -6, right: -6, width: 22, height: 22, borderRadius: "50%", border: "none", cursor: "pointer", background: "#c0392b", color: "#fff", lineHeight: 1 }}
                  >
                    ×
                  </button>
                </div>
              ))}
            </div>
          )}
        </Field>
      </form>
    </Modal>
  );
}

function ComplaintModal({ complaint, role, onClose, onUpdate, onDelete }) {
  const [assignee, setAssignee] = useState(complaint.assignedTo || "");
  const [rating, setRating] = useState(complaint.rating || 0);
  const canManage = ["admin", "chairman"].includes(role.key);
  const canProgress = canManage || role.key === "maintenance";
  const isResident = Boolean(role.memberId);

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={complaint.title}
      subtitle={`${complaint.id} · raised ${fmtDate(complaint.createdAt)} by ${complaint.memberName} (${complaint.unit})`}
      footer={
        <>
          {canManage && (
            <Button variant="danger" onClick={onDelete}>Delete record</Button>
          )}
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </>
      }
    >
      <div className="complaint-badges">
        <Badge tone={STATUS_TONE[complaint.status]} dot>{complaint.status}</Badge>
        <Badge tone={PRIORITY_TONE[complaint.priority]} dot>{complaint.priority} priority</Badge>
        <Badge>{complaint.category}</Badge>
      </div>

      <p className="complaint-desc">{complaint.description || "No additional details were provided."}</p>

      {Array.isArray(complaint.photos) && complaint.photos.length > 0 && (
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap", margin: "12px 0" }}>
          {complaint.photos.map((p, i) => (
            <a key={`${p.url}-${i}`} href={p.url} target="_blank" rel="noreferrer">
              <img
                src={p.url}
                alt={p.name || `Complaint photo ${i + 1}`}
                style={{ width: 96, height: 96, objectFit: "cover", borderRadius: 8, border: "1px solid var(--line)" }}
              />
            </a>
          ))}
        </div>
      )}

      <div className="complaint-meta">
        <div><span>Assigned to</span><strong>{complaint.assignedTo || "Not assigned"}</strong></div>
        <div><span>Due by</span><strong>{fmtDate(complaint.dueDate)}</strong></div>
        <div><span>Resolved on</span><strong>{complaint.resolvedAt ? fmtDate(complaint.resolvedAt) : "—"}</strong></div>
        <div><span>Resident rating</span><strong>{complaint.rating ? `${complaint.rating} / 5` : "Not rated"}</strong></div>
      </div>

      {canManage && complaint.status !== "Resolved" && (
        <div className="action-panel">
          <h4>Assign & update</h4>
          <div className="action-row">
            <Select value={assignee} onChange={(e) => setAssignee(e.target.value)}>
              <option value="">Unassigned</option>
              {ASSIGNEES.map((a) => <option key={a}>{a}</option>)}
            </Select>
            <Button size="sm" variant="outline" icon="check" onClick={() => onUpdate(complaint.id, { assignedTo: assignee }, `Assigned to ${assignee || "nobody"}`)}>
              Save assignment
            </Button>
          </div>
        </div>
      )}

      {canProgress && complaint.status !== "Resolved" && (
        <div className="status-actions">
          {complaint.status === "Open" && (
            <Button variant="outline" icon="clock" onClick={() => onUpdate(complaint.id, { status: "In Progress" }, "Work started on this complaint")}>
              Start work
            </Button>
          )}
          {complaint.status !== "Escalated" && (
            <Button variant="outline" icon="arrowUpRight" onClick={() => onUpdate(complaint.id, { status: "Escalated" }, "Complaint escalated to the committee")}>
              Escalate
            </Button>
          )}
          <Button icon="check" onClick={() => onUpdate(complaint.id, { status: "Resolved" }, "Complaint marked as resolved")}>
            Mark resolved
          </Button>
        </div>
      )}

      {isResident && complaint.status === "Resolved" && (
        <div className="action-panel">
          <h4>Rate the resolution</h4>
          <div className="rating-row">
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                className={`star ${n <= rating ? "on" : ""}`}
                onClick={() => setRating(n)}
                aria-label={`${n} star`}
              >★</button>
            ))}
            <Button size="sm" variant="outline" onClick={() => onUpdate(complaint.id, { rating }, "Thanks for your feedback")}>
              Submit rating
            </Button>
          </div>
        </div>
      )}
    </Modal>
  );
}
