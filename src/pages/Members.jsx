import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { downloadCsv, fmtDate, inr, useFetch } from "../utils";
import { apiSend, readFileAsDataUrl } from "../api";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Avatar,
  Badge,
  Button,
  Card,
  Drawer,
  EmptyState,
  Field,
  IconButton,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Select,
  StatCard,
  useToast,
} from "../components/UI";

const PAGE_SIZE = 10;

export default function Members() {
  const [params] = useSearchParams();
  const [search, setSearch] = useState(params.get("q") || "");
  const [status, setStatus] = useState("All");
  const [type, setType] = useState("All");
  const [page, setPage] = useState(0);
  const [addOpen, setAddOpen] = useState(false);
  const [importOpen, setImportOpen] = useState(false);
  const [selected, setSelected] = useState(null);
  const toast = useToast();
  const { role } = useRole();
  const canImport = ["admin", "chairman"].includes(role.key);

  const query = new URLSearchParams({ search, status, type }).toString();
  const { data, loading, reload } = useFetch(`/api/members?${query}`);

  useEffect(() => setPage(0), [search, status, type]);

  useEffect(() => {
    const q = params.get("q");
    if (q !== null) setSearch(q);
  }, [params]);

  const members = data?.members || [];
  const totals = useMemo(
    () => ({
      active: members.filter((m) => m.status === "Active").length,
      owners: members.filter((m) => m.type === "Owner").length,
      tenants: members.filter((m) => m.type === "Tenant").length,
      dues: members.reduce((s, m) => s + m.outstanding, 0),
    }),
    [members]
  );

  const pageCount = Math.max(1, Math.ceil(members.length / PAGE_SIZE));
  const visible = members.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  const exportRoster = () => {
    if (!members.length) return;
    downloadCsv(
      "deep-kiran-member-roster.csv",
      members.map((m) => ({
        "Member ID": m.id,
        Name: m.name,
        Unit: m.unit,
        Type: m.type,
        "Unit type": m.unitType,
        Email: m.email,
        Phone: m.phone,
        Status: m.status,
        "Family members": m.familyMembers,
        "Outstanding (INR)": m.outstanding,
      }))
    );
    toast("Member roster exported");
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Society structure"
        title="Members"
        description="Every owner and tenant on record, with occupancy, dues and account history."
      >
        {canImport && (
          <Button variant="outline" icon="upload" onClick={() => setImportOpen(true)}>Upload Excel</Button>
        )}
        <Button variant="outline" icon="download" onClick={exportRoster}>Export roster</Button>
        <Button icon="plus" onClick={() => setAddOpen(true)}>Add member</Button>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Members on record" value={members.length} tone="green" icon="users" sub="Across 4 blocks" />
        <StatCard label="Owners" value={totals.owners} tone="blue" icon="home" sub="Self-occupied & let out" />
        <StatCard label="Tenants" value={totals.tenants} tone="violet" icon="building" sub="Registered lease agreements" />
        <StatCard label="Outstanding" value={inr(totals.dues, true)} tone="amber" icon="clock" sub="From visible members" />
      </div>

      <Card bodyClass="flush">
        <div className="toolbar">
          <div className="search-field">
            <Icon name="search" size={16} />
            <input
              placeholder="Search by name, unit, email or phone"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
            />
          </div>
          <div className="toolbar-right">
            <Select value={status} onChange={(e) => setStatus(e.target.value)}>
              <option value="All">All statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
            </Select>
            <Select value={type} onChange={(e) => setType(e.target.value)}>
              <option value="All">All occupants</option>
              <option value="Owner">Owners</option>
              <option value="Tenant">Tenants</option>
            </Select>
            <span className="result-count">{members.length} members</span>
          </div>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={8} /></div>
        ) : !visible.length ? (
          <EmptyState title="No members found" description="Try a different name, unit or filter combination." />
        ) : (
          <>
            <div className="table-wrap">
              <table className="table table-hover">
                <thead>
                  <tr>
                    <th>Member</th>
                    <th>Unit</th>
                    <th>Occupancy</th>
                    <th>This month</th>
                    <th className="right">Outstanding</th>
                    <th>Status</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((m) => (
                    <tr key={m.id} onClick={() => setSelected(m.id)}>
                      <td>
                        <div className="cell-person">
                          <Avatar name={m.name} size={34} src={m.photoUrl} />
                          <div>
                            <strong>{m.name}</strong>
                            <span>{m.email}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <strong className="mono">{m.unit}</strong>
                        <div className="cell-sub">{m.unitType} · {m.area} sq ft</div>
                      </td>
                      <td>
                        <span className="method">{m.type}</span>
                        <div className="cell-sub">{m.familyMembers} residents</div>
                      </td>
                      <td>
                        {m.currentInvoice ? (
                          <Badge dot>{m.currentInvoice.status}</Badge>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td className={`right ${m.outstanding ? "strong warning-text" : "muted"}`}>
                        {m.outstanding ? inr(m.outstanding) : "Nil"}
                      </td>
                      <td><Badge dot>{m.status}</Badge></td>
                      <td className="right">
                        <IconButton
                          icon="chevronRight"
                          label="View member"
                          size={16}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelected(m.id);
                          }}
                        />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="table-foot">
              <span className="muted">
                Showing {page * PAGE_SIZE + 1}–{Math.min(members.length, (page + 1) * PAGE_SIZE)} of {members.length}
              </span>
              <div className="pager">
                <button disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  <Icon name="chevronRight" size={15} className="flip" /> Prev
                </button>
                <span>{page + 1} / {pageCount}</span>
                <button disabled={page >= pageCount - 1} onClick={() => setPage((p) => p + 1)}>
                  Next <Icon name="chevronRight" size={15} />
                </button>
              </div>
            </div>
          </>
        )}
      </Card>

      <AddMemberModal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        onCreated={() => {
          setAddOpen(false);
          reload(true);
          toast("Member added to the society register");
        }}
      />

      {importOpen && (
        <ImportMembersModal
          onClose={() => setImportOpen(false)}
          onDone={(count) => {
            setImportOpen(false);
            reload(true);
            toast(`${count} member${count === 1 ? "" : "s"} imported from Excel`);
          }}
        />
      )}

      {selected && <MemberDrawer memberId={selected} onClose={() => setSelected(null)} />}
    </div>
  );
}

