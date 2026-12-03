import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { fmtDate, inr, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, StatCard, Tabs, useToast,
} from "../components/UI";

const SLOTS = [
  "6:00 am – 8:00 am", "8:00 am – 10:00 am", "10:00 am – 12:00 pm",
  "12:00 pm – 2:00 pm", "2:00 pm – 4:00 pm", "4:00 pm – 6:00 pm",
  "6:00 pm – 8:00 pm", "8:00 pm – 10:00 pm", "Overnight",
];

const BOOKING_TONE = { Confirmed: "green", Pending: "amber", Completed: "blue", Cancelled: "gray" };

export default function Amenities() {
  const { role } = useRole();
  const toast = useToast();
  const [tab, setTab] = useState("Upcoming");
  const [bookingFor, setBookingFor] = useState(null);
  const { data, loading, reload } = useFetch("/api/amenities");

  const amenities = data?.amenities || [];
  const allBookings = data?.bookings || [];
  const bookings = role.memberId ? allBookings.filter((b) => b.memberId === role.memberId) : allBookings;
  const canManage = ["admin", "chairman"].includes(role.key);
  const today = "2026-10-23";
  const summary = role.memberId
    ? {
        total: bookings.length,
        confirmed: bookings.filter((b) => b.status === "Confirmed").length,
        pending: bookings.filter((b) => b.status === "Pending").length,
        revenue: bookings.filter((b) => b.status !== "Cancelled").reduce((s, b) => s + b.amount, 0),
      }
    : data?.summary || { total: 0, confirmed: 0, pending: 0, revenue: 0 };
  const upcomingCount = (amenityId) =>
    bookings.filter((b) => b.amenityId === amenityId && b.status === "Confirmed" && b.date >= today).length;

  const rows = useMemo(() => {
    if (tab === "Upcoming") return bookings.filter((b) => b.date >= today && b.status !== "Cancelled");
    if (tab === "Past") return bookings.filter((b) => b.date < today || b.status === "Completed");
    if (tab === "Pending") return bookings.filter((b) => b.status === "Pending");
    return bookings;
  }, [bookings, tab]);

  const updateBooking = async (booking, status) => {
    try {
      await apiSend(`/api/bookings/${booking.id}`, { status }, "PATCH");
      toast(`Booking ${status.toLowerCase()} — ${booking.amenityName}`);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Community living"
        title="Amenities & bookings"
        description="Clubhouse, hall, pool and guest suite — availability, charges and resident bookings in one place."
      >
        <Button icon="calendar" onClick={() => setBookingFor(amenities.find((a) => a.status === "Available") || amenities[0])}>
          Book an amenity
        </Button>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label={role.memberId ? "My bookings" : "Total bookings"} value={summary.total} tone="blue" icon="calendar" sub="All time" />
        <StatCard label="Confirmed" value={summary.confirmed} tone="green" icon="check" sub="Approved and scheduled" />
        <StatCard label="Pending payment" value={summary.pending} tone="amber" icon="clock" sub="Awaiting confirmation" />
        <StatCard label={role.memberId ? "Booking spend" : "Booking revenue"} value={inr(summary.revenue)} tone="violet" icon="wallet" sub="Excluding cancelled" />
      </div>

      {loading && !data ? (
        <Card><LoadingBlock rows={4} /></Card>
      ) : (
        <div className="amenity-grid">
          {amenities.map((a) => (
            <article key={a.id} className={`amenity-card ${a.status !== "Available" ? "is-closed" : ""}`}>
              <div className="amenity-top">
                <span className="amenity-icon"><Icon name={a.icon || "sparkles"} size={20} /></span>
                <Badge tone={a.status === "Available" ? "green" : "amber"} dot>{a.status}</Badge>
              </div>
              <h3>{a.name}</h3>
              <p>{a.description}</p>
              <div className="amenity-meta">
                <span><Icon name="users" size={14} /> Up to {a.capacity}</span>
                <span><Icon name="clock" size={14} /> {a.hours}</span>
              </div>
              <div className="amenity-foot">
                <div>
                  <strong>{a.charge ? inr(a.charge) : "Free"}</strong>
                  <span>{a.deposit ? `+ ${inr(a.deposit)} deposit` : "No deposit"}</span>
                </div>
                <div className="amenity-stats">
                  <span>{upcomingCount(a.id)} upcoming</span>
                  <Button
                    size="sm"
                    variant={a.status === "Available" ? "subtle" : "ghost"}
                    disabled={a.status !== "Available"}
                    onClick={() => setBookingFor(a)}
                  >
                    Book
                  </Button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      <Card title={role.memberId ? "My bookings" : "Booking register"} subtitle={role.memberId ? "Your amenity reservations and their status." : "Approve pending requests and track amenity usage."} bodyClass="flush">
        <div className="toolbar toolbar-wrap card-toolbar">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { key: "Upcoming", label: "Upcoming", count: bookings.filter((b) => b.date >= today && b.status !== "Cancelled").length },
              { key: "Pending", label: "Pending", count: summary.pending },
              { key: "Past", label: "Past", count: bookings.filter((b) => b.date < today || b.status === "Completed").length },
              { key: "All", label: "All", count: bookings.length },
            ]}
          />
          <Button variant="outline" size="sm" icon="plus" onClick={() => setBookingFor(amenities.find((a) => a.status === "Available") || amenities[0])}>
            New booking
          </Button>
        </div>

        {!rows.length ? (
          <EmptyState icon="calendar" title="No bookings here" description="Bookings for this view will appear here." />
        ) : (
          <div className="table-wrap">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>Booking</th>
                  <th>Resident</th>
                  <th>Date & slot</th>
                  <th>Guests</th>
                  <th className="right">Amount</th>
                  <th>Status</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id}>
                    <td>
                      <strong>{b.amenityName}</strong>
                      <div className="cell-sub mono">{b.id}</div>
                    </td>
                    <td>
                      <strong>{b.memberName}</strong>
                      <div className="cell-sub mono">{b.unit}</div>
                    </td>
                    <td>
                      <strong>{fmtDate(b.date)}</strong>
                      <div className="cell-sub">{b.slot}</div>
                    </td>
                    <td>{b.guests}</td>
                    <td className="right mono">{b.amount ? inr(b.amount) : "Free"}</td>
                    <td><Badge tone={BOOKING_TONE[b.status]} dot>{b.status}</Badge></td>
                    <td className="right">
                      <div className="row-actions">
                        {b.status === "Pending" && canManage && (
                          <Button size="sm" variant="subtle" icon="check" onClick={() => updateBooking(b, "Confirmed")}>Confirm</Button>
                        )}
                        {["Pending", "Confirmed"].includes(b.status) && (canManage || b.memberId === role.memberId) && (
                          <Button size="sm" variant="ghost" onClick={() => updateBooking(b, "Cancelled")}>Cancel</Button>
                        )}
                        {["Completed", "Cancelled"].includes(b.status) && <span className="muted small">Closed</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      {bookingFor && (
        <BookingModal
          amenity={bookingFor}
          role={role}
          onClose={() => setBookingFor(null)}
          onDone={() => {
            toast("Booking request recorded");
            setBookingFor(null);
            reload(true);
          }}
        />
      )}
    </div>
  );
}

function BookingModal({ amenity, role, onClose, onDone }) {
  const toast = useToast();
  const { data } = useFetch("/api/members");
  const members = data?.members || [];
  const selfMember = role.memberId;
  const [form, setForm] = useState({
    amenityId: amenity.id,
    memberId: selfMember || "",
    date: "",
    slot: SLOTS[0],
    guests: 1,
  });
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async () => {
    setSaving(true);
    try {
      const booking = await apiSend("/api/bookings", form);
      onDone(booking);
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
      title={`Book ${amenity.name}`}
      subtitle={`${amenity.charge ? `${inr(amenity.charge)} per booking` : "Free for residents"} · ${amenity.hours}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon="calendar" onClick={submit} disabled={saving || !form.memberId || !form.date}>
            {saving ? "Booking…" : "Request booking"}
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Amenity" className="span-2">
          <Select value={form.amenityId} onChange={set("amenityId")}>
            {[amenity].map((a) => <option key={a.id} value={a.id}>{a.name} — {a.charge ? inr(a.charge) : "Free"}</option>)}
          </Select>
        </Field>
        {selfMember ? (
          <div className="info-box span-2">
            <Icon name="users" size={16} />
            <p>Booking for <strong>{role.person}</strong> ({selfMember}). Charges are added to your next maintenance invoice.</p>
          </div>
        ) : (
          <Field label="Resident" className="span-2">
            <Select value={form.memberId} onChange={set("memberId")}>
              <option value="">Select resident</option>
              {members.map((m) => <option key={m.id} value={m.id}>{m.unit} — {m.name}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Date">
          <Input type="date" value={form.date} onChange={set("date")} min="2026-10-23" />
        </Field>
        <Field label="Time slot">
          <Select value={form.slot} onChange={set("slot")}>
            {SLOTS.map((s) => <option key={s}>{s}</option>)}
          </Select>
        </Field>
        <Field label="Guests" hint={`Capacity ${amenity.capacity} people`}>
          <Input type="number" min="1" max={amenity.capacity} value={form.guests} onChange={set("guests")} />
        </Field>
        <div className="booking-summary">
          <span>Payable now</span>
          <strong>{amenity.charge ? inr(amenity.charge) : "Free"}</strong>
          {amenity.deposit > 0 && <small>Refundable deposit {inr(amenity.deposit)}</small>}
        </div>
      </div>
    </Modal>
  );
}
