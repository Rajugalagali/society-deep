import { useMemo, useRef, useState } from "react";
import { apiSend } from "../api";
import { useFetch } from "../utils";
import Icon from "../components/Icons";
import {
  Button, EmptyState, Field, Input, LoadingBlock, Modal, PageHeader, useToast,
} from "../components/UI";

const LOGO_TYPES = ["image/jpeg", "image/png", "image/webp", "image/svg+xml", "image/gif"];
const MAX_LOGO = 2 * 1024 * 1024;

export default function DeliveryCompanies() {
  const toast = useToast();
  const { data, loading, reload } = useFetch("/api/delivery-companies");
  const [query, setQuery] = useState("");
  const [editing, setEditing] = useState(null);
  const [creating, setCreating] = useState(false);
  const [confirming, setConfirming] = useState(null);

  const companies = data?.companies || [];
  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return companies.filter((c) => !search || c.name.toLowerCase().includes(search));
  }, [companies, query]);

  const toggle = async (company) => {
    try {
      await apiSend(`/api/delivery-companies/${company.id}`, { active: !company.active }, "PATCH");
      toast(company.active ? `${company.name} hidden` : `${company.name} is live`);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const remove = async () => {
    if (!confirming) return;
    try {
      await apiSend(`/api/delivery-companies/${confirming.id}`, null, "DELETE");
      toast(`${confirming.name} removed`);
      setConfirming(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page delivery-page">
      <PageHeader
        title="Delivery Companies"
        description="Partners residents can pick when logging a delivery at the gate."
      >
        <Button icon="plus" onClick={() => setCreating(true)}>Add Company</Button>
      </PageHeader>

      <div className="delivery-search">
        <div className="input-icon">
          <Icon name="search" size={15} />
          <Input placeholder="Search companies..." value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
      </div>

      {loading && !data ? (
        <LoadingBlock rows={3} />
      ) : !visible.length ? (
        <EmptyState icon="sparkles" title="No delivery companies" description="Add a partner residents can pick at the gate." />
      ) : (
        <div className="delivery-grid">
          {visible.map((company) => (
            <article key={company.id} className="delivery-card">
              <div className="delivery-logo">
                <span className={`status-pill ${company.active ? "on" : "off"}`}>
                  <Icon name={company.active ? "check" : "close"} size={11} />
                  {company.active ? "Active" : "Inactive"}
                </span>
                {company.logoUrl ? (
                  <img src={company.logoUrl} alt={company.name} />
                ) : (
                  <div className="delivery-fallback">
                    <Icon name="image" size={22} />
                    <strong>{company.initials}</strong>
                  </div>
                )}
              </div>
              <footer>
                <div>
                  <strong>{company.name}</strong>
                  <span>Sort order #{company.sortOrder}</span>
                </div>
                <div className="delivery-actions">
                  <label className={`live-toggle ${company.active ? "on" : ""}`}>
                    <input type="checkbox" checked={company.active} onChange={() => toggle(company)} />
                    <i />
                    <em>{company.active ? "Live" : "Hidden"}</em>
                  </label>
                  <button type="button" className="icon-btn" onClick={() => setEditing(company)} title="Edit">
                    <Icon name="edit" size={15} />
                  </button>
                  <button type="button" className="icon-btn danger-ghost" onClick={() => setConfirming(company)} title="Delete">
                    <Icon name="trash" size={15} />
                  </button>
                </div>
              </footer>
            </article>
          ))}
        </div>
      )}

      {(creating || editing) && (
        <CompanyModal
          company={editing}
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
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Remove company"
        subtitle="Residents will no longer see this partner at the gate."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="dark" icon="trash" onClick={remove}>Remove</Button>
          </>
        }
      >
        <p className="confirm-copy">Remove <strong>{confirming?.name}</strong> from delivery companies?</p>
      </Modal>
    </div>
  );
}

function CompanyModal({ company, onClose, onDone }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const editing = Boolean(company);
  const [form, setForm] = useState({
    name: company?.name || "",
    sortOrder: company?.sortOrder ?? 0,
    active: company?.active !== false,
    file: null,
    fileName: "",
    preview: company?.logoUrl || "",
  });
  const [saving, setSaving] = useState(false);

  const pickFile = (picked) => {
    if (!picked) return;
    if (!LOGO_TYPES.includes(picked.type)) return toast("Logo must be JPEG, PNG, JPG or SVG", "error");
    if (picked.size > MAX_LOGO) return toast("Logo must be 2 MB or smaller", "error");
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({
      ...f,
      fileName: picked.name,
      file: { name: picked.name, type: picked.type, size: picked.size, dataUrl: reader.result },
      preview: reader.result,
    }));
    reader.onerror = () => toast("Could not read that file", "error");
    reader.readAsDataURL(picked);
  };

  const submit = async () => {
    if (!form.name.trim()) return toast("Company name is required", "error");
    setSaving(true);
    try {
      const payload = {
        name: form.name.trim(),
        sortOrder: Number(form.sortOrder) || 0,
        active: form.active,
        file: form.file || undefined,
      };
      if (editing) await apiSend(`/api/delivery-companies/${company.id}`, payload, "PATCH");
      else await apiSend("/api/delivery-companies", payload);
      onDone(editing ? "Company updated" : "Company created");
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
      title={editing ? "Edit Delivery Company" : "Add New Delivery Company"}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button onClick={submit} disabled={saving || !form.name.trim()}>{saving ? (editing ? "Saving…" : "Creating…") : (editing ? "Save" : "Create")}</Button>
        </>
      }
    >
      <div className="delivery-form">
        <Field label="Company Name">
          <Input placeholder="e.g. Swiggy, Amazon" value={form.name} onChange={(e) => setForm((f) => ({ ...f, name: e.target.value }))} />
        </Field>
        <Field label="Company Logo" hint="JPEG, PNG, JPG, or SVG. Max 2MB.">
          <div className="file-picker" onClick={() => fileRef.current?.click()}>
            <span className="file-picker-btn">Choose File</span>
            <em>{form.fileName || "No file chosen"}</em>
            <input ref={fileRef} type="file" accept=".jpeg,.jpg,.png,.svg,.webp,image/*" hidden onChange={(e) => pickFile(e.target.files[0])} />
          </div>
          {form.preview && <img className="logo-preview" src={form.preview} alt="" />}
        </Field>
        <div className="delivery-form-row">
          <Field label="Sort Order">
            <Input type="number" min="0" value={form.sortOrder} onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))} />
          </Field>
          <label className={`live-toggle ${form.active ? "on" : ""}`}>
            <input type="checkbox" checked={form.active} onChange={(e) => setForm((f) => ({ ...f, active: e.target.checked }))} />
            <i />
            <em>Active</em>
          </label>
        </div>
      </div>
    </Modal>
  );
}