function ImportMembersModal({ onClose, onDone }) {
  const toast = useToast();
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [result, setResult] = useState(null);

  const pickFile = (picked) => {
    if (!picked) return;
    const name = picked.name.toLowerCase();
    const ok = name.endsWith(".xlsx") || name.endsWith(".xls") || name.endsWith(".csv")
      || ["application/vnd.ms-excel", "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "text/csv"].includes(picked.type);
    if (!ok) return toast("Upload an Excel (.xlsx) or CSV file", "error");
    if (picked.size > 5 * 1024 * 1024) return toast("File must be 5 MB or smaller", "error");
    const reader = new FileReader();
    reader.onload = () => setFile({ name: picked.name, type: picked.type, size: picked.size, dataUrl: reader.result });
    reader.onerror = () => toast("Could not read that file", "error");
    reader.readAsDataURL(picked);
  };

  const submit = async () => {
    if (!file) return toast("Choose an Excel file first", "error");
    setSaving(true);
    try {
      const data = await apiSend("/api/members/import", { file });
      setResult(data);
      if (data.imported) onDone(data.imported);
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
      title="Upload Excel"
      subtitle="Import owners and tenants from an .xlsx or CSV roster."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon="upload" onClick={submit} disabled={saving || !file}>
            {saving ? "Importing…" : "Import members"}
          </Button>
        </>
      }
    >
      <div className="import-excel">
        <p>Use columns <strong>Name</strong> and <strong>Unit</strong>. Optional: Unit type, Occupancy, Email, Phone, Family members, Parking, Status.</p>
        <div className="import-excel-actions">
          <a className="btn btn-ghost btn-sm" href="/api/members/import-template">
            <Icon name="download" size={15} />
            <span>Download template</span>
          </a>
          <button type="button" className="file-picker" onClick={() => fileRef.current?.click()}>
            <span className="file-picker-btn">Choose file</span>
            <em>{file ? file.name : "XLSX, XLS or CSV · max 5 MB"}</em>
          </button>
          <input
            ref={fileRef}
            type="file"
            hidden
            accept=".xlsx,.xls,.csv,application/vnd.ms-excel,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
            onChange={(e) => pickFile(e.target.files?.[0])}
          />
        </div>
        {result?.errors?.length ? (
          <ul className="import-excel-errors">
            {result.errors.slice(0, 6).map((item) => (
              <li key={`${item.line}-${item.error}`}>Row {item.line}: {item.error}</li>
            ))}
          </ul>
        ) : null}
      </div>
    </Modal>
  );
}

function AddMemberModal({ open, onClose, onCreated }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: "",
    unit: "",
    unitType: "2BHK",
    type: "Owner",
    email: "",
    phone: "",
    familyMembers: 2,
    parking: true,
  });
  const [saving, setSaving] = useState(false);
  const [photo, setPhoto] = useState(null);

  const update = (key) => (e) =>
    setForm((f) => ({ ...f, [key]: e.target.type === "checkbox" ? e.target.checked : e.target.value }));

  const pickPhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (!file.type.startsWith("image/")) return toast("Choose an image file", "error");
    try {
      setPhoto(await readFileAsDataUrl(file));
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await apiSend("/api/members", { ...form, photo: photo || undefined });
      setForm({ name: "", unit: "", unitType: "2BHK", type: "Owner", email: "", phone: "", familyMembers: 2, parking: true });
      setPhoto(null);
      onCreated();
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Add a member"
      subtitle="Register an owner or tenant against a unit."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon="check" onClick={submit} disabled={saving}>
            {saving ? "Saving…" : "Add member"}
          </Button>
        </>
      }
    >
      <form className="form-grid" onSubmit={submit}>
        <Field label="Photo (optional)" className="span-2">
          <div className="cell-person">
            <Avatar name={form.name || "New member"} size={48} src={photo?.dataUrl} />
            <input type="file" className="input" accept="image/*" onChange={pickPhoto} />
          </div>
        </Field>
        <Field label="Full name" className="span-2">
          <Input required placeholder="e.g. Ananya Deshpande" value={form.name} onChange={update("name")} />
        </Field>
        <Field label="Unit number">
          <Input required placeholder="e.g. B-402" value={form.unit} onChange={update("unit")} />
        </Field>
        <Field label="Unit type">
          <Select value={form.unitType} onChange={update("unitType")}>
            <option>2BHK</option>
            <option>3BHK</option>
            <option>4BHK</option>
          </Select>
        </Field>
        <Field label="Occupancy">
          <Select value={form.type} onChange={update("type")}>
            <option>Owner</option>
            <option>Tenant</option>
          </Select>
        </Field>
        <Field label="Family members">
          <Input type="number" min="1" max="12" value={form.familyMembers} onChange={update("familyMembers")} />
        </Field>
        <Field label="Email">
          <Input type="email" placeholder="name@example.com" value={form.email} onChange={update("email")} />
        </Field>
        <Field label="Phone">
          <Input placeholder="+91 98765 43210" value={form.phone} onChange={update("phone")} />
        </Field>
        <label className="check-row span-2">
          <input type="checkbox" checked={form.parking} onChange={update("parking")} />
          <span>Allotted a covered parking slot</span>
        </label>
      </form>
    </Modal>
  );
}

