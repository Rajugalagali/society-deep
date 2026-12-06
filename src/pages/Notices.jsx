import { useMemo, useState } from "react";
import { apiSend, readFileAsDataUrl } from "../api";
import { fmtDate, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, Tabs, useToast,
} from "../components/UI";

function DeleteNoticeButton({ notice, onDelete, dark = false, label = false }) {
  return (
    <button
      type="button"
      className={`notice-del ${dark ? "is-dark" : ""} ${label ? "has-label" : ""}`}
      title="Delete notice"
      aria-label={`Delete ${notice.title}`}
      onClick={(e) => {
        e.stopPropagation();
        onDelete(notice, e);
      }}
    >
      <Icon name="trash" size={16} />
      {label ? <span>Delete</span> : null}
    </button>
  );
}

const CATEGORY_TONE = { Maintenance: "amber", Meeting: "blue", Event: "violet", Emergency: "red", General: "gray" };

export default function Notices() {
  const { role } = useRole();
  const toast = useToast();
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [publishOpen, setPublishOpen] = useState(false);
  const [active, setActive] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const { data, loading, reload } = useFetch("/api/notices");

  const notices = useMemo(() => {
    const q = search.toLowerCase();
    return (data?.notices || []).filter((n) => {
      const matchCategory = category === "All" || n.category === category;
      const matchSearch = !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q);
      return matchCategory && matchSearch;
    });
  }, [data, category, search]);

  const featured = notices.find((n) => n.pinned) || notices[0];
  const rest = notices.filter((n) => n.id !== featured?.id);
  const canPublish = ["admin", "chairman"].includes(role.key);

  const openRemove = (notice, e) => {
    e?.stopPropagation();
    setActive(null);
    setConfirming(notice);
  };

  const removeNotice = async () => {
    if (!confirming) return;
    setBusyId(confirming.id);
    try {
      await apiSend(`/api/notices/${encodeURIComponent(confirming.id)}`, null, "DELETE");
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
        eyebrow="Communication"
        title="Notices & announcements"
        description="Society-wide updates, meeting notices, maintenance alerts and event announcements."
      >
        {canPublish && (
          <Button icon="plus" onClick={() => setPublishOpen(true)}>Publish notice</Button>
        )}
      </PageHeader>

      <div className="toolbar notice-toolbar">
        <Tabs
          value={category}
          onChange={setCategory}
          items={(data?.categories || ["All"]).map((c) => ({
            key: c,
            label: c,
            count: c === "All" ? data?.notices.length || 0 : (data?.notices || []).filter((n) => n.category === c).length,
          }))}
        />
        <div className="search-field search-sm">
          <Icon name="search" size={15} />
          <input placeholder="Search notices" value={search} onChange={(e) => setSearch(e.target.value)} />
        </div>
      </div>

      {loading && !data ? (
        <Card><LoadingBlock rows={6} /></Card>
      ) : !notices.length ? (
        <Card><EmptyState icon="bell" title="No notices found" description="Nothing has been published for this category yet." /></Card>
      ) : (
        <>
          {featured && (
            <article className="notice-hero">
              <div className="notice-hero-main">
                <div className="notice-hero-tags">
                  <Badge tone={CATEGORY_TONE[featured.category]} dot>{featured.category}</Badge>
                  {featured.pinned && <Badge tone="amber">Pinned</Badge>}
                  <span className="notice-audience"><Icon name="users" size={13} /> {featured.audience}</span>
                </div>
                <h2>{featured.title}</h2>
                <p>{featured.body}</p>
                <div className="notice-hero-foot">
                  <span>Published by {featured.publishedBy} · {fmtDate(featured.date)}</span>
                  <span className="notice-read"><Icon name="eye" size={14} /> {featured.readCount} of {featured.totalMembers} read</span>
                </div>
              </div>
              <div className="notice-hero-side">
                <div className="read-ring" style={{ "--pct": `${Math.round((featured.readCount / featured.totalMembers) * 100)}%` }}>
                  <strong>{Math.round((featured.readCount / featured.totalMembers) * 100)}%</strong>
                  <span>read</span>
                </div>
                <Button variant="subtle" size="sm" icon="eye" onClick={() => setActive(featured)}>Read notice</Button>
                {canPublish && <DeleteNoticeButton notice={featured} onDelete={openRemove} dark label />}
                {featured.attachment && (
                  <span className="attachment-note"><Icon name="receipt" size={13} /> {featured.attachment}</span>
                )}
              </div>
            </article>
          )}

          <div className="notice-grid">
            {rest.map((n) => (
              <article key={n.id} className="notice-card" onClick={() => setActive(n)}>
                <div className="notice-card-head">
                  <Badge tone={CATEGORY_TONE[n.category]}>{n.category}</Badge>
                  <div className="notice-card-tools">
                    <span className="notice-date">{fmtDate(n.date, { day: "numeric", month: "short" })}</span>
                    {canPublish && <DeleteNoticeButton notice={n} onDelete={openRemove} />}
                  </div>
                </div>
                <h3>{n.title}</h3>
                <p>{n.body}</p>
                <div className="notice-card-foot">
                  <span className="notice-author">{n.publishedBy}</span>
                  <span className="notice-read"><Icon name="eye" size={13} /> {n.readCount}</span>
                  {n.attachment && <Icon name="receipt" size={13} />}
                </div>
              </article>
            ))}
          </div>
        </>
      )}

      {publishOpen && (
        <PublishModal
          onClose={() => setPublishOpen(false)}
          onDone={() => {
            setPublishOpen(false);
            reload(true);
            toast("Notice published to all residents");
          }}
        />
      )}

      {active && (
        <NoticeModal
          notice={active}
          onClose={() => setActive(null)}
          toast={toast}
          canDelete={canPublish}
          onDelete={() => openRemove(active)}
        />
      )}

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Delete notice"
        subtitle="This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="dark" icon="trash" onClick={removeNotice} disabled={busyId === confirming?.id}>
              {busyId === confirming?.id ? "Deleting…" : "Delete"}
            </Button>
          </>
        }
      >
        {confirming && (
          <p className="confirm-copy">
            Delete <strong>{confirming.title}</strong>? Residents will no longer see this announcement.
          </p>
        )}
      </Modal>
    </div>
  );
}

