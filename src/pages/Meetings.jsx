import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { fmtDate, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal, PageHeader,
  ProgressBar, Select, Tabs, useToast,
} from "../components/UI";

const TYPE_TONE = { AGM: "green", EGM: "amber", Committee: "blue", Event: "violet" };
const MEETING_TYPES = ["Committee", "AGM", "EGM", "Event"];
const VENUES = ["Community Hall", "Society Office", "Clubhouse", "Central Lawn", "Video conference"];
const TIMES = ["8:00 am", "9:00 am", "10:00 am", "11:00 am", "5:00 pm", "6:00 pm", "6:30 pm", "7:00 pm"];

export default function Meetings() {
  const toast = useToast();
  const { role } = useRole();
  const [tab, setTab] = useState("Upcoming");
  const [active, setActive] = useState(null);
  const [scheduling, setScheduling] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const { data, loading, reload } = useFetch("/api/meetings");

  const meetings = data?.meetings || [];
  const canManage = ["admin", "chairman"].includes(role.key);
  const next = meetings
    .filter((m) => m.status === "Scheduled")
    .sort((a, b) => (a.date > b.date ? 1 : -1))[0];

  const rows = useMemo(() => {
    if (tab === "Upcoming") return meetings.filter((m) => m.status === "Scheduled");
    if (tab === "Completed") return meetings.filter((m) => m.status === "Completed");
    if (tab === "Events") return meetings.filter((m) => m.type === "Event");
    return meetings;
  }, [meetings, tab]);

  const openEdit = (meeting, e) => {
    e?.stopPropagation();
    setActive(null);
    setEditing(meeting);
  };

  const openRemove = (meeting, e) => {
    e?.stopPropagation();
    setActive(null);
    setConfirming(meeting);
  };

  const removeMeeting = async () => {
    if (!confirming) return;
    setBusyId(confirming.id);
    try {
      await apiSend(`/api/meetings/${encodeURIComponent(confirming.id)}`, null, "DELETE");
      toast(`Removed ${confirming.title}`);
      setConfirming(null);
      if (active?.id === confirming.id) setActive(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Governance"
        title="Meetings & events"
        description="General body meetings, committee reviews and community events with agendas, minutes and attendance."
      >
        {canManage && (
          <Button icon="calendar" onClick={() => setScheduling(true)}>Schedule meeting</Button>
        )}
      </PageHeader>

      {loading && !data ? (
        <Card><LoadingBlock rows={5} /></Card>
      ) : (
        <>
          {next && (
            <article className="meeting-hero">
              <div className="meeting-date">
                <span>{new Date(`${next.date}T00:00:00`).toLocaleString("en-IN", { month: "short" })}</span>
                <strong>{new Date(`${next.date}T00:00:00`).getDate()}</strong>
                <small>{new Date(`${next.date}T00:00:00`).getFullYear()}</small>
              </div>
              <div className="meeting-hero-main">
                <div className="meeting-tags">
                  <Badge tone={TYPE_TONE[next.type]} dot>{next.type}</Badge>
                  <Badge>Next up</Badge>
                </div>
                <h2>{next.title}</h2>
                <p>{next.agenda}</p>
                <div className="meeting-hero-meta">
                  <span><Icon name="clock" size={14} /> {next.time}</span>
                  <span><Icon name="building" size={14} /> {next.venue}</span>
                  <span><Icon name="users" size={14} /> {next.totalMembers} members invited</span>
                </div>
              </div>
              <div className="meeting-hero-side">
                <Button variant="subtle" icon="calendar" onClick={() => toast("Added to your calendar")}>Add to calendar</Button>
                <Button variant="ghost" icon="eye" onClick={() => setActive(next)}>View agenda</Button>
                {canManage && (
                  <>
                    <Button variant="ghost" icon="edit" onClick={() => openEdit(next)}>Edit</Button>
                    <Button variant="ghost" icon="trash" onClick={() => openRemove(next)}>Remove</Button>
                  </>
                )}
              </div>
            </article>
          )}

          <Card bodyClass="flush">
            <div className="toolbar toolbar-wrap">
              <Tabs
                value={tab}
                onChange={setTab}
                items={[
                  { key: "Upcoming", label: "Upcoming", count: meetings.filter((m) => m.status === "Scheduled").length },
                  { key: "Completed", label: "Completed", count: meetings.filter((m) => m.status === "Completed").length },
                  { key: "Events", label: "Events", count: meetings.filter((m) => m.type === "Event").length },
                  { key: "All", label: "All", count: meetings.length },
                ]}
              />
            </div>

            {!rows.length ? (
              <EmptyState icon="calendar" title="Nothing scheduled" description="New meetings and events will appear here." />
            ) : (
              <div className="meeting-list">
                {rows.map((m) => {
                  const pct = m.totalMembers ? Math.round((m.attendance / m.totalMembers) * 100) : 0;
                  return (
                    <article key={m.id} className="meeting-row" onClick={() => setActive(m)}>
                      <div className="meeting-row-date">
                        <span>{new Date(`${m.date}T00:00:00`).toLocaleString("en-IN", { month: "short" })}</span>
                        <strong>{new Date(`${m.date}T00:00:00`).getDate()}</strong>
                      </div>
                      <div className="meeting-row-main">
                        <div className="meeting-row-top">
                          <h3>{m.title}</h3>
                          <Badge tone={TYPE_TONE[m.type]}>{m.type}</Badge>
                          <Badge tone={m.status === "Scheduled" ? "amber" : "green"} dot>{m.status}</Badge>
                        </div>
                        <p>{m.agenda}</p>
                        <div className="meeting-row-meta">
                          <span><Icon name="clock" size={13} /> {m.time}</span>
                          <span><Icon name="building" size={13} /> {m.venue}</span>
                          {m.status === "Completed" && (
                            <span><Icon name="users" size={13} /> {m.attendance} of {m.totalMembers} attended</span>
                          )}
                        </div>
                      </div>
                      <div className="meeting-row-side">
                        {m.status === "Completed" ? (
                          <>
                            <div className="attendance attendance-wide">
                              <ProgressBar value={pct} tone={pct >= 75 ? "green" : pct >= 50 ? "amber" : "red"} />
                              <span>{pct}%</span>
                            </div>
                            {m.minutes && (
                              <Button
                                size="sm" variant="ghost" icon="download"
                                onClick={(e) => { e.stopPropagation(); toast(`Downloaded ${m.minutes}`); }}
                              >
                                Minutes
                              </Button>
                            )}
                          </>
                        ) : (
                          <Button size="sm" variant="subtle" icon="eye" onClick={(e) => { e.stopPropagation(); setActive(m); }}>Details</Button>
                        )}
                        {canManage && (
                          <div className="meeting-row-actions">
                            <Button size="sm" variant="ghost" icon="edit" onClick={(e) => openEdit(m, e)} disabled={busyId === m.id}>
                              Edit
                            </Button>
                            <Button size="sm" variant="ghost" icon="trash" onClick={(e) => openRemove(m, e)} disabled={busyId === m.id}>
                              Remove
                            </Button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            )}
          </Card>
        </>
      )}

      {(scheduling || editing) && (
        <MeetingModal
          meeting={editing}
          onClose={() => {
            setScheduling(false);
            setEditing(null);
          }}
          onDone={(mode) => {
            toast(mode === "edit" ? "Meeting updated" : "Meeting scheduled — members will be notified");
            setScheduling(false);
            setEditing(null);
            reload(true);
          }}
        />
      )}

      {active && (
        <Modal
          open
          onClose={() => setActive(null)}
          size="lg"
          title={active.title}
          subtitle={`${active.type} · ${fmtDate(active.date)} at ${active.time} · ${active.venue}`}
          footer={
            <>
              {active.minutes && (
                <Button variant="outline" icon="download" onClick={() => toast(`Downloaded ${active.minutes}`)}>Minutes</Button>
              )}
              {canManage && (
                <>
                  <Button variant="ghost" icon="edit" onClick={() => openEdit(active)}>Edit</Button>
                  <Button variant="ghost" icon="trash" onClick={() => openRemove(active)}>Remove</Button>
                </>
              )}
              <Button variant="ghost" onClick={() => setActive(null)}>Close</Button>
            </>
          }
        >
          <div className="complaint-badges">
            <Badge tone={TYPE_TONE[active.type]} dot>{active.type}</Badge>
            <Badge tone={active.status === "Scheduled" ? "amber" : "green"}>{active.status}</Badge>
            <span className="muted small">{active.attendance} of {active.totalMembers} members attended</span>
          </div>
          <h3 className="section-label">Agenda</h3>
          <p className="notice-body">{active.agenda}</p>
          <div className="info-box">
            <Icon name="users" size={16} />
            <p>
              {active.status === "Scheduled"
                ? "Members will receive an email and app reminder 24 hours before the meeting."
                : `Attendance recorded at ${active.attendance} members. Minutes are available to all members.`}
            </p>
          </div>
        </Modal>
      )}

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Remove meeting"
        subtitle="This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="dark" icon="trash" onClick={removeMeeting} disabled={busyId === confirming?.id}>
              {busyId === confirming?.id ? "Removing…" : "Remove"}
            </Button>
          </>
        }
      >
        {confirming && (
          <p className="confirm-copy">
            Remove <strong>{confirming.title}</strong> ({fmtDate(confirming.date)} · {confirming.time})? Members will no longer see it on the calendar.
          </p>
        )}
      </Modal>
    </div>
  );
}

function MeetingModal({ meeting, onClose, onDone }) {
  const toast = useToast();
  const isEdit = Boolean(meeting);
  const [form, setForm] = useState({
    title: meeting?.title || "",
    type: meeting?.type || "Committee",
    date: meeting?.date || "",
    time: meeting?.time || "6:30 pm",
    venue: meeting?.venue || "Community Hall",
    agenda: meeting?.agenda || "",
    status: meeting?.status || "Scheduled",
  });
  const [saving, setSaving] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const submit = async () => {
    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        type: form.type,
        date: form.date,
        time: form.time,
        venue: form.venue,
        agenda: form.agenda,
      };
      if (isEdit) {
        await apiSend(`/api/meetings/${encodeURIComponent(meeting.id)}`, { ...payload, status: form.status }, "PATCH");
        onDone("edit");
      } else {
        await apiSend("/api/meetings", payload);
        onDone("create");
      }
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
      title={isEdit ? "Edit meeting" : "Schedule a meeting"}
      subtitle={isEdit ? "Update the agenda, time or venue." : "Members receive an in-app notice and email reminder before the meeting."}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon={isEdit ? "edit" : "calendar"} onClick={submit} disabled={saving || !form.title.trim() || !form.date}>
            {saving ? (isEdit ? "Saving…" : "Scheduling…") : isEdit ? "Save changes" : "Schedule meeting"}
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Meeting title" className="span-2">
          <Input placeholder="e.g. Committee review — November" value={form.title} onChange={set("title")} />
        </Field>
        <Field label="Meeting type">
          <Select value={form.type} onChange={set("type")}>
            {MEETING_TYPES.map((t) => <option key={t}>{t}</option>)}
          </Select>
        </Field>
        <Field label="Venue">
          <Select value={form.venue} onChange={set("venue")}>
            {VENUES.map((v) => <option key={v}>{v}</option>)}
          </Select>
        </Field>
        <Field label="Date">
          <Input type="date" value={form.date} onChange={set("date")} />
        </Field>
        <Field label="Time">
          <Select value={form.time} onChange={set("time")}>
            {(TIMES.includes(form.time) ? TIMES : [form.time, ...TIMES]).map((t) => <option key={t}>{t}</option>)}
          </Select>
        </Field>
        {isEdit && (
          <Field label="Status" className="span-2">
            <Select value={form.status} onChange={set("status")}>
              {["Scheduled", "Completed"].map((s) => <option key={s}>{s}</option>)}
            </Select>
          </Field>
        )}
        <Field label="Agenda" className="span-2">
          <textarea className="input textarea" rows="4" placeholder="Points to be discussed" value={form.agenda} onChange={set("agenda")} />
        </Field>
        <div className="info-box span-2">
          <Icon name="bell" size={16} />
          <p>
            {isEdit
              ? "Changes are visible to all invited members immediately."
              : "All active members will be invited. Attendance is recorded when the meeting is marked complete."}
          </p>
        </div>
      </div>
    </Modal>
  );
}
