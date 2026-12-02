import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { fmtDate, inr, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, StatCard, Tabs, useToast,
} from "../components/UI";

const TONE = { Allotted: "green", Vacant: "blue", Visitor: "gray" };
const ALLOTMENT_TYPES = [
  ["permanent", "Permanent"],
  ["temporary", "Temporary"],
  ["guest", "Guest"],
];

const emptyAssign = {
  slotId: "",
  unit: "",
  allotmentType: "permanent",
  monthlyCharge: "",
  vehicleMode: "later",
  vehicleCategory: "Car",
  vehicleNumber: "",
  vehicleModel: "",
  notes: "",
};

const emptySlot = { code: "", type: "Car", floor: "" };

const emptyEdit = {
  code: "",
  type: "Car",
  floor: "",
  vehicleCategory: "Car",
  allotmentType: "permanent",
  monthlyCharge: "",
  vehicleNumber: "",
  vehicleModel: "",
  notes: "",
};

export default function Parking() {
  const { role } = useRole();
  const toast = useToast();
  const [tab, setTab] = useState("All");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(null);
  const [assigning, setAssigning] = useState(false);
  const [adding, setAdding] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(emptyAssign);
  const [slotForm, setSlotForm] = useState(emptySlot);
  const [editForm, setEditForm] = useState(emptyEdit);
  const { data, loading, reload } = useFetch("/api/parking");
  const { data: memberData } = useFetch("/api/members");

  const slots = data?.slots || [];
  const summary = data?.summary || { total: 0, allotted: 0, vacant: 0, visitor: 0, occupancy: 0, monthly: 0, residents: 0 };
  const canManage = ["admin", "chairman"].includes(role.key);
  const members = memberData?.members || [];
  const mySlot = role.memberId ? slots.find((s) => s.memberId === role.memberId) : null;

  const vacantSlots = slots.filter((slot) => slot.status === "Vacant");

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return slots.filter((slot) => {
      const matchTab = tab === "All" || slot.status === tab;
      const matchSearch =
        !search ||
        `${slot.code} ${slot.memberName || ""} ${slot.unit || ""} ${slot.vehicle?.number || ""} ${slot.floor || ""}`
          .toLowerCase()
          .includes(search);
      return matchTab && matchSearch;
    });
  }, [slots, tab, query]);

  const openAssign = (slot) => {
    setSelected(null);
    setForm({
      ...emptyAssign,
      slotId: slot?.id || "",
      monthlyCharge: slot?.vehicleCategory === "Two-wheeler" ? "150" : "400",
      vehicleCategory: slot?.vehicleCategory || "Car",
    });
    setAssigning(true);
  };

  const openAdd = () => {
    setSlotForm(emptySlot);
    setAdding(true);
  };

  const openEdit = (slot) => {
    setSelected(null);
    setEditForm({
      code: slot.code,
      type: slot.vehicleCategory || "Car",
      floor: slot.floor || "",
      vehicleCategory: slot.vehicleCategory || "Car",
      allotmentType: slot.allotmentType || "permanent",
      monthlyCharge: String(slot.monthlyCharge ?? ""),
      vehicleNumber: slot.vehicle?.number || "",
      vehicleModel: slot.vehicle?.model || "",
      notes: slot.notes || "",
    });
    setEditing(slot);
  };

  const saveEdit = async (event) => {
    event.preventDefault();
    if (!editForm.code.trim()) return toast("Slot number is required", "error");
    const isAllotted = editing?.status === "Allotted";
    try {
      await apiSend(
        `/api/parking/${editing.id}`,
        {
          code: editForm.code,
          floor: editForm.floor,
          vehicleCategory: editForm.vehicleCategory,
          allotmentType: isAllotted ? editForm.allotmentType : undefined,
          monthlyCharge: editForm.monthlyCharge === "" ? 0 : Number(editForm.monthlyCharge),
          vehicleNumber: editForm.vehicleNumber,
          vehicleModel: editForm.vehicleModel,
          notes: editForm.notes,
        },
        "PATCH"
      );
      toast(`Slot ${editForm.code.toUpperCase()} updated`);
      setEditing(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const assign = async (event) => {
    event.preventDefault();
    if (!form.slotId) return toast("Select a free slot", "error");
    if (!form.unit) return toast("Select a unit", "error");
    try {
      await apiSend(`/api/parking/${form.slotId}/assign`, {
        unit: form.unit,
        allotmentType: form.allotmentType,
        monthlyCharge: form.monthlyCharge === "" ? undefined : Number(form.monthlyCharge),
        vehicleCategory: form.vehicleCategory,
        vehicleType: form.vehicleCategory,
        vehicleNumber: form.vehicleMode === "vehicle" ? form.vehicleNumber : "",
        vehicleModel: form.vehicleMode === "vehicle" ? form.vehicleModel : "",
        notes: form.notes,
      });
      toast("Slot allotted");
      setAssigning(false);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const addSlot = async (event) => {
    event.preventDefault();
    if (!slotForm.code.trim()) return toast("Slot number is required", "error");
    try {
      const slot = await apiSend("/api/parking", slotForm);
      toast(`Slot ${slot.code} added`);
      setAdding(false);
      setSlotForm(emptySlot);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const release = async (slot) => {
    try {
      await apiSend(`/api/parking/${slot.id}/release`, {}, "POST");
      toast(`Slot ${slot.code} released`);
      setSelected(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const removeSlot = async (slot) => {
    try {
      await apiSend(`/api/parking/${slot.id}`, {}, "DELETE");
      toast(`Slot ${slot.code} deleted`);
      setSelected(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Parking & vehicles"
        title="Parking allocation"
        description="Covered and open slots across all wings — allotments, visitor bays and monthly parking income."
      >
        {canManage ? (
          <>
            <Button variant="outline" icon="plus" onClick={openAdd}>
              Add parking slot
            </Button>
            <Button icon="check" onClick={() => openAssign(null)} disabled={!vacantSlots.length}>
              Assign slot
            </Button>
          </>
        ) : (
          <Button variant="outline" icon="download" onClick={() => toast("Parking register exported")}>
            Export register
          </Button>
        )}
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Total slots" value={summary.total} tone="blue" icon="building" sub={`${summary.visitor} visitor bays`} />
        <StatCard label="Allotted" value={summary.allotted} tone="green" icon="check" sub={`${summary.residents} car owners`} />
        <StatCard label="Occupancy" value={`${summary.occupancy}%`} tone="violet" icon="chart" sub={`${summary.vacant} slots available`} />
        <StatCard label="Monthly income" value={inr(summary.monthly)} tone="amber" icon="wallet" sub="Recurring parking charges" />
      </div>

      {mySlot && (
        <Card className="parking-mine">
          <div className="parking-mine-inner">
            <span className="parking-mine-icon"><Icon name="home" size={20} /></span>
            <div>
              <strong>Your slot {mySlot.code}</strong>
              <p>
                {mySlot.type} · {mySlot.vehicle?.model || "Vehicle not linked"} · {mySlot.vehicle?.number || mySlot.floor} · {inr(mySlot.monthlyCharge)}/month
              </p>
            </div>
            <Badge tone="green" dot>Allotted</Badge>
          </div>
        </Card>
      )}

      <Card
        title="Slot map"
        subtitle={canManage ? "Select a vacant slot to allot it, or an allotted slot to release it." : "Live parking layout for the society."}
        action={<span className="muted small">{filtered.length} of {slots.length} slots</span>}
      >
        <div className="toolbar toolbar-wrap">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { key: "All", label: "All", count: slots.length },
              { key: "Allotted", label: "Allotted", count: summary.allotted },
              { key: "Vacant", label: "Vacant", count: summary.vacant },
              { key: "Visitor", label: "Visitor", count: summary.visitor },
            ]}
          />
          <div className="input-icon">
            <Icon name="search" size={16} />
            <Input placeholder="Search slot, resident or vehicle" value={query} onChange={(e) => setQuery(e.target.value)} />
          </div>
        </div>

        {loading && !data ? (
          <LoadingBlock rows={5} />
        ) : !filtered.length ? (
          <EmptyState icon="search" title="No slots match" description="Try a different filter or search term." />
        ) : (
          <div className="parking-map">
            {filtered.map((slot) => (
              <button
                key={slot.id}
                type="button"
                className={`parking-slot slot-${slot.status.toLowerCase()} ${mySlot?.id === slot.id ? "is-mine" : ""}`}
                onClick={() => setSelected(slot)}
              >
                <span className="slot-code">{slot.code}</span>
                <Badge tone={TONE[slot.status]} dot>{slot.status}</Badge>
                {slot.status === "Allotted" ? (
                  <>
                    <strong>{slot.memberName}</strong>
                    <span className="slot-meta">{slot.unit} · {slot.vehicleCategory === "Two-wheeler" ? "Bike" : "Car"} · {slot.floor}</span>
                    <span className="slot-plate mono">{slot.vehicle?.number || "No vehicle"}</span>
                  </>
                ) : (
                  <span className="slot-meta">
                    {slot.status === "Visitor" ? "Short-stay bay" : `${slot.type} · ${slot.vehicleCategory === "Two-wheeler" ? "Bike" : "Car"} · ${slot.floor}`}
                  </span>
                )}
              </button>
            ))}
          </div>
        )}

        <div className="parking-legend">
          <span><i className="legend-dot dot-green" /> Allotted</span>
          <span><i className="legend-dot dot-blue" /> Vacant</span>
          <span><i className="legend-dot dot-gray" /> Visitor</span>
          <span className="muted">Visitor bays are managed by the gate desk.</span>
        </div>
      </Card>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `Slot ${selected.code}` : "Slot"}
        subtitle={selected ? `${selected.wing === "Visitor" ? "Visitor parking" : `${selected.wing} Wing`} · ${selected.type} · ${selected.floor}` : ""}
        footer={
          selected && (
            <>
              <Button variant="ghost" onClick={() => setSelected(null)}>Close</Button>
              {canManage && selected.status !== "Visitor" && (
                <Button variant="outline" icon="settings" onClick={() => openEdit(selected)}>Edit slot</Button>
              )}
              {canManage && selected.status === "Vacant" && (
                <>
                  <Button variant="danger" onClick={() => removeSlot(selected)}>Delete slot</Button>
                  <Button icon="plus" onClick={() => openAssign(selected)}>Assign slot</Button>
                </>
              )}
              {canManage && selected.status === "Allotted" && (
                <Button variant="danger" onClick={() => release(selected)}>Release slot</Button>
              )}
            </>
          )
        }
      >
        {selected && (
          <div className="detail-list">
            <div><span>Status</span><Badge tone={TONE[selected.status]} dot>{selected.status}</Badge></div>
            <div><span>Coverage</span><strong>{selected.type}</strong></div>
            <div><span>Vehicle type</span><strong>{selected.vehicleCategory === "Two-wheeler" ? "Two-wheeler" : "Car"}</strong></div>
            <div><span>Floor / level</span><strong>{selected.floor}</strong></div>
            {selected.memberId && <div><span>Resident</span><strong>{selected.memberName} · {selected.unit}</strong></div>}
            {selected.allotmentType && <div><span>Allotment type</span><strong className="cap">{selected.allotmentType}</strong></div>}
            {selected.vehicle && <div><span>Vehicle</span><strong>{selected.vehicle.model}</strong><span className="mono">{selected.vehicle.number}</span></div>}
            {selected.status === "Allotted" && !selected.vehicle && <div><span>Vehicle</span><span className="muted">Not linked yet</span></div>}
            {selected.monthlyCharge ? <div><span>Monthly charge</span><strong>{inr(selected.monthlyCharge)}</strong></div> : null}
            {selected.since && <div><span>Allotted since</span><strong>{fmtDate(selected.since)}</strong></div>}
            {selected.notes && <div><span>Notes</span><span className="muted">{selected.notes}</span></div>}
            {selected.status === "Visitor" && <div><span>Usage</span><span className="muted">Short-stay visitor bay, no monthly charge.</span></div>}
          </div>
        )}
      </Modal>

      <Modal
        open={adding}
        onClose={() => setAdding(false)}
        title="Add parking slot"
        subtitle="Create a new parking slot for this society."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAdding(false)}>Cancel</Button>
            <Button type="submit" form="parking-add">Add slot</Button>
          </>
        }
      >
        <form id="parking-add" className="form-grid" onSubmit={addSlot}>
          <Field label="Slot number" hint="Use the format shown on the physical board.">
            <Input
              placeholder="e.g. A-101"
              value={slotForm.code}
              onChange={(e) => setSlotForm({ ...slotForm, code: e.target.value })}
              autoFocus
            />
          </Field>
          <Field label="Vehicle type">
            <Select value={slotForm.type} onChange={(e) => setSlotForm({ ...slotForm, type: e.target.value })}>
              <option>Car</option>
              <option>Two-wheeler</option>
            </Select>
          </Field>
          <Field label="Floor / level" className="span-2">
            <Input
              placeholder="e.g. B1, Ground"
              value={slotForm.floor}
              onChange={(e) => setSlotForm({ ...slotForm, floor: e.target.value })}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={assigning}
        onClose={() => setAssigning(false)}
        title="Assign parking slot"
        subtitle="Allot a free slot to a flat. Everyone in the flat sees it in the app; the vehicle can be linked now or later."
        footer={
          <>
            <Button variant="ghost" onClick={() => setAssigning(false)}>Cancel</Button>
            <Button type="submit" form="parking-assign">Assign slot</Button>
          </>
        }
      >
        <form id="parking-assign" className="form-grid" onSubmit={assign}>
          <Field label="Slot" className="span-2">
            <Select value={form.slotId} onChange={(e) => setForm({ ...form, slotId: e.target.value })} required>
              <option value="">Select a free slot...</option>
              {vacantSlots.map((slot) => (
                <option key={slot.id} value={slot.id}>
                  {slot.code} ({slot.vehicleCategory === "Two-wheeler" ? "bike" : "car"} · {slot.floor})
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Unit" className="span-2">
            <Select value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} required>
              <option value="">Select a unit...</option>
              {members.map((m) => (
                <option key={m.id} value={m.unit}>
                  {m.unit} · {m.name} · {m.type}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Allotment type">
            <Select value={form.allotmentType} onChange={(e) => setForm({ ...form, allotmentType: e.target.value })}>
              {ALLOTMENT_TYPES.map(([value, label]) => (
                <option key={value} value={value}>{label}</option>
              ))}
            </Select>
          </Field>
          <Field label="Monthly charge">
            <Input
              type="number"
              min="0"
              placeholder="0"
              value={form.monthlyCharge}
              onChange={(e) => setForm({ ...form, monthlyCharge: e.target.value })}
            />
          </Field>
          <Field label="Vehicle (optional)" className="span-2">
            <Select
              value={form.vehicleMode}
              onChange={(e) => setForm({ ...form, vehicleMode: e.target.value })}
            >
              <option value="later">Link later</option>
              <option value="vehicle">Add vehicle details</option>
            </Select>
          </Field>
          {form.vehicleMode === "vehicle" && (
            <>
              <Field label="Vehicle type">
                <Select value={form.vehicleCategory} onChange={(e) => setForm({ ...form, vehicleCategory: e.target.value })}>
                  <option>Car</option>
                  <option>Two-wheeler</option>
                </Select>
              </Field>
              <Field label="Registration number">
                <Input
                  placeholder="MH 12 AB 1234"
                  value={form.vehicleNumber}
                  onChange={(e) => setForm({ ...form, vehicleNumber: e.target.value })}
                />
              </Field>
              <Field label="Make and model" className="span-2">
                <Input
                  placeholder="Hyundai Creta"
                  value={form.vehicleModel}
                  onChange={(e) => setForm({ ...form, vehicleModel: e.target.value })}
                />
              </Field>
            </>
          )}
          <Field label="Notes (optional)" className="span-2">
            <Input
              placeholder="Any additional notes..."
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
            />
          </Field>
        </form>
      </Modal>

      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing ? `Edit slot ${editing.code}` : "Edit slot"}
        subtitle="Update the slot number, level and vehicle details. Assigned residents stay linked."
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button type="submit" form="parking-edit">Save changes</Button>
          </>
        }
      >
        <form id="parking-edit" className="form-grid" onSubmit={saveEdit}>
          <Field label="Slot number">
            <Input value={editForm.code} onChange={(e) => setEditForm({ ...editForm, code: e.target.value })} autoFocus />
          </Field>
          <Field label="Vehicle type">
            <Select value={editForm.vehicleCategory} onChange={(e) => setEditForm({ ...editForm, vehicleCategory: e.target.value })}>
              <option>Car</option>
              <option>Two-wheeler</option>
            </Select>
          </Field>
          <Field label="Floor / level">
            <Input placeholder="e.g. B1, Ground" value={editForm.floor} onChange={(e) => setEditForm({ ...editForm, floor: e.target.value })} />
          </Field>
          {editing?.status === "Allotted" ? (
            <>
              <Field label="Allotment type">
                <Select value={editForm.allotmentType} onChange={(e) => setEditForm({ ...editForm, allotmentType: e.target.value })}>
                  {ALLOTMENT_TYPES.map(([value, label]) => (
                    <option key={value} value={value}>{label}</option>
                  ))}
                </Select>
              </Field>
              <Field label="Monthly charge">
                <Input
                  type="number"
                  min="0"
                  placeholder="0"
                  value={editForm.monthlyCharge}
                  onChange={(e) => setEditForm({ ...editForm, monthlyCharge: e.target.value })}
                />
              </Field>
              <Field label="Registration number">
                <Input
                  placeholder="MH 12 AB 1234"
                  value={editForm.vehicleNumber}
                  onChange={(e) => setEditForm({ ...editForm, vehicleNumber: e.target.value })}
                />
              </Field>
              <Field label="Make and model" className="span-2">
                <Input
                  placeholder="Hyundai Creta"
                  value={editForm.vehicleModel}
                  onChange={(e) => setEditForm({ ...editForm, vehicleModel: e.target.value })}
                />
              </Field>
            </>
          ) : (
            <Field label="Monthly charge" hint="Applies once the slot is assigned.">
              <Input
                type="number"
                min="0"
                placeholder="0"
                value={editForm.monthlyCharge}
                onChange={(e) => setEditForm({ ...editForm, monthlyCharge: e.target.value })}
              />
            </Field>
          )}
          <Field label="Notes (optional)" className="span-2">
            <Input
              placeholder="Any additional notes..."
              value={editForm.notes}
              onChange={(e) => setEditForm({ ...editForm, notes: e.target.value })}
            />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
