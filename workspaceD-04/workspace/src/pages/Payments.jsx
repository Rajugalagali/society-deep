import { useEffect, useMemo, useRef, useState } from "react";
import { downloadCsv, fmtDate, fmtDateDMY, inr, useFetch } from "../utils";
import { apiSend, downloadPaymentReceipt } from "../api";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Avatar,
  Badge,
  Button,
  Card,
  DateRangeModal,
  EmptyState,
  Field,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Select,
  StatCard,
  Tabs,
  useToast,
} from "../components/UI";
import { MiniBars } from "../components/Charts";
import PaymentQr from "../components/PaymentQr";

const METHODS = ["UPI", "Net Banking", "Credit Card", "Cash"];
const METHOD_ICONS = { UPI: "phone", "Net Banking": "bank", "Credit Card": "creditCard", Cash: "receipt" };
const PAGE_SIZE = 12;
const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];
const MAX_RECEIPT = 5 * 1024 * 1024;

export default function Payments() {
  const { role } = useRole();
  const isMember = Boolean(role.memberId);
  const [filter, setFilter] = useState("All");
  const [search, setSearch] = useState("");
  const [recordOpen, setRecordOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [page, setPage] = useState(0);
  const toast = useToast();
  const { data, loading, reload } = useFetch("/api/payments");

  const all = data?.payments || [];
  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return all.filter((p) => {
      const matchesMethod = filter === "All" || p.method === filter;
      const matchesSearch =
        !q ||
        p.memberName.toLowerCase().includes(q) ||
        p.unit.toLowerCase().includes(q) ||
        p.reference.toLowerCase().includes(q) ||
        p.id.toLowerCase().includes(q);
      return matchesMethod && matchesSearch;
    });
  }, [all, filter, search]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const visible = rows.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  useEffect(() => {
    setPage(0);
  }, [filter, search]);

  const methodStats = useMemo(
    () =>
      METHODS.map((method) => {
        const subset = all.filter((p) => p.method === method);
        return {
          label: method,
          value: subset.reduce((s, p) => s + p.amount, 0),
          display: inr(subset.reduce((s, p) => s + p.amount, 0), true),
          count: subset.length,
        };
      }),
    [all]
  );

  const total = all.reduce((s, p) => s + p.amount, 0);
  const thisMonth = all.filter((p) => p.date.startsWith("2026-10"));
  const avg = all.length ? Math.round(total / all.length) : 0;

  const exportPayments = (from, to) => {
    const list = all.filter((p) => {
      const d = String(p.date || "").slice(0, 10);
      if (!d) return false;
      if (from && d < from) return false;
      if (to && d > to) return false;
      return true;
    });
    if (!list.length) {
      toast("No payments in that date range", "error");
      return false;
    }
    downloadCsv(
      `deep-kiran-payments-${fmtDateDMY(from)}-to-${fmtDateDMY(to)}.csv`,
      list.map((p) => ({
        Payment: p.id,
        Member: p.memberName,
        Unit: p.unit,
        Invoice: p.invoiceId,
        Period: p.periodLabel,
        Method: p.method,
        Date: fmtDateDMY(p.date),
        Reference: p.reference,
        Amount: p.amount,
        Status: p.status,
      }))
    );
    toast(`Exported ${list.length} payment${list.length === 1 ? "" : "s"}`);
    return true;
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow={isMember ? "My payments" : "Payment collection"}
        title="Payments"
        description={isMember ? "Receipts for maintenance you have paid — download cash slips and digital confirmations." : "Every rupee received across UPI, cards, bank transfers and cash — recorded and traceable."}
      >
        <Button variant="outline" icon="download" onClick={() => setExportOpen(true)}>Export ledger</Button>
        <Button icon="plus" onClick={() => setRecordOpen(true)}>Record payment</Button>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Total collected" value={inr(total, true)} tone="green" icon="wallet" sub={`${all.length} successful receipts`} />
        <StatCard label="Collected in October" value={inr(thisMonth.reduce((s, p) => s + p.amount, 0), true)} tone="blue" icon="calendar" sub={`${thisMonth.length} payments this month`} />
        <StatCard label="Average receipt" value={inr(avg)} tone="violet" icon="chart" sub="Across all payment modes" />
        <StatCard label="Digital share" value={`${Math.round((all.filter((p) => p.method !== "Cash").length / Math.max(1, all.length)) * 100)}%`} tone="amber" icon="creditCard" sub="UPI, cards & net banking" />
      </div>

      <div className="grid grid-ledger">
        <Card bodyClass="flush">
          <div className="toolbar toolbar-wrap">
            <Tabs
              value={filter}
              onChange={setFilter}
              items={["All", ...METHODS].map((m) => ({
                key: m,
                label: m,
                count: m === "All" ? all.length : all.filter((p) => p.method === m).length,
              }))}
            />
            <div className="search-field search-sm">
              <Icon name="search" size={15} />
              <input placeholder="Search receipt, member or reference" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>

          {loading && !data ? (
            <div className="pad"><LoadingBlock rows={8} /></div>
          ) : !rows.length ? (
            <EmptyState icon="wallet" title="No payments found" description="No receipts match the current filters." />
          ) : (
            <div className="table-wrap">
              <table className="table table-hover">
                <thead>
                   <tr>
                     <th>Receipt</th>
                     <th>Member</th>
                     <th>Method</th>
                     <th>Date</th>
                     <th className="right">Amount</th>
                     <th>Status</th>
                     <th></th>
                   </tr>
                </thead>
                <tbody>
                  {visible.map((p) => (
                    <tr key={p.id}>
                      <td>
                        <strong className="mono">{p.id}</strong>
                        <div className="cell-sub mono">{p.reference}</div>
                      </td>
                      <td>
                        <div className="cell-person">
                          <Avatar name={p.memberName} size={32} />
                          <div>
                            <strong>{p.memberName}</strong>
                            <span>{p.unit} · {p.periodLabel}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="method with-icon">
                          <Icon name={METHOD_ICONS[p.method] || "wallet"} size={14} /> {p.method}
                        </span>
                      </td>
                      <td className="muted">{fmtDate(p.date)}</td>
                       <td className="right strong">{inr(p.amount)}</td>
                       <td><Badge dot>{p.status}</Badge></td>
                       <td className="right">
                         {p.id ? (
                           <button type="button" className="receipt-link" onClick={() => downloadPaymentReceipt(p)}>
                             <Icon name="download" size={13} /> PDF
                           </button>
                         ) : null}
                       </td>
                     </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          {rows.length > 0 && (
            <div className="table-foot">
              <span className="muted">
                Showing {page * PAGE_SIZE + 1}–{Math.min(rows.length, (page + 1) * PAGE_SIZE)} of {rows.length} receipts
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
          )}
        </Card>

        <div className="side-stack">
          <Card title="Split by method" subtitle="Lifetime collection">
            <MiniBars items={methodStats} />
          </Card>
          {!isMember && (
            <Card title="Collection workflow" subtitle="How a payment is processed">
              <ol className="flow">
                <li>
                  <span>1</span>
                  <div><strong>Member pays</strong><p>Via UPI, card, net banking or at the society office.</p></div>
                </li>
                <li>
                  <span>2</span>
                  <div><strong>Receipt is issued</strong><p>The invoice is marked paid and a receipt is generated instantly.</p></div>
                </li>
                <li>
                  <span>3</span>
                  <div><strong>Bank matching</strong><p>Each receipt is matched with the society bank statement.</p></div>
                </li>
              </ol>
            </Card>
          )}
        </div>
      </div>

      {exportOpen && (
        <DateRangeModal
          dates={all.map((p) => p.date)}
          title="Export ledger"
          copy="Payments from {from} to {to} will be exported."
          onClose={() => setExportOpen(false)}
          onExport={(from, to) => {
            if (exportPayments(from, to)) setExportOpen(false);
          }}
        />
      )}

      <RecordPaymentModal
        open={recordOpen}
        memberView={isMember}
        onClose={() => setRecordOpen(false)}
        onDone={(msg, payment) => {
          toast(msg);
          setRecordOpen(false);
          reload(true);
          if (payment?.receiptUrl) downloadPaymentReceipt(payment);
        }}
      />
    </div>
  );
}

function RecordPaymentModal({ open, onClose, onDone, memberView = false }) {
  const toast = useToast();
  const { data, reload } = useFetch("/api/invoices");
  const [invoiceId, setInvoiceId] = useState("");
  const [method, setMethod] = useState("UPI");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [reference, setReference] = useState("");
  const [receipt, setReceipt] = useState(null);
  const [saving, setSaving] = useState(false);
  const receiptRef = useRef(null);

  const unpaid = (data?.invoices || []).filter((i) => i.status !== "Paid");
  const selected = unpaid.find((i) => i.id === invoiceId);

  useEffect(() => {
    if (open) {
      reload(true);
      setReceipt(null);
    }
  }, [open, reload]);

  const pickReceipt = (file) => {
    if (!file) return;
    if (!RECEIPT_TYPES.includes(file.type)) {
      return toast("Receipt must be a JPG, PNG, WEBP, GIF or PDF file", "error");
    }
    if (file.size > MAX_RECEIPT) {
      return toast("Receipt must be 5 MB or smaller", "error");
    }
    const reader = new FileReader();
    reader.onload = () => setReceipt({ name: file.name, type: file.type, size: file.size, dataUrl: reader.result });
    reader.onerror = () => toast("Could not read that file", "error");
    reader.readAsDataURL(file);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!invoiceId) return toast("Select an invoice to settle", "error");
    if (method === "Cash" && !receipt) return toast("Upload the cash receipt to file against the bank", "error");
    setSaving(true);
    try {
      const res = await apiSend("/api/payments", {
        invoiceId,
        method,
        date,
        reference,
        receipt: method === "Cash" ? receipt : undefined,
      });
      onDone(
        method === "Cash"
          ? `${inr(selected.amount)} received from ${selected.memberName}. Cash receipt issued.`
          : `${inr(selected.amount)} received from ${selected.memberName}`,
        res.payment
      );
      setInvoiceId("");
      setReference("");
      setReceipt(null);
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
      size="lg"
      title="Record a payment"
      subtitle={memberView
        ? "Pay an outstanding maintenance invoice. Scan the society UPI QR or upload a cash slip."
        : "Apply a receipt against an outstanding maintenance invoice. Scan the society UPI QR when collecting digitally."}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon={memberView ? "wallet" : "check"} onClick={submit} disabled={saving || !invoiceId}>
            {saving ? (memberView ? "Processing…" : "Recording…") : memberView ? "Pay now" : "Record payment"}
          </Button>
        </>
      }
    >
      <form className="form-grid" onSubmit={submit}>
        <Field label="Outstanding invoice" className="span-2">
          <Select value={invoiceId} onChange={(e) => setInvoiceId(e.target.value)} required>
            <option value="">Select an invoice</option>
            {unpaid.map((i) => (
              <option key={i.id} value={i.id}>
                {i.id} — {i.memberName} ({i.unit}) — {inr(i.amount)}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Amount">
          <Input readOnly value={selected ? inr(selected.amount) : "—"} />
        </Field>
        <Field label="Payment method">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {METHODS.map((m) => <option key={m}>{m}</option>)}
          </Select>
        </Field>
        <Field label="Received on">
          <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
        </Field>
        <Field label="Reference (optional)">
          <Input placeholder="UTR / cheque / receipt no." value={reference} onChange={(e) => setReference(e.target.value)} />
        </Field>
      </form>
      {(method === "UPI" || method === "Net Banking") && (
        <PaymentQr
          amount={selected?.amount}
          note={selected ? `${selected.id} ${selected.unit}` : "Society maintenance"}
        />
      )}
      {method === "Cash" && (
        <>
          <Field label="Cash receipt *" hint="JPG, PNG, WEBP, GIF or PDF · max 5 MB. Filed in Documents and matched to the bank.">
            <input
              ref={receiptRef}
              type="file"
              accept="image/jpeg,image/png,image/webp,image/gif,application/pdf"
              hidden
              onChange={(e) => {
                pickReceipt(e.target.files?.[0]);
                e.target.value = "";
              }}
            />
            {receipt ? (
              <div className="receipt-chip">
                <span className="receipt-chip-icon"><Icon name="file" size={16} /></span>
                <div className="receipt-chip-copy">
                  <strong>{receipt.name}</strong>
                  <span>Ready to file against the bank</span>
                </div>
                <button type="button" className="icon-btn tiny" onClick={() => setReceipt(null)} aria-label="Remove receipt">
                  <Icon name="close" size={13} />
                </button>
              </div>
            ) : (
              <button type="button" className="receipt-picker" onClick={() => receiptRef.current?.click()}>
                <Icon name="upload" size={16} />
                Choose file
                <span className="receipt-picker-name">No file chosen</span>
              </button>
            )}
          </Field>
          <div className="info-box">
            <Icon name="receipt" size={16} />
            <p>The uploaded slip is stored with this cash payment and listed in Documents for bank matching.</p>
          </div>
        </>
      )}
      {selected && (
        <div className="info-box">
          <Icon name="invoice" size={16} />
          <p>
            <strong>{selected.periodLabel}</strong> maintenance for {selected.unit}. Due {fmtDate(selected.dueDate)}.
            The invoice will be marked paid and queued for bank reconciliation.
          </p>
        </div>
      )}
    </Modal>
  );
}
