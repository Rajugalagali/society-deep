import { useMemo, useRef, useState } from "react";
import { apiSend } from "../api";
import { fmtDate, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, Tabs, useToast,
} from "../components/UI";

const ACCESS_TONE = { "All members": "green", Committee: "violet", "Admin only": "amber" };
const DOC_CATEGORIES = ["Legal", "Financial", "Receipts", "Meetings", "Insurance", "Vendor", "Compliance", "General"];
const DOC_TYPES = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
];
const MAX_DOC = 10 * 1024 * 1024;

const fileSize = (bytes) => {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${n} B`;
};

const roleHeader = () => ({
  "X-Role": typeof window !== "undefined" ? window.localStorage.getItem("gh-role") || "admin" : "admin",
});

async function fetchDocumentBlob(id, preview = false) {
  const path = `/api/documents/${encodeURIComponent(id)}/download${preview ? "?preview=1" : ""}`;
  const res = await fetch(path, { headers: roleHeader() });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    throw new Error(data.error || "Download failed");
  }
  return {
    blob: await res.blob(),
    filename: (res.headers.get("Content-Disposition") || "").match(/filename="?([^"]+)"?/)?.[1],
  };
}

function triggerDownload(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename || "document";
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export default function Documents() {
  const toast = useToast();
  const { role } = useRole();
  const [category, setCategory] = useState("All");
  const [search, setSearch] = useState("");
  const [uploadOpen, setUploadOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [busyId, setBusyId] = useState(null);
  const { data, loading, reload } = useFetch("/api/documents");

  const canSeeCommittee = ["admin", "chairman", "accountant"].includes(role.key);
  const all = useMemo(
    () => (data?.documents || []).filter((d) => canSeeCommittee || d.access === "All members"),
    [data, canSeeCommittee]
  );
  const categories = useMemo(() => ["All", ...new Set(all.map((d) => d.category))], [all]);

  const docs = useMemo(() => {
    const q = search.toLowerCase();
    return all.filter(
      (d) => (category === "All" || d.category === category) && (!q || d.name.toLowerCase().includes(q) || d.uploadedBy.toLowerCase().includes(q))
    );
  }, [all, category, search]);

  const canManage = ["admin", "chairman", "accountant"].includes(role.key);
  const committeeOnly = all.filter((d) => d.access === "Committee").length;

  const downloadDoc = async (doc) => {
    setBusyId(doc.id);
    try {
      const { blob, filename } = await fetchDocumentBlob(doc.id);
      triggerDownload(blob, filename || doc.fileName || `${doc.name}.${doc.type || "pdf"}`);
      toast(`Downloaded ${doc.name}`);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const previewDoc = async (doc) => {
    setBusyId(doc.id);
    try {
      const { blob } = await fetchDocumentBlob(doc.id, true);
      const url = URL.createObjectURL(blob);
      window.open(url, "_blank", "noopener,noreferrer");
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusyId(null);
    }
  };

  const removeDoc = async () => {
    if (!confirming) return;
    setBusyId(confirming.id);
    try {
      await apiSend(`/api/documents/${encodeURIComponent(confirming.id)}`, null, "DELETE");
      toast(`Removed ${confirming.name}`);
      setConfirming(null);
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
        eyebrow="Records"
        title="Documents"
        description="Society records, legal papers, audited accounts and committee documents — versioned and access controlled."
      >
        {canManage && <Button icon="plus" onClick={() => setUploadOpen(true)}>Upload document</Button>}
      </PageHeader>

      <div className="mini-summary">
        <div><strong>{all.length}</strong><span>Documents on file</span></div>
        <div><strong>{new Set(all.map((d) => d.category)).size}</strong><span>Categories</span></div>
        <div><strong>{canSeeCommittee ? committeeOnly : all.length}</strong><span>{canSeeCommittee ? "Committee-only" : "Available to you"}</span></div>
        <div><strong>{all.filter((d) => d.updatedAt >= "2026-09-01").length}</strong><span>Updated recently</span></div>
      </div>

      <Card bodyClass="flush">
        <div className="toolbar toolbar-wrap">
          <Tabs
            value={category}
            onChange={setCategory}
            items={categories.map((c) => ({
              key: c,
              label: c,
              count: c === "All" ? all.length : all.filter((d) => d.category === c).length,
            }))}
          />
          <div className="search-field search-sm">
            <Icon name="search" size={15} />
            <input placeholder="Search documents" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={6} /></div>
        ) : !docs.length ? (
          <EmptyState icon="receipt" title="No documents found" description="Try another category or search term." />
        ) : (
          <div className="doc-grid">
            {docs.map((d) => (
              <article key={d.id} className="doc-card">
                <div className="doc-main">
                  <span className={`doc-icon doc-${d.type}`}>
                    <Icon name="receipt" size={20} />
                    <small>{d.type.toUpperCase()}</small>
                  </span>
                  <div className="doc-copy">
                    <h3>{d.name}</h3>
                    <div className="doc-meta">
                      <Badge tone="gray">{d.category}</Badge>
                      <Badge tone={ACCESS_TONE[d.access] || "gray"}>{d.access}</Badge>
                    </div>
                    <p>{d.size} · Updated {fmtDate(d.updatedAt)} · {d.uploadedBy}</p>
                  </div>
                </div>
                <div className="doc-actions">
                  <Button size="sm" variant="ghost" icon="eye" onClick={() => previewDoc(d)} disabled={busyId === d.id}>
                    Preview
                  </Button>
                  <Button size="sm" variant="subtle" icon="download" onClick={() => downloadDoc(d)} disabled={busyId === d.id}>
                    {busyId === d.id ? "Working…" : "Download"}
                  </Button>
                  {canManage && (
                    <>
                      <Button size="sm" variant="ghost" icon="edit" onClick={() => setEditing(d)} disabled={busyId === d.id}>
                        Edit
                      </Button>
                      <Button size="sm" variant="ghost" icon="trash" onClick={() => setConfirming(d)} disabled={busyId === d.id}>
                        Remove
                      </Button>
                    </>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}
        <div className="table-note">
          {canSeeCommittee
            ? "Documents marked committee-only are hidden from residents and tenants. All downloads are logged for audit."
            : "You can access documents shared with all members. Contact the society office for committee records."}
        </div>
      </Card>

      {(uploadOpen || editing) && (
        <DocumentModal
          categories={[...new Set(DOC_CATEGORIES)]}
          document={editing}
          onClose={() => {
            setUploadOpen(false);
            setEditing(null);
          }}
          onDone={(mode) => {
            toast(mode === "edit" ? "Document updated" : "Document uploaded");
            setUploadOpen(false);
            setEditing(null);
            reload(true);
          }}
        />
      )}

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Remove document"
        subtitle="This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="dark" icon="trash" onClick={removeDoc} disabled={busyId === confirming?.id}>
              {busyId === confirming?.id ? "Removing…" : "Remove"}
            </Button>
          </>
        }
      >
        {confirming && (
          <p className="confirm-copy">
            Remove <strong>{confirming.name}</strong> from the society vault? Members will no longer be able to download it.
          </p>
        )}
      </Modal>
    </div>
  );
}

function DocumentModal({ categories, document, onClose, onDone }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const isEdit = Boolean(document);
  const [form, setForm] = useState({
    name: document?.name || "",
    category: document?.category || "Legal",
    access: document?.access || "Committee",
    file: null,
  });
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const pickFile = (picked) => {
    if (!picked) return;
    if (!DOC_TYPES.includes(picked.type)) {
      return toast("File must be a PDF, DOC, DOCX, XLS or XLSX", "error");
    }
    if (picked.size > MAX_DOC) {
      return toast("File must be 10 MB or smaller", "error");
    }
    const reader = new FileReader();
    reader.onload = () => {
      setForm((f) => ({
        ...f,
        name: f.name || picked.name.replace(/\.[^.]+$/, ""),
        file: { name: picked.name, type: picked.type, size: picked.size, dataUrl: reader.result },
      }));
    };
    reader.onerror = () => toast("Could not read that file", "error");
    reader.readAsDataURL(picked);
  };

  const submit = async () => {
    if (!isEdit && !form.file) return toast("Choose a file to upload", "error");
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        category: form.category,
        access: form.access,
        ...(form.file ? { file: form.file } : {}),
      };
      if (isEdit) {
        await apiSend(`/api/documents/${encodeURIComponent(document.id)}`, payload, "PATCH");
        onDone("edit");
      } else {
        await apiSend("/api/documents", payload);
        onDone("upload");
      }
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  const canSubmit = form.name.trim() && (isEdit || form.file);

  return (
    <Modal
      open
      onClose={onClose}
      title={isEdit ? "Edit document" : "Upload a document"}
      subtitle={isEdit ? "Update the record or replace the attached file." : "Add a record to the society document vault."}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon={isEdit ? "edit" : "plus"} onClick={submit} disabled={saving || !canSubmit}>
            {saving ? (isEdit ? "Saving…" : "Uploading…") : isEdit ? "Save changes" : "Upload"}
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Document name" className="span-2">
          <Input placeholder="e.g. Lift AMC renewal 2027" value={form.name} onChange={set("name")} />
        </Field>
        <Field label="Category">
          <Select value={form.category} onChange={set("category")}>
            {categories.map((c) => <option key={c}>{c}</option>)}
          </Select>
        </Field>
        <Field label="Who can access">
          <Select value={form.access} onChange={set("access")}>
            {["Committee", "All members", "Admin only"].map((a) => <option key={a}>{a}</option>)}
          </Select>
        </Field>
        <Field
          label={isEdit ? "Replace file" : "File"}
          className="span-2"
          hint={isEdit ? "Leave empty to keep the current file. PDF, DOC, DOCX, XLS or XLSX up to 10 MB." : "PDF, DOC, DOCX, XLS or XLSX up to 10 MB"}
        >
          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.doc,.docx,.xls,.xlsx,application/pdf,application/msword,application/vnd.openxmlformats-officedocument.wordprocessingml.document,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
            hidden
            onChange={(e) => {
              pickFile(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
          {form.file ? (
            <div className="receipt-chip">
              <span className="receipt-chip-icon"><Icon name="file" size={16} /></span>
              <div className="receipt-chip-copy">
                <strong>{form.file.name}</strong>
                <span>{fileSize(form.file.size)} · ready to upload</span>
              </div>
              <button type="button" className="icon-btn tiny" onClick={() => setForm((f) => ({ ...f, file: null }))} aria-label="Remove file">
                <Icon name="close" size={14} />
              </button>
            </div>
          ) : isEdit ? (
            <div className="receipt-chip">
              <span className="receipt-chip-icon"><Icon name="file" size={16} /></span>
              <div className="receipt-chip-copy">
                <strong>{document.fileName || document.name}</strong>
                <span>{document.size} · currently attached</span>
              </div>
              <button type="button" className="receipt-picker compact" onClick={() => fileRef.current?.click()}>
                Replace
              </button>
            </div>
          ) : (
            <div
              className={`file-drop${dragOver ? " is-over" : ""}`}
              role="button"
              tabIndex={0}
              onClick={() => fileRef.current?.click()}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && fileRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setDragOver(true);
              }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragOver(false);
                pickFile(e.dataTransfer.files?.[0]);
              }}
            >
              <Icon name="upload" size={18} />
              <span>Click to choose a file or drag it here</span>
            </div>
          )}
        </Field>
      </div>
    </Modal>
  );
}
