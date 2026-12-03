import { useMemo, useRef, useState } from "react";
import { apiSend } from "../api";
import { fmtDate, inr, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, ProgressBar, Select, StatCard, Tabs, useToast,
} from "../components/UI";

const TONE = { Pending: "amber", Approved: "blue", Paid: "green", Rejected: "red" };
const FALLBACK_CATEGORIES = ["General", "Repairs", "Office"];
const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];
const MAX_RECEIPT = 5 * 1024 * 1024;

const todayIso = () => new Date().toISOString().slice(0, 10);

const amount2 = (value) => {
  const n = Number(value);
  if (!Number.isFinite(n)) return "₹0";
  return `₹${n.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;
};

const fileSize = (bytes) => {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(n / 1024))} KB`;
};

const emptyForm = () => ({
  baseAmount: "",
  gstRate: "0",
  date: todayIso(),
  category: "",
  vendorMode: "select",
  vendor: "",
  description: "",
  bankAccountId: "",
  requestedBy: "",
  receipt: null,
  existingReceipt: null,
  removeReceipt: false,
});

export default function Expenses() {
  const { role } = useRole();
  const toast = useToast();
  const [tab, setTab] = useState("All");
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [settling, setSettling] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [addingCategory, setAddingCategory] = useState(false);
  const [newCategory, setNewCategory] = useState("");
  const [savingCategory, setSavingCategory] = useState(false);
  const [settle, setSettle] = useState({ bankAccountId: "", date: todayIso(), receipt: null });
  const receiptRef = useRef(null);
  const settleReceiptRef = useRef(null);
  const { data, loading, reload } = useFetch("/api/expenses");

  const claims = data?.claims || [];
  const categories = data?.categories?.length ? data.categories : FALLBACK_CATEGORIES;
  const accounts = data?.accounts || [];
  const vendors = data?.vendors || [];
  const defaultCategory = categories.includes("Repairs") ? "Repairs" : categories[0];
  const summary = data?.summary || {
    total: 0, pending: 0, pendingAmount: 0, approved: 0, approvedAmount: 0,
    paid: 0, paidAmount: 0, rejected: 0, totalAmount: 0, categories: {},
  };
  const canApprove = ["admin", "chairman", "accountant"].includes(role.key);
  const statuses = ["All", "Pending", "Approved", "Paid", "Rejected"];
  const countFor = (status) => (status === "All" ? summary.total : summary[status.toLowerCase()] || 0);

  const base = Number(form.baseAmount) || 0;
  const gstRate = Number(form.gstRate) || 0;
  const gstAmount = Math.round(base * gstRate) / 100;
  const total = Math.round((base + gstAmount) * 100) / 100;

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return claims.filter((claim) => {
      const matchTab = tab === "All" || claim.status === tab;
      const matchSearch = !search || `${claim.title} ${claim.vendor} ${claim.category} ${claim.requestedBy} ${claim.description || ""}`.toLowerCase().includes(search);
      return matchTab && matchSearch;
    });
  }, [claims, tab, query]);

  const topCategories = Object.entries(summary.categories)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 6);
  const maxCategory = topCategories[0]?.[1] || 1;

  const openCreate = () => {
    setEditing(null);
    setForm({
      ...emptyForm(),
      category: defaultCategory || "",
      requestedBy: role.person,
    });
    setAddingCategory(false);
    setNewCategory("");
    setCreating(true);
  };

  const openEdit = (claim) => {
    setCreating(false);
    setAddingCategory(false);
    setNewCategory("");
    setEditing(claim);
    setForm({
      ...emptyForm(),
      baseAmount: String(claim.baseAmount ?? claim.amount ?? ""),
      gstRate: String(claim.gstRate ?? 0),
      date: claim.date || todayIso(),
      category: claim.category || defaultCategory || "",
      vendorMode: vendors.includes(claim.vendor) ? "select" : "manual",
      vendor: claim.vendor === "Not specified" ? "" : claim.vendor || "",
      description: claim.description || claim.title || "",
      bankAccountId: claim.bankAccountId || "",
      requestedBy: claim.requestedBy || role.person,
      existingReceipt: claim.receiptUrl ? { name: claim.receiptName, url: claim.receiptUrl } : null,
    });
  };

  const closeForm = () => {
    setCreating(false);
    setEditing(null);
    setAddingCategory(false);
    setNewCategory("");
    setForm(emptyForm());
  };

  const pickReceipt = (file, target) => {
    if (!file) return;
    if (!RECEIPT_TYPES.includes(file.type)) {
      return toast("Receipt must be a JPG, PNG, WEBP, GIF or PDF file", "error");
    }
    if (file.size > MAX_RECEIPT) {
      return toast("Receipt must be 5 MB or smaller", "error");
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (target === "settle") {
        setSettle((prev) => ({ ...prev, receipt: { name: file.name, type: file.type, size: file.size, dataUrl: reader.result } }));
      } else {
        setForm((prev) => ({ ...prev, receipt: { name: file.name, type: file.type, size: file.size, dataUrl: reader.result } }));
      }
    };
    reader.onerror = () => toast("Could not read that file", "error");
    reader.readAsDataURL(file);
  };

  const addCategory = async () => {
    const name = newCategory.trim();
    if (name.length < 2) return toast("Category name must be at least 2 characters", "error");
    setSavingCategory(true);
    try {
      const created = await apiSend("/api/expense-categories", { name, description: "" });
      setForm((prev) => ({ ...prev, category: created.category.name }));
      setAddingCategory(false);
      setNewCategory("");
      toast(`${created.category.name} category added`);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSavingCategory(false);
    }
  };

  const move = async (claim, status) => {
    try {
      await apiSend(`/api/expenses/${claim.id}`, { status, approvedBy: role.person }, "PATCH");
      toast(`${claim.title} — ${status.toLowerCase()}`);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const create = async (event) => {
    event.preventDefault();
    if (!form.description.trim()) return toast("Add a description for this expense", "error");
    if (!Number(form.baseAmount)) return toast("Enter a base amount above zero", "error");
    const payload = {
      title: form.description.trim(),
      description: form.description.trim(),
      category: form.category || defaultCategory,
      vendor: form.vendor,
      baseAmount: base,
      gstRate,
      amount: total,
      date: form.date,
      requestedBy: form.requestedBy || role.person,
      receipt: form.receipt,
    };
    const originalAccount = editing?.bankAccountId || "";
    if (!editing || (form.bankAccountId || "") !== originalAccount) {
      payload.bankAccountId = form.bankAccountId || null;
    }
    if (editing && form.removeReceipt) payload.removeReceipt = true;
    try {
      if (editing) {
        const updated = await apiSend(`/api/expenses/${editing.id}`, payload, "PATCH");
        toast(
          updated.status === "Paid"
            ? "Expense updated and paid from bank account"
            : "Expense updated",
        );
      } else {
        await apiSend("/api/expenses", payload);
        toast(form.bankAccountId ? "Expense recorded and paid from bank account" : "Expense added and awaiting approval");
      }
      closeForm();
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const remove = async () => {
    try {
      await apiSend(`/api/expenses/${confirming.id}`, null, "DELETE");
      toast(`${confirming.title} removed`);
      setConfirming(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
      setConfirming(null);
    }
  };

  const openSettle = (claim) => {
    setSettle({
      bankAccountId: claim.bankAccountId || accounts.find((a) => a.primary)?.id || "",
      date: todayIso(),
      receipt: null,
    });
    setSettling(claim);
  };

  const settleClaim = async () => {
    if (!settle.bankAccountId) return toast("Select a bank account to pay from", "error");
    try {
      await apiSend(`/api/expenses/${settling.id}`, {
        status: "Paid",
        approvedBy: role.person,
        bankAccountId: settle.bankAccountId,
        paidOn: settle.date,
        receipt: settle.receipt,
      }, "PATCH");
      toast(`${settling.title} marked paid from bank account`);
      setSettling(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const selectedAccount = accounts.find((a) => a.id === form.bankAccountId);

  return (
    <div className="page">
      <PageHeader
        eyebrow="Finance & approvals"
        title="Expense approvals"
        description="Vendor bills and society spend — submit, approve, reject and mark paid with a clear audit trail."
      >
        {canApprove && (
          <Button icon="plus" onClick={openCreate}>Raise expense</Button>
        )}
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Pending approval" value={summary.pending} tone="amber" icon="clock" sub={`${inr(summary.pendingAmount)} awaiting decision`} />
        <StatCard label="Paid" value={inr(summary.paidAmount)} tone="green" icon="wallet" sub={`${summary.paid} settled from bank`} />
        <StatCard label="Approved, unpaid" value={summary.approved} tone="blue" icon="check" sub={`${inr(summary.approvedAmount)} ready to pay`} />
        <StatCard label="Total spend" value={inr(summary.totalAmount)} tone="violet" icon="receipt" sub={`${summary.total} claims on record`} />
      </div>

      <div className="expense-layout">
        <Card
          title="Expense register"
          subtitle={canApprove ? "Approve pending claims or settle approved invoices." : "Track society spending and approval status."}
          bodyClass="flush"
        >
          <div className="toolbar toolbar-wrap card-toolbar">
            <Tabs
              value={tab}
              onChange={setTab}
              items={statuses.map((status) => ({ key: status, label: status, count: countFor(status) }))}
            />
            <div className="input-icon">
              <Icon name="search" size={16} />
              <Input placeholder="Search expense or vendor" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          </div>

          {loading && !data ? (
            <div className="pad"><LoadingBlock rows={6} /></div>
          ) : !visible.length ? (
            <EmptyState icon="receipt" title="No expenses here" description="Claims for this view will appear here." />
          ) : (
            <div className="table-wrap">
              <table className="table table-hover">
                <thead>
                  <tr>
                    <th>Expense</th>
                    <th>Vendor</th>
                    <th>Requested by</th>
                    <th className="right">Amount</th>
                    <th>Status</th>
                    <th className="right">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((claim) => (
                    <tr key={claim.id}>
                      <td>
                        <strong>{claim.title}</strong>
                        <div className="cell-sub">{claim.category} · {claim.id}</div>
                        {claim.receiptUrl && (
                          <a className="receipt-link" href={claim.receiptUrl} target="_blank" rel="noreferrer">
                            <Icon name="paperclip" size={12} />
                            {claim.receiptName || "Receipt"}
                          </a>
                        )}
                      </td>
                      <td>
                        {claim.vendor}
                        <div className="cell-sub mono">{fmtDate(claim.date)}</div>
                      </td>
                      <td>
                        {claim.requestedBy}
                        {claim.approvedBy && <div className="cell-sub">Approved by {claim.approvedBy}</div>}
                      </td>
                      <td className="right mono strong">
                        {inr(claim.amount)}
                        {Number(claim.gstRate) > 0 && (
                          <div className="cell-sub">incl. {claim.gstRate}% GST</div>
                        )}
                      </td>
                      <td>
                        <Badge tone={TONE[claim.status]} dot>{claim.status}</Badge>
                        {claim.paidOn && <div className="cell-sub">Paid {fmtDate(claim.paidOn)}</div>}
                        {claim.bankAccountName && <div className="cell-sub">{claim.bankAccountName}</div>}
                      </td>
                      <td className="right nowrap">
                        {canApprove && claim.status === "Pending" && (
                          <>
                            <Button size="sm" variant="subtle" onClick={() => move(claim, "Approved")}>Approve</Button>
                            <Button size="sm" variant="ghost" onClick={() => move(claim, "Rejected")}>Reject</Button>
                          </>
                        )}
                        {canApprove && claim.status === "Approved" && (
                          <Button size="sm" variant="subtle" onClick={() => openSettle(claim)}>Pay from bank</Button>
                        )}
                        {canApprove ? (
                          <div className="row-actions expense-actions">
                            <button
                              type="button"
                              className="icon-btn"
                              onClick={() => openEdit(claim)}
                              aria-label={`Edit ${claim.title}`}
                              title="Edit expense"
                            >
                              <Icon name="edit" size={15} />
                            </button>
                            <button
                              type="button"
                              className="icon-btn danger"
                              onClick={() => setConfirming(claim)}
                              aria-label={`Remove ${claim.title}`}
                              title="Remove expense"
                            >
                              <Icon name="trash" size={15} />
                            </button>
                          </div>
                        ) : (
                          <span className="muted small">—</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Spend by category" subtitle="All claims, including pending and paid.">
          <div className="category-list">
            {topCategories.map(([name, amount]) => (
              <div key={name} className="category-row">
                <div className="category-top">
                  <span>{name}</span>
                  <strong className="mono">{inr(amount)}</strong>
                </div>
                <ProgressBar value={Math.round((amount / maxCategory) * 100)} tone="green" />
              </div>
            ))}
          </div>
          <div className="expense-legend">
            <div><span className="legend-dot dot-amber" /> {summary.pending} pending</div>
            <div><span className="legend-dot dot-blue" /> {summary.approved} approved</div>
            <div><span className="legend-dot dot-green" /> {summary.rejected ? `${summary.rejected} rejected` : "All others paid"}</div>
          </div>
        </Card>
      </div>

      <Modal
        open={creating || Boolean(editing)}
        onClose={closeForm}
        title={editing ? "Edit expense" : "Add new expense"}
        subtitle={editing ? "Update this claim — bank balances adjust automatically." : "Record a new expense for your society."}
        size="lg"
        footer={
          <>
            <Button variant="ghost" onClick={closeForm}>Cancel</Button>
            <Button type="submit" form="expense-create" icon={editing ? "check" : "plus"}>
              {editing ? "Save changes" : "Add expense"}
            </Button>
          </>
        }
      >
        <form id="expense-create" className="form-grid expense-form" onSubmit={create}>
          <Field label="Base amount (₹) *">
            <Input
              type="number"
              min="0"
              step="0.01"
              placeholder="0.00"
              value={form.baseAmount}
              onChange={(e) => setForm({ ...form, baseAmount: e.target.value })}
              required
            />
          </Field>
          <Field label="GST %">
            <Input
              type="number"
              min="0"
              max="100"
              step="0.01"
              placeholder="0"
              value={form.gstRate}
              onChange={(e) => setForm({ ...form, gstRate: e.target.value })}
            />
          </Field>
          <Field label="GST amount">
            <Input value={amount2(gstAmount)} readOnly tabIndex={-1} className="computed" />
          </Field>
          <Field label="Total amount">
            <Input value={amount2(total)} readOnly tabIndex={-1} className="computed" />
          </Field>

          <Field label="Date *">
            <Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })} required />
          </Field>
          <Field
            label={
              <span className="field-label-row">
                Category
                <button type="button" className="inline-link tiny-link" onClick={() => setAddingCategory((v) => !v)}>
                  {addingCategory ? "Cancel" : "+ Add new category"}
                </button>
              </span>
            }
          >
            <Select value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })}>
              {categories.map((c) => <option key={c}>{c}</option>)}
            </Select>
          </Field>
          {addingCategory && (
            <div className="inline-add span-2">
              <Input
                placeholder="New category name"
                value={newCategory}
                onChange={(e) => setNewCategory(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    addCategory();
                  }
                }}
              />
              <Button size="sm" variant="subtle" onClick={addCategory} disabled={savingCategory}>
                {savingCategory ? "Adding…" : "Add category"}
              </Button>
            </div>
          )}

          <Field
            label={
              <span className="field-label-row">
                Vendor
                <span className="vendor-mode">
                  <button
                    type="button"
                    className={form.vendorMode === "select" ? "mode-link active" : "mode-link"}
                    onClick={() => setForm({ ...form, vendorMode: "select", vendor: "" })}
                  >
                    Select vendor
                  </button>
                  <i />
                  <button
                    type="button"
                    className={form.vendorMode === "manual" ? "mode-link active" : "mode-link"}
                    onClick={() => setForm({ ...form, vendorMode: "manual" })}
                  >
                    Enter manually
                  </button>
                </span>
              </span>
            }
            className="span-2"
          >
            {form.vendorMode === "select" ? (
              <Select value={form.vendor} onChange={(e) => setForm({ ...form, vendor: e.target.value })}>
                <option value="">Select vendor</option>
                {vendors.map((v) => <option key={v}>{v}</option>)}
              </Select>
            ) : (
              <Input
                placeholder="Vendor or service provider"
                value={form.vendor}
                onChange={(e) => setForm({ ...form, vendor: e.target.value })}
              />
            )}
          </Field>

          <Field
            label="Paid from bank account (optional)"
            hint={
              selectedAccount
                ? `Will be recorded as paid · Available ${inr(selectedAccount.balance)}`
                : "Select if paid from society bank account"
            }
            className="span-2"
          >
            <Select value={form.bankAccountId} onChange={(e) => setForm({ ...form, bankAccountId: e.target.value })}>
              <option value="">Do not pay now — send for approval</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.bankName} {account.maskedNumber} — {inr(account.balance)}
                </option>
              ))}
            </Select>
          </Field>

          <Field label="Description *" className="span-2">
            <textarea
              className="input textarea"
              rows="3"
              placeholder="Enter expense description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
              required
            />
          </Field>

          <Field label="Receipt / invoice" hint="Upload receipt or invoice (JPG, PNG, WEBP or PDF up to 5 MB)" className="span-2">
            <input
              ref={receiptRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
              hidden
              onChange={(e) => {
                pickReceipt(e.target.files?.[0], "form");
                e.target.value = "";
              }}
            />
            {form.receipt ? (
              <div className="receipt-chip">
                <span className="receipt-chip-icon"><Icon name="file" size={16} /></span>
                <div className="receipt-chip-copy">
                  <strong>{form.receipt.name}</strong>
                  <span>{fileSize(form.receipt.size)} · ready to upload</span>
                </div>
                <button type="button" className="icon-btn tiny" onClick={() => setForm({ ...form, receipt: null })} aria-label="Remove receipt">
                  <Icon name="close" size={14} />
                </button>
              </div>
            ) : form.existingReceipt && !form.removeReceipt ? (
              <div className="receipt-chip">
                <span className="receipt-chip-icon"><Icon name="file" size={16} /></span>
                <div className="receipt-chip-copy">
                  <a href={form.existingReceipt.url} target="_blank" rel="noreferrer">{form.existingReceipt.name || "Attached receipt"}</a>
                  <span>Currently attached</span>
                </div>
                <button
                  type="button"
                  className="icon-btn tiny danger"
                  onClick={() => setForm({ ...form, removeReceipt: true })}
                  aria-label="Remove existing receipt"
                  title="Remove existing receipt"
                >
                  <Icon name="trash" size={13} />
                </button>
              </div>
            ) : (
              <button type="button" className="receipt-picker" onClick={() => receiptRef.current?.click()}>
                <Icon name="upload" size={16} />
                {form.existingReceipt && form.removeReceipt ? "Choose replacement file" : "Choose file"}
                <span className="receipt-picker-name">No file chosen</span>
              </button>
            )}
          </Field>
        </form>
      </Modal>

      <Modal
        open={Boolean(settling)}
        onClose={() => setSettling(null)}
        title="Pay expense from bank"
        subtitle={settling ? `${settling.title} · ${inr(settling.amount)}` : ""}
        footer={
          <>
            <Button variant="ghost" onClick={() => setSettling(null)}>Cancel</Button>
            <Button onClick={settleClaim} icon="check">Mark as paid</Button>
          </>
        }
      >
        <div className="form-grid">
          <Field label="Pay from bank account *" hint="The amount is debited from this account." className="span-2">
            <Select value={settle.bankAccountId} onChange={(e) => setSettle({ ...settle, bankAccountId: e.target.value })}>
              <option value="">Select bank account</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name} · {account.bankName} {account.maskedNumber} — {inr(account.balance)}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Payment date">
            <Input type="date" value={settle.date} onChange={(e) => setSettle({ ...settle, date: e.target.value })} />
          </Field>
          <Field label="Receipt / invoice">
            <input
              ref={settleReceiptRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
              hidden
              onChange={(e) => {
                pickReceipt(e.target.files?.[0], "settle");
                e.target.value = "";
              }}
            />
            <button type="button" className="receipt-picker compact" onClick={() => settleReceiptRef.current?.click()}>
              <Icon name="upload" size={15} />
              {settle.receipt ? "Replace file" : "Attach file"}
            </button>
          </Field>
          {settle.receipt && (
            <div className="receipt-chip span-2">
              <span className="receipt-chip-icon"><Icon name="file" size={16} /></span>
              <div className="receipt-chip-copy">
                <strong>{settle.receipt.name}</strong>
                <span>{fileSize(settle.receipt.size)}</span>
              </div>
              <button type="button" className="icon-btn tiny" onClick={() => setSettle({ ...settle, receipt: null })} aria-label="Remove receipt">
                <Icon name="close" size={14} />
              </button>
            </div>
          )}
        </div>
      </Modal>

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Remove expense"
        subtitle="This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="dark" onClick={remove}>Remove expense</Button>
          </>
        }
      >
        {confirming && (
          <p className="confirm-copy">
            Remove <strong>{confirming.title}</strong> ({confirming.id})?
            {confirming.status === "Paid" && confirming.bankAccountId ? (
              <> It was paid from <strong>{confirming.bankAccountName}</strong>, so <strong>{inr(confirming.amount)}</strong> will be refunded to that account.</>
            ) : confirming.status === "Paid" ? (
              <> It is already marked paid, so removing it will not change any bank balance.</>
            ) : (
              <> The claim and its approval history will be permanently removed.</>
            )}
          </p>
        )}
      </Modal>
    </div>
  );
}