function PublishModal({ onClose, onDone }) {
  const toast = useToast();
  const [form, setForm] = useState({
    title: "",
    body: "",
    category: "General",
    audience: "All residents",
    pinned: false,
  });
  const [saving, setSaving] = useState(false);
  const [attachmentFile, setAttachmentFile] = useState(null);
  const set = (key) => (e) =>
    setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const pickAttachment = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) return toast("Attachment must be 10 MB or smaller", "error");
    try {
      setAttachmentFile(await readFileAsDataUrl(file));
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const submit = async () => {
    setSaving(true);
    try {
      await apiSend("/api/notices", { ...form, attachmentFile: attachmentFile || undefined });
      onDone();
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
      title="Publish a notice"
      subtitle="Notices appear instantly in the resident portal and trigger notifications."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon="send" onClick={submit} disabled={saving || !form.title || !form.body}>
            {saving ? "Publishing…" : "Publish notice"}
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Title" className="span-2">
          <Input placeholder="e.g. Water supply interruption on Sunday" value={form.title} onChange={set("title")} />
        </Field>
        <Field label="Category">
          <Select value={form.category} onChange={set("category")}>
            {["General", "Maintenance", "Meeting", "Event", "Emergency"].map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Audience">
          <Select value={form.audience} onChange={set("audience")}>
            {["All residents", "All members", "Block B", "Committee"].map((a) => <option key={a}>{a}</option>)}
          </Select>
        </Field>
        <Field label="Message" className="span-2">
          <textarea className="input textarea" rows="6" placeholder="Write the announcement for residents" value={form.body} onChange={set("body")} />
        </Field>
        <Field label="Attachment (optional, PDF or image)" className="span-2">
          <input type="file" className="input" accept=".pdf,image/*,.doc,.docx,.xls,.xlsx,.csv,.txt" onChange={pickAttachment} />
          {attachmentFile && (
            <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 8 }}>
              <Icon name="receipt" size={14} />
              <span style={{ fontSize: 13 }}>{attachmentFile.name}</span>
              <button type="button" className="inline-link" onClick={() => setAttachmentFile(null)}>Remove</button>
            </div>
          )}
        </Field>
        <label className="check-row span-2">
          <input type="checkbox" checked={form.pinned} onChange={set("pinned")} />
          <span>Pin this notice to the top of the board</span>
        </label>
      </div>
    </Modal>
  );
}

function NoticeModal({ notice, onClose, toast, canDelete, onDelete }) {
  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={notice.title}
      subtitle={`${notice.category} · ${fmtDate(notice.date)} · published by ${notice.publishedBy}`}
      footer={
        <>
          {canDelete && <DeleteNoticeButton notice={notice} onDelete={onDelete} label />}
          <Button variant="ghost" onClick={onClose}>Close</Button>
        </>
      }
    >
      <div className="complaint-badges">
        <Badge tone={CATEGORY_TONE[notice.category]} dot>{notice.category}</Badge>
        <Badge>{notice.audience}</Badge>
        <span className="notice-read"><Icon name="eye" size={14} /> {notice.readCount} of {notice.totalMembers} residents read this</span>
      </div>
      <p className="notice-body">{notice.body}</p>
      {notice.attachment && (
        <div className="info-box">
          <Icon name="receipt" size={16} />
          <p>
            <strong>{notice.attachment}</strong> is attached to this notice.{" "}
            {notice.attachmentUrl ? (
              <a className="inline-link" href={notice.attachmentUrl} target="_blank" rel="noreferrer">Open attachment</a>
            ) : (
              <button className="inline-link" onClick={() => toast("Attachment download started")}>Download</button>
            )}
          </p>
        </div>
      )}
    </Modal>
  );
}