function MemberDrawer({ memberId, onClose }) {
  const { data, loading } = useFetch(`/api/members/${memberId}`);
  const toast = useToast();
  const m = data?.member;

  return (
    <Drawer open onClose={onClose} title="Member profile" subtitle={m ? `${m.id} · ${m.unit}` : "Loading…"}>
      {loading && !data ? (
        <LoadingBlock rows={6} />
      ) : data ? (
        <div className="drawer-content">
          <div className="profile-head">
            <Avatar name={m.name} size={56} src={m.photoUrl} />
            <div>
              <h3>{m.name}</h3>
              <p>{m.unitType} · {m.area} sq ft · Block {m.block}</p>
              <div className="profile-badges">
                <Badge dot>{m.status}</Badge>
                <Badge>{m.type}</Badge>
                <Badge tone="gray">Since {m.since}</Badge>
              </div>
            </div>
          </div>

          <div className="profile-stats">
            <div>
              <span>Outstanding</span>
              <strong className={data.outstanding ? "warning-text" : ""}>{inr(data.outstanding)}</strong>
            </div>
            <div>
              <span>Lifetime paid</span>
              <strong>{inr(data.totalPaid, true)}</strong>
            </div>
            <div>
              <span>Payments</span>
              <strong>{data.payments.length}</strong>
            </div>
          </div>

          <div className="profile-contact">
            <span><Icon name="mail" size={15} /> {m.email || "Not provided"}</span>
            <span><Icon name="phone" size={15} /> {m.phone || "Not provided"}</span>
            <span><Icon name="users" size={15} /> {m.familyMembers} residents · {m.parking ? "Parking allotted" : "No parking"}</span>
          </div>

          <div className="drawer-section">
            <div className="drawer-section-head">
              <h4>Invoices</h4>
              <span>{data.invoices.length} total</span>
            </div>
            <ul className="mini-invoices">
              {data.invoices.slice().reverse().slice(0, 6).map((inv) => (
                <li key={inv.id}>
                  <div>
                    <strong>{inv.periodLabel}</strong>
                    <span>{inv.id} · due {fmtDate(inv.dueDate, { day: "numeric", month: "short" })}</span>
                  </div>
                  <div className="mini-invoice-right">
                    <strong>{inr(inv.amount)}</strong>
                    <Badge dot>{inv.status}</Badge>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          <div className="drawer-section">
            <div className="drawer-section-head">
              <h4>Recent payments</h4>
            </div>
            <ul className="mini-payments">
              {data.payments.slice(0, 4).map((p) => (
                <li key={p.id}>
                  <span className="pay-icon"><Icon name="arrowDownLeft" size={15} /></span>
                  <div>
                    <strong>{inr(p.amount)}</strong>
                    <span>{p.method} · {fmtDate(p.date)}</span>
                  </div>
                  <Badge dot>{p.status}</Badge>
                </li>
              ))}
              {!data.payments.length && <li className="muted">No payments recorded yet.</li>}
            </ul>
          </div>

          <div className="drawer-actions">
            <Button variant="outline" icon="send" onClick={() => toast(`Statement for ${m.name} queued for email delivery`)}>
              Send statement
            </Button>
          </div>
        </div>
      ) : (
        <EmptyState title="Member not found" />
      )}
    </Drawer>
  );
}
