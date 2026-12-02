import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { apiGet, apiSend } from "../api";
import { useFetch } from "../utils";
import Icon from "../components/Icons";
import { Button, Field, Input, LoadingBlock, PageHeader, Select, useToast } from "../components/UI";

const DURATIONS = [7, 15, 30];
const GENDERS = ["All Genders", "Male", "Female", "Other"];
const PAYMENTS = ["Not Collected / Free", "Bank Transfer", "UPI", "Cheque", "Cash"];
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MIN_BYTES = 20 * 1024;
const MAX_BYTES = 20 * 1024 * 1024;

const isoToday = () => new Date().toISOString().slice(0, 10);

const addDays = (iso, days) => {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  date.setDate(date.getDate() + Number(days || 0));
  return date.toISOString().slice(0, 10);
};

const money = (value) =>
  `₹${Number(value || 0).toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

const emptyForm = {
  slotId: "SLOT-1",
  title: "",
  startDate: isoToday(),
  duration: "",
  destinationUrl: "",
  description: "",
  gender: "All Genders",
  ageMin: "",
  ageMax: "",
  states: [],
  societyIds: [],
  paymentMethod: "Not Collected / Free",
  amount: "",
  advertiserNotes: "",
  advertiser: "Platform Admin",
  file: null,
  creativeUrl: "",
};

export default function AdCampaignForm() {
  const toast = useToast();
  const navigate = useNavigate();
  const { id } = useParams();
  const editing = Boolean(id);
  const { data } = useFetch("/api/ads");
  const fileRef = useRef(null);
  const [form, setForm] = useState(emptyForm);
  const [loading, setLoading] = useState(editing);
  const [saving, setSaving] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [societyQuery, setSocietyQuery] = useState("");
  const set = (key) => (e) => setForm((f) => ({ ...f, [key]: e.target.value }));

  const slots = (data?.slots || []).filter((s) => s.active || s.id === form.slotId);
  const societies = data?.societies || [];
  const states = data?.states || [];
  const slot = slots.find((s) => s.id === form.slotId) || slots[0];

  useEffect(() => {
    if (!editing) return;
    let active = true;
    apiGet(`/api/ads/${id}`)
      .then((campaign) => {
        if (!active) return;
        setForm({
          slotId: campaign.slotId,
          title: campaign.title || "",
          startDate: campaign.startDate || isoToday(),
          duration: String(campaign.duration || ""),
          destinationUrl: campaign.destinationUrl || "",
          description: campaign.description || "",
          gender: campaign.gender || "All Genders",
          ageMin: campaign.ageMin || "",
          ageMax: campaign.ageMax || "",
          states: campaign.states || [],
          societyIds: campaign.societyIds || [],
          paymentMethod: campaign.paymentMethod || "Not Collected / Free",
          amount: campaign.amount || "",
          advertiserNotes: campaign.advertiserNotes || "",
          advertiser: campaign.advertiser || "Platform Admin",
          file: null,
          creativeUrl: campaign.creativeUrl || "",
        });
      })
      .catch((err) => {
        toast(err.message, "error");
        navigate("/ads");
      })
      .finally(() => active && setLoading(false));
    return () => { active = false; };
  }, [editing, id, navigate, toast]);

  const endDate = form.duration ? addDays(form.startDate, form.duration) : "";
  const estimated = slot && form.duration ? slot.rate * Number(form.duration) : 0;
  const amount = form.amount === "" ? estimated : Number(form.amount) || 0;

  useEffect(() => {
    if (form.amount === "" && estimated) setForm((f) => ({ ...f, amount: estimated }));
  }, [estimated]);

  const targeting = form.societyIds.length ? `${form.societyIds.length} societies` : "Global (All)";
  const visibleSocieties = societies.filter((s) => !societyQuery.trim() || s.name.toLowerCase().includes(societyQuery.trim().toLowerCase()));

  const pickFile = (picked) => {
    if (!picked) return;
    if (!IMAGE_TYPES.includes(picked.type)) return toast("Creative must be JPG, PNG, WEBP or GIF", "error");
    if (picked.size < MIN_BYTES) return toast("Creative must be at least 20 KB", "error");
    if (picked.size > MAX_BYTES) return toast("Creative must be 20 MB or smaller", "error");
    const reader = new FileReader();
    reader.onload = () => setForm((f) => ({ ...f, file: { name: picked.name, type: picked.type, size: picked.size, dataUrl: reader.result }, creativeUrl: reader.result }));
    reader.onerror = () => toast("Could not read that file", "error");
    reader.readAsDataURL(picked);
  };

  const toggleState = (name) => {
    setForm((f) => ({
      ...f,
      states: f.states.includes(name) ? f.states.filter((s) => s !== name) : [...f.states, name],
    }));
  };

  const toggleSociety = (sid) => {
    setForm((f) => ({
      ...f,
      societyIds: f.societyIds.includes(sid) ? f.societyIds.filter((x) => x !== sid) : [...f.societyIds, sid],
    }));
  };

  const valid = form.title.trim() && form.slotId && form.startDate && form.duration && (editing || form.file || form.creativeUrl);

  const submit = async () => {
    if (!form.title.trim()) return toast("Campaign title is required", "error");
    if (!form.duration) return toast("Duration is required", "error");
    if (!editing && !form.file && !form.creativeUrl) return toast("Upload an ad creative", "error");
    setSaving(true);
    try {
      const payload = {
        ...form,
        title: form.title.trim(),
        duration: Number(form.duration),
        endDate,
        amount,
        file: form.file || undefined,
      };
      if (editing) await apiSend(`/api/ads/${id}`, payload, "PATCH");
      else await apiSend("/api/ads", payload);
      toast(editing ? "Campaign updated" : "Campaign created");
      navigate("/ads");
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="page">
        <PageHeader title="Create Ad Campaign" description="Set up targeting, pricing, and media for your global advertisement." />
        <LoadingBlock rows={8} />
      </div>
    );
  }

  return (
    <div className="page ad-form-page">
      <PageHeader
        title={editing ? "Edit Ad Campaign" : "Create Ad Campaign"}
        description="Set up targeting, pricing, and media for your global advertisement."
      >
        <Button variant="outline" icon="arrowLeft" onClick={() => navigate("/ads")}>Back to List</Button>
      </PageHeader>

      <section className="society-panel">
        <header className="society-panel-head ad-slot-head">
          <span><i className="society-dot green" /><h2>Ad Slot Placement</h2></span>
          <em>Selected: {slot ? `${slot.name} (₹${slot.rate}/day)` : "None"}</em>
        </header>
        <p className="ad-slot-copy">Choose where your advertisement will be displayed in the mobile application. Only active ad slots are selectable.</p>
        <div className="ad-slot-grid">
          {slots.map((item) => (
            <button
              type="button"
              key={item.id}
              className={`ad-slot-card ${form.slotId === item.id ? "is-selected" : ""}`}
              onClick={() => setForm((f) => ({ ...f, slotId: item.id, amount: item.rate * Number(f.duration || 0) || f.amount }))}
            >
              <span className={`ad-slot-radio ${form.slotId === item.id ? "on" : ""}`}>
                {form.slotId === item.id && <Icon name="check" size={12} />}
              </span>
              <strong><Icon name={item.icon || "image"} size={15} /> {item.name}</strong>
              <div className="ad-slot-meta">
                <em>{item.kind}</em>
                <small>{item.ratio}</small>
                <span>{item.size}</span>
              </div>
              <footer>
                <b>₹{item.rate} /day</b>
                <span>{item.durations}</span>
              </footer>
            </button>
          ))}
        </div>
      </section>

      <div className="ad-form-layout">
        <div className="ad-form-main">
          <section className="society-panel">
            <header className="society-panel-head">
              <i className="society-dot blue" />
              <h2>Campaign Details</h2>
            </header>
            <div className="ad-form-pad">
              <Field label="Campaign Title *">
                <Input placeholder="e.g., Summer Festival 2026" value={form.title} onChange={set("title")} />
              </Field>
              <div className="society-grid-2 ad-inline-grid">
                <Field label="Launch Date *">
                  <Input type="date" value={form.startDate} onChange={set("startDate")} />
                </Field>
                <Field label="Duration (Days) *" hint={endDate ? `End Date: ${endDate.slice(5, 7)}/${endDate.slice(8, 10)}/${endDate.slice(0, 4)}` : ""}>
                  <Select value={form.duration} onChange={(e) => setForm((f) => ({ ...f, duration: e.target.value, amount: slot ? slot.rate * Number(e.target.value) : f.amount }))}>
                    <option value="">Select duration</option>
                    {DURATIONS.map((d) => <option key={d} value={d}>{d} days</option>)}
                  </Select>
                </Field>
              </div>
              <Field label="Destination URL">
                <div className="input-icon">
                  <Icon name="link" size={15} />
                  <Input placeholder="https://example.com/promo" value={form.destinationUrl} onChange={set("destinationUrl")} />
                </div>
              </Field>
              <Field label="Campaign Description">
                <textarea className="input textarea" rows="3" placeholder="Brief description or objectives for internal reference..." value={form.description} onChange={set("description")} />
              </Field>
            </div>
          </section>

          <section className="society-panel">
            <header className="society-panel-head">
              <i className="society-dot violet-dot" />
              <h2>Audience &amp; Geographic Targeting</h2>
            </header>
            <div className="ad-form-pad">
              <div className="society-grid-2 ad-inline-grid">
                <Field label="Target Gender">
                  <Select value={form.gender} onChange={set("gender")}>
                    {GENDERS.map((g) => <option key={g}>{g}</option>)}
                  </Select>
                </Field>
                <Field label="Age Range (Years)">
                  <div className="age-range">
                    <Input placeholder="Min" value={form.ageMin} onChange={set("ageMin")} />
                    <span>—</span>
                    <Input placeholder="Max" value={form.ageMax} onChange={set("ageMax")} />
                  </div>
                </Field>
              </div>
              <Field label="Target States">
                <div className="state-chips">
                  <Icon name="pin" size={14} />
                  {states.map((name) => (
                    <button type="button" key={name} className={form.states.includes(name) ? "on" : ""} onClick={() => toggleState(name)}>
                      {name}
                    </button>
                  ))}
                </div>
                <span className="field-hint">If none selected, campaign applies to all states.</span>
              </Field>
              <Field label="Target Specific Societies">
                <div className="input-icon">
                  <Icon name="search" size={15} />
                  <Input placeholder="Search societies..." value={societyQuery} onChange={(e) => setSocietyQuery(e.target.value)} />
                </div>
                <div className="society-check-grid">
                  {visibleSocieties.map((s) => (
                    <label key={s.id}>
                      <span>{s.name}</span>
                      <input type="checkbox" checked={form.societyIds.includes(s.id)} onChange={() => toggleSociety(s.id)} />
                    </label>
                  ))}
                </div>
                <span className="field-hint">If none selected, campaign applies to all societies.</span>
              </Field>
            </div>
          </section>

          <section className="society-panel">
            <header className="society-panel-head">
              <i className="society-dot green" />
              <h2>Pricing &amp; Payment</h2>
            </header>
            <div className="ad-form-pad">
              <div className="society-grid-2 ad-inline-grid">
                <Field label="Payment Method">
                  <Select value={form.paymentMethod} onChange={set("paymentMethod")}>
                    {PAYMENTS.map((p) => <option key={p}>{p}</option>)}
                  </Select>
                </Field>
                <Field label="Amount Collected (₹)">
                  <Input value={form.amount} onChange={set("amount")} />
                </Field>
              </div>
              <Field label="Advertiser / Agency Details">
                <textarea className="input textarea" rows="3" placeholder="Client name, contact info, or invoice notes..." value={form.advertiserNotes} onChange={set("advertiserNotes")} />
              </Field>
            </div>
          </section>
        </div>

        <aside className="ad-form-side">
          <section className="society-panel creative-panel">
            <header className="society-panel-head">
              <i className="society-dot green" />
              <h2>Creative Asset (Media) *</h2>
            </header>
            <div
              className={`creative-drop ${dragOver ? "over" : ""}`}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); pickFile(e.dataTransfer.files[0]); }}
              onClick={() => fileRef.current?.click()}
            >
              {form.creativeUrl ? (
                <img src={form.creativeUrl} alt="Creative preview" />
              ) : (
                <>
                  <span className="creative-icon"><Icon name="upload" size={22} /></span>
                  <strong>Upload Ad Creative</strong>
                  <p>Click or drag & drop file</p>
                </>
              )}
              <div className="creative-limits">
                <p>Selected Placement: {slot?.name || "—"}</p>
                <span>Recommended: {slot?.size} (Ratio: {slot?.ratio})</span>
                <span>Limits: 20KB to 20MB · Min: 400x150px</span>
              </div>
              <input ref={fileRef} type="file" accept="image/jpeg,image/png,image/webp,image/gif" hidden onChange={(e) => pickFile(e.target.files[0])} />
            </div>
          </section>

          <section className="society-panel overview-panel">
            <header className="society-panel-head">
              <i className="society-dot amber" />
              <h2>Campaign Overview</h2>
            </header>
            <dl className="ad-overview">
              <div><dt>Placement:</dt><dd>{slot?.name || "—"}</dd></div>
              <div><dt>Duration:</dt><dd>{form.duration ? `${form.duration} days` : "—"}</dd></div>
              <div><dt>Targeting:</dt><dd>{targeting}</dd></div>
              <div><dt>Total Estimated Cost:</dt><dd className="cost">{money(estimated)}</dd></div>
            </dl>
          </section>
        </aside>
      </div>

      <div className="society-create-actions">
        <Button variant="outline" onClick={() => navigate("/ads")}>Cancel</Button>
        <Button icon="plus" onClick={submit} disabled={saving || !valid}>
          {saving ? (editing ? "Saving…" : "Creating…") : (editing ? "Save Campaign" : "Create Campaign")}
        </Button>
      </div>
    </div>
  );
}
