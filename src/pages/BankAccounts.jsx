import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { downloadCsv, inr, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, StatCard, useToast,
} from "../components/UI";
import PaymentQr from "../components/PaymentQr";

const TYPES = ["Current", "Savings", "Cash credit", "Escrow"];
const STATUS_TONE = { Active: "green", Dormant: "amber", Closed: "gray" };

const emptyForm = {
  name: "",
  accountNumber: "",
  bankName: "",
  ifsc: "",
  branch: "",
  type: "Current",
  description: "",
  upiId: "",
  primary: false,
  openingBalance: "",
  status: "Active",
};

const money = (value) => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

export default function BankAccounts() {
  const { role } = useRole();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [bank, setBank] = useState("All");
  const [status, setStatus] = useState("All");
  const [creating, setCreating] = useState(false);
  const [editing, setEditing] = useState(null);
  const [confirming, setConfirming] = useState(null);
  const [form, setForm] = useState(emptyForm);
  const [qrSetup, setQrSetup] = useState(null);
  const { data, loading, reload } = useFetch("/api/bank-accounts");

  const accounts = data?.accounts || [];
  const summary = data?.summary || { total: 0, active: 0, balance: 0, openingBalance: 0, banks: 0, primary: null };
  const banks = data?.banks || [];
  const canManage = ["admin", "accountant"].includes(role.key);

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return accounts.filter((account) => {
      const matchBank = bank === "All" || account.bankName === bank;
      const matchStatus = status === "All" || account.status === status;
      const matchSearch =
        !search ||
        `${account.name} ${account.bankName} ${account.branch} ${account.type} ${account.ifsc} ${account.accountNumber} ${account.description}`
          .toLowerCase()
          .includes(search);
      return matchBank && matchStatus && matchSearch;
    });
  }, [accounts, bank, status, query]);

  const openCreate = () => {
    setForm({ ...emptyForm, primary: !accounts.some((a) => a.primary) });
    setCreating(true);
  };

  const openEdit = (account) => {
    setForm({
      name: account.name,
      accountNumber: account.accountNumber,
      bankName: account.bankName,
      ifsc: account.ifsc,
      branch: account.branch || "",
      type: account.type,
      description: account.description || "",
      upiId: account.upiId || "",
      primary: Boolean(account.primary),
      openingBalance: String(account.openingBalance ?? ""),
      status: account.status,
    });
    setEditing(account);
  };

  const closeForm = () => {
    setCreating(false);
    setEditing(null);
    setForm(emptyForm);
  };

  const submit = async (event) => {
    event.preventDefault();
    const payload = { ...form, openingBalance: money(form.openingBalance) };
    try {
      if (editing) {
        await apiSend(`/api/bank-accounts/${editing.id}`, payload, "PATCH");
        toast(`${form.name} updated`);
      } else {
        await apiSend("/api/bank-accounts", payload);
        toast(`${form.name} added`);
      }
      closeForm();
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const openQrSetup = (account) => {
    const target = account || accounts.find((a) => a.primary) || accounts.find((a) => a.status === "Active") || accounts[0];
    setQrSetup({
      accountId: target?.id || "",
      upiId: target?.upiId || "",
      amount: "",
      note: target ? `${target.name} collection` : "Society collection",
      saved: false,
    });
  };

  const qrAccount = accounts.find((a) => a.id === qrSetup?.accountId) || null;

  const saveQrUpi = async () => {
    if (!qrSetup?.accountId) return toast("Select a bank account", "error");
    const upiId = String(qrSetup.upiId || "").trim().toLowerCase();
    if (upiId && !/^[a-z0-9._-]{2,}@[a-z]{2,}$/i.test(upiId)) {
      return toast("Enter a valid UPI ID (e.g. deepkiran@society)", "error");
    }
    try {
      if (upiId) {
        await apiSend(`/api/bank-accounts/${qrSetup.accountId}`, { upiId }, "PATCH");
        toast("UPI ID saved on this account");
        reload(true);
      }
      setQrSetup((s) => ({ ...s, upiId, saved: true }));
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const makePrimary = async (account) => {
    try {
      await apiSend(`/api/bank-accounts/${account.id}/primary`, {}, "POST");
      toast(`${account.name} set as primary account`);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const remove = async () => {
    try {
      await apiSend(`/api/bank-accounts/${confirming.id}`, {}, "DELETE");
      toast(`${confirming.name} removed`);
      setConfirming(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
      setConfirming(null);
    }
  };

  const exportRows = () =>
    downloadCsv(
      "society-bank-accounts.csv",
      accounts.map((account) => ({
        "Account name": account.name,
        "Account number": account.accountNumber,
        Bank: account.bankName,
        Branch: account.branch,
        IFSC: account.ifsc,
        UPI: account.upiId || "",
        Type: account.type,
        "Opening balance": account.openingBalance,
        Balance: account.balance,
        Primary: account.primary ? "Yes" : "No",
        Status: account.status,
        Opened: account.openedOn,
      }))
    );

  return (
    <div className="page">
      <PageHeader
        eyebrow="Society finance"
        title="Bank accounts"
        description="Accounts held by the society — balances, UPI IDs and QR codes for collections."
      >
        <div className="page-head-actions">
          <Button variant="outline" icon="download" onClick={exportRows}>Export accounts</Button>
          {canManage && (
            <Button
              variant="outline"
              icon="qr"
              onClick={() => openQrSetup()}
            >
              Create QR code
            </Button>
          )}
          {canManage && <Button icon="plus" onClick={openCreate}>Add bank account</Button>}
        </div>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Total accounts" value={summary.total} tone="blue" icon="bank" sub={`Across ${summary.banks} banks`} />
        <StatCard label="Active" value={summary.active} tone="green" icon="check" sub="Accepting collections" />
        <StatCard label="Combined balance" value={inr(summary.balance, true)} tone="violet" icon="wallet" sub={`Opening ${inr(summary.openingBalance, true)}`} />
        <StatCard label="Primary account" value={summary.primary ? summary.primary.maskedNumber : "—"} tone="amber" icon="shield" sub={summary.primary ? summary.primary.bankName : "Not set"} />
      </div>

      <Card
        title="Society accounts"
        subtitle="All bank accounts registered for the society"
        action={
          <div className="bank-filters">
            <label className="search-inline">
              <Icon name="search" size={15} />
              <input
                className="search-input"
                placeholder="Search accounts"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            <Select value={bank} onChange={(e) => setBank(e.target.value)} className="bank-filter">
              <option value="All">All banks</option>
              {banks.map((item) => <option key={item}>{item}</option>)}
            </Select>
            <Select value={status} onChange={(e) => setStatus(e.target.value)} className="bank-filter">
              <option value="All">All statuses</option>
              <option>Active</option>
              <option>Dormant</option>
              <option>Closed</option>
            </Select>
          </div>
        }
        bodyClass="flush"
      >
        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={5} /></div>
        ) : !visible.length ? (
          <EmptyState icon="bank" title="No bank accounts here" description="Add an account or adjust the filters." />
        ) : (
          <div className="table-wrap">
            <table className="table table-hover bank-table">
              <thead>
                <tr>
                  <th>Account</th>
                  <th>Bank & branch</th>
                  <th>Account number</th>
                  <th>IFSC</th>
                  <th>Type</th>
                  <th className="right">Balance</th>
                  <th>Status</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((account) => (
                  <tr key={account.id}>
                    <td>
                      <div className="bank-name-cell">
                        <span className="bank-icon">
                          <Icon name="bank" size={16} />
                        </span>
                        <div>
                          <strong>{account.name}</strong>
                          <span className="muted small">
                            {account.upiId ? `UPI ${account.upiId}` : account.primary ? "Primary · default for credits" : account.description || "No description"}
                          </span>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span>{account.bankName}</span>
                      <span className="muted small">{account.branch || "—"}</span>
                    </td>
                    <td className="mono small bank-nowrap">{account.maskedNumber}</td>
                    <td className="mono small bank-nowrap">{account.ifsc}</td>
                    <td><Badge tone="gray">{account.type}</Badge></td>
                    <td className="right mono">{inr(account.balance)}</td>
                    <td>
                      <div className="bank-status-cell">
                        <Badge tone={STATUS_TONE[account.status] || "gray"} dot>{account.status}</Badge>
                        {account.primary && <Badge tone="green">Primary</Badge>}
                      </div>
                    </td>
                    <td className="right">
                      {canManage ? (
                        <div className="row-actions">
                          {account.status === "Active" && (
                            <button className="icon-btn" onClick={() => openQrSetup(account)} aria-label={`Create QR for ${account.name}`} title="Create QR code">
                              <Icon name="qr" size={16} />
                            </button>
                          )}
                          {!account.primary && account.status === "Active" && (
                            <button className="icon-btn" onClick={() => makePrimary(account)} aria-label={`Make ${account.name} primary`} title="Set as primary">
                              <Icon name="check" size={16} />
                            </button>
                          )}
                          <button className="icon-btn" onClick={() => openEdit(account)} aria-label={`Edit ${account.name}`}>
                            <Icon name="settings" size={16} />
                          </button>
                          <button className="icon-btn" onClick={() => setConfirming(account)} aria-label={`Remove ${account.name}`}>
                            <Icon name="close" size={16} />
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

      <Modal
        open={creating || Boolean(editing)}
        onClose={closeForm}
        title={editing ? "Edit bank account" : "Add new bank account"}
        subtitle={editing ? "Update the details of this society account." : "Add a bank account for your society"}
        footer={
          <>
            <Button variant="ghost" onClick={closeForm}>Cancel</Button>
            <Button type="submit" form="bank-form">{editing ? "Save changes" : "Add account"}</Button>
          </>
        }
      >
        <form id="bank-form" className="form-grid" onSubmit={submit}>
          <Field label="Account name *">
            <Input
              placeholder="e.g., Main Account"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              autoFocus
              required
            />
          </Field>
          <Field label="Account number *">
            <Input
              placeholder="e.g., 1234567890"
              inputMode="numeric"
              value={form.accountNumber}
              onChange={(e) => setForm({ ...form, accountNumber: e.target.value.replace(/[^\d]/g, "") })}
              required
            />
          </Field>
          <Field label="Bank name *">
            <Input
              placeholder="e.g., HDFC Bank"
              value={form.bankName}
              onChange={(e) => setForm({ ...form, bankName: e.target.value })}
              required
            />
          </Field>
          <Field label="IFSC code *">
            <Input
              placeholder="e.g., HDFC0001234"
              value={form.ifsc}
              onChange={(e) => setForm({ ...form, ifsc: e.target.value.toUpperCase().replace(/\s/g, "") })}
              maxLength={11}
              required
            />
          </Field>
          <Field label="Branch name">
            <Input
              placeholder="e.g., Main Branch"
              value={form.branch}
              onChange={(e) => setForm({ ...form, branch: e.target.value })}
            />
          </Field>
          <Field label="Account type *">
            <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              {TYPES.map((type) => <option key={type}>{type}</option>)}
            </Select>
          </Field>
          <Field label="UPI ID">
            <Input
              placeholder="e.g., deepkiran@society"
              value={form.upiId}
              onChange={(e) => setForm({ ...form, upiId: e.target.value.trim() })}
            />
          </Field>
          <Field label="Description" className="span-2">
            <Input
              placeholder="Optional description"
              value={form.description}
              onChange={(e) => setForm({ ...form, description: e.target.value })}
            />
          </Field>
          <label className="check-row span-2">
            <input
              type="checkbox"
              checked={form.primary}
              onChange={(e) => setForm({ ...form, primary: e.target.checked })}
            />
            <span>Set as Primary Account (Default for all credits)</span>
          </label>
          <Field label="Opening balance *">
            <Input
              placeholder="0.00"
              inputMode="decimal"
              value={form.openingBalance}
              onChange={(e) => setForm({ ...form, openingBalance: e.target.value })}
              required
            />
          </Field>
          {editing && (
            <Field label="Status">
              <Select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
                <option>Active</option>
                <option>Dormant</option>
                <option>Closed</option>
              </Select>
            </Field>
          )}
        </form>
      </Modal>

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Remove bank account"
        subtitle={confirming?.name}
        size="sm"
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="danger" onClick={remove}>Remove account</Button>
          </>
        }
      >
        <p className="confirm-copy">
          This removes <strong>{confirming?.name}</strong> ({confirming?.maskedNumber}) from the society's account list.
          Historical payment records are not affected.
        </p>
      </Modal>

      <Modal
        open={Boolean(qrSetup)}
        onClose={() => setQrSetup(null)}
        size="lg"
        title="Create a QR code"
        subtitle="Link a bank account or UPI ID, then generate a scan-to-pay code for collections."
        footer={
          <>
            <Button variant="ghost" onClick={() => setQrSetup(null)}>Close</Button>
            <Button icon="save" onClick={saveQrUpi} disabled={!qrSetup?.accountId}>
              Save UPI & generate
            </Button>
          </>
        }
      >
        {qrSetup && (
          <div className="qr-setup">
            <div className="form-grid">
              <Field label="Bank account" className="span-2">
                <Select
                  value={qrSetup.accountId}
                  onChange={(e) => {
                    const next = accounts.find((a) => a.id === e.target.value);
                    setQrSetup((s) => ({
                      ...s,
                      accountId: e.target.value,
                      upiId: next?.upiId || s.upiId,
                      note: next ? `${next.name} collection` : s.note,
                      saved: false,
                    }));
                  }}
                >
                  <option value="">Select an account</option>
                  {accounts.filter((a) => a.status === "Active").map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.name} · {a.bankName} {a.maskedNumber}{a.primary ? " (Primary)" : ""}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="UPI ID">
                <Input
                  placeholder="e.g., deepkiran@society"
                  value={qrSetup.upiId}
                  onChange={(e) => setQrSetup((s) => ({ ...s, upiId: e.target.value, saved: false }))}
                />
              </Field>
              <Field label="Fixed amount (optional)">
                <Input
                  placeholder="Leave blank for any amount"
                  inputMode="decimal"
                  value={qrSetup.amount}
                  onChange={(e) => setQrSetup((s) => ({ ...s, amount: e.target.value }))}
                />
              </Field>
              <Field label="Payment note" className="span-2">
                <Input
                  placeholder="Shown on the UPI payment screen"
                  value={qrSetup.note}
                  onChange={(e) => setQrSetup((s) => ({ ...s, note: e.target.value }))}
                />
              </Field>
            </div>

            {qrAccount && (
              <div className="qr-setup-account">
                <span className="bank-icon"><Icon name="bank" size={16} /></span>
                <div>
                  <strong>{qrAccount.name}</strong>
                  <span>{qrAccount.bankName} · {qrAccount.maskedNumber} · {qrAccount.ifsc}</span>
                </div>
                {qrAccount.primary && <Badge tone="green">Primary</Badge>}
              </div>
            )}

            {qrSetup.accountId && (qrSetup.saved || qrAccount?.upiId || qrSetup.upiId) ? (
              <PaymentQr
                lockAccount
                accountId={qrSetup.accountId}
                amount={Number(qrSetup.amount) || undefined}
                note={qrSetup.note || `${qrAccount?.name || "Society"} collection`}
              />
            ) : (
              <div className="info-box">
                <Icon name="qr" size={16} />
                <p>Add a UPI ID for this account, then save to generate a QR residents can scan from any UPI app.</p>
              </div>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
