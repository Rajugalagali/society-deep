import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { downloadCsv, fmtDate, inr, useFetch } from "../utils";
import { apiSend, downloadPaymentReceipt } from "../api";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  Field,
  IconButton,
  Input,
  LoadingBlock,
  Modal,
  PageHeader,
  Select,
  StatCard,
  Tabs,
  useToast,
} from "../components/UI";
import PaymentQr from "../components/PaymentQr";

const METHODS = ["UPI", "Net Banking", "Credit Card", "Cash"];
const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];
const MAX_RECEIPT = 5 * 1024 * 1024;
const PAGE_SIZE = 12;

export default function Billing() {
  const { role } = useRole();
  const isMember = Boolean(role.memberId);
  const [params, setParams] = useSearchParams();
  const [period, setPeriod] = useState(isMember ? "All" : "2026-10");
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState(params.get("status") || "All");
  const [genOpen, setGenOpen] = useState(!isMember && params.get("generate") === "1");
  const [invoice, setInvoice] = useState(null);
  const [page, setPage] = useState(0);
  const toast = useToast();

  const { data, loading, reload } = useFetch(`/api/invoices?period=${period}&search=${encodeURIComponent(search)}`);
  const all = useMemo(() => data?.invoices || [], [data]);
  const invoices = useMemo(() => (status === "All" ? all : all.filter((i) => i.status === status)), [all, status]);
  const pageCount = Math.max(1, Math.ceil(invoices.length / PAGE_SIZE));
  const visible = invoices.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  useEffect(() => {
    setPage(0);
  }, [status, period, search]);

  useEffect(() => {
    if (params.get("status")) setStatus(params.get("status"));
    if (params.get("generate") === "1") setGenOpen(true);
  }, [params]);

  const summary = useMemo(
    () => ({
      billed: all.reduce((s, i) => s + i.amount, 0),
      collected: all.filter((i) => i.status === "Paid").reduce((s, i) => s + i.amount, 0),
      outstanding: all.filter((i) => i.status !== "Paid").reduce((s, i) => s + i.amount, 0),
      paid: all.filter((i) => i.status === "Paid").length,
      pending: all.filter((i) => i.status === "Pending").length,
      overdue: all.filter((i) => i.status === "Overdue").length,
    }),
    [all]
  );

  const closeGenerate = () => {
    setGenOpen(false);
    if (params.get("generate")) {
      params.delete("generate");
      setParams(params, { replace: true });
    }
  };

  const sendReminder = async (inv) => {
    try {
      await apiSend(`/api/invoices/${inv.id}/remind`);
      toast(`Payment reminder sent to ${inv.memberName} (${inv.unit})`);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const exportInvoices = () => {
    if (!invoices.length) return;
    downloadCsv(
      `deep-kiran-invoices-${period}.csv`,
      invoices.map((i) => ({
        Invoice: i.id,
        Member: i.memberName,
        Unit: i.unit,
        Period: i.periodLabel,
        "Due date": i.dueDate,
        Amount: i.amount,
        Status: i.status,
      }))
    );
    toast("Invoice list exported");
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow={isMember ? "My billing" : "Billing & invoice generation"}
        title={isMember ? "My invoices" : "Maintenance billing"}
        description={isMember ? "View your maintenance bills, pay outstanding dues and download receipts." : "Generate monthly maintenance bills, dispatch them to members and track settlement in one place."}
      >
        <Button variant="outline" icon="download" onClick={exportInvoices}>Export</Button>
        {isMember ? (
          <Button
            icon="wallet"
            onClick={() => {
              const due = all.find((i) => i.status !== "Paid");
              if (due) setInvoice(due);
              else toast("No outstanding invoice to pay");
            }}
          >
            Record payment
          </Button>
        ) : (
          <Button icon="plus" onClick={() => setGenOpen(true)}>Generate invoices</Button>
        )}
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Billed this cycle" value={inr(summary.billed)} tone="green" icon="invoice" sub={`${all.length} invoices · ${period}`} />
        <StatCard label="Collected" value={inr(summary.collected)} tone="blue" icon="wallet" sub={`${summary.paid} invoices settled`} />
        <StatCard label="Outstanding" value={inr(summary.outstanding)} tone="amber" icon="clock" sub={`${summary.pending} pending · ${summary.overdue} overdue`} />
        <StatCard label="Avg. per unit" value={inr(all.length ? Math.round(summary.billed / all.length) : 0)} tone="violet" icon="home" sub="Maintenance + utilities" />
      </div>

      <Card bodyClass="flush">
        <div className="toolbar toolbar-wrap">
          <Tabs
            value={status}
            onChange={setStatus}
            items={[
              { key: "All", label: "All", count: all.length },
              { key: "Paid", label: "Paid", count: summary.paid },
              { key: "Pending", label: "Pending", count: summary.pending },
              { key: "Overdue", label: "Overdue", count: summary.overdue },
            ]}
          />
          <div className="toolbar-right">
            <div className="search-field search-sm">
              <Icon name="search" size={15} />
              <input placeholder="Search invoice, member or unit" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
            <Select value={period} onChange={(e) => setPeriod(e.target.value)}>
              {(data?.periods || ["2026-10"]).slice().reverse().map((p) => (
                <option key={p} value={p}>
                  {new Date(`${p}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
                </option>
              ))}
            </Select>
          </div>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={8} /></div>
        ) : !invoices.length ? (
          <EmptyState icon="invoice" title="No invoices in this view" description="Try another billing cycle, status or search term." />
        ) : (
          <div className="table-wrap">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>Invoice</th>
                  <th>Member</th>
                  <th>Unit</th>
                  <th>Due date</th>
                  <th className="right">Amount</th>
                  <th>Status</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((inv) => (
                  <tr key={inv.id} onClick={() => setInvoice(inv)}>
                    <td>
                      <strong className="mono">{inv.id}</strong>
                      <div className="cell-sub">{inv.type} · {inv.periodLabel}</div>
                    </td>
                    <td>
                      <div className="cell-person">
                        <Avatar name={inv.memberName} size={32} />
                        <div>
                          <strong>{inv.memberName}</strong>
                          <span>{inv.email}</span>
                        </div>
                      </div>
                    </td>
                    <td className="mono">{inv.unit}</td>
                    <td className={inv.status === "Overdue" ? "warning-text" : "muted"}>{fmtDate(inv.dueDate)}</td>
                    <td className="right strong">{inr(inv.amount)}</td>
                    <td><Badge dot>{inv.status}</Badge></td>
                    <td className="right">
                      <div className="row-actions">
                        {inv.status !== "Paid" && !isMember && (
                          <IconButton
                            icon="send"
                            label="Send reminder"
                            size={15}
                            onClick={(e) => {
                              e.stopPropagation();
                              sendReminder(inv);
                            }}
                          />
                        )}
                        {inv.status === "Paid" && inv.payment && (
                          <IconButton
                            icon="download"
                            label="Download receipt PDF"
                            size={15}
                            onClick={(e) => {
                              e.stopPropagation();
                              if (downloadPaymentReceipt(inv.payment)) toast("Receipt PDF downloaded");
                              else toast("Receipt is not available yet", "error");
                            }}
                          />
                        )}
                        <IconButton
                          icon="eye"
                          label="View invoice"
                          size={16}
                          onClick={(e) => {
                            e.stopPropagation();
                            setInvoice(inv);
                          }}
                        />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {invoices.length > 0 && (
          <div className="table-foot">
            <span className="muted">
              Showing {page * PAGE_SIZE + 1}–{Math.min(invoices.length, (page + 1) * PAGE_SIZE)} of {invoices.length} invoices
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

      {!isMember && <GenerateModal open={genOpen} onClose={closeGenerate} periods={data?.periods || []} onDone={() => { reload(true); closeGenerate(); }} />}
      {invoice && (
        <InvoiceModal
          invoice={invoice}
          memberView={isMember}
          onClose={() => setInvoice(null)}
          onPaid={(msg, payment) => {
            toast(msg);
            setInvoice(null);
            reload(true);
            if (payment) downloadPaymentReceipt(payment);
          }}
          onRemind={() => sendReminder(invoice)}
        />
      )}
    </div>
  );
}

function GenerateModal({ open, onClose, periods, onDone }) {
  const toast = useToast();
  const [period, setPeriod] = useState("2026-10");
  const [due, setDue] = useState("2026-10-31");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    setDue(`${period}-28`);
  }, [period]);

  const submit = async () => {
    setSaving(true);
    try {
      const res = await apiSend("/api/invoices/generate", { period, dueDate: due });
      toast(res.created ? `${res.created} invoices generated for ${res.periodLabel}` : `All active members already billed for ${res.periodLabel}`);
      onDone();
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
      title="Generate maintenance invoices"
      subtitle="Bills are created for every active member who has not yet been billed for the selected cycle."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon="sparkles" onClick={submit} disabled={saving}>
            {saving ? "Generating…" : "Generate invoices"}
          </Button>
        </>
      }
    >
      <div className="form-grid">
        <Field label="Billing cycle">
          <Select value={period} onChange={(e) => setPeriod(e.target.value)}>
            {(periods.length ? periods : ["2026-10"]).slice().reverse().map((p) => (
              <option key={p} value={p}>
                {new Date(`${p}-01T00:00:00`).toLocaleDateString("en-IN", { month: "long", year: "numeric" })}
              </option>
            ))}
          </Select>
        </Field>
        <Field label="Due date">
          <Input type="date" value={due} onChange={(e) => setDue(e.target.value)} />
        </Field>
      </div>
      <div className="info-box">
        <Icon name="shield" size={16} />
        <p>
          Charges are calculated from each unit's type and parking allotment — maintenance, water, sinking fund and
          security. Existing invoices are never duplicated.
        </p>
      </div>
    </Modal>
  );
}

function InvoiceModal({ invoice, onClose, onPaid, onRemind, memberView = false }) {
  const toast = useToast();
  const [method, setMethod] = useState("UPI");
  const [date, setDate] = useState(new Date().toISOString().slice(0, 10));
  const [receipt, setReceipt] = useState(null);
  const [saving, setSaving] = useState(false);
  const receiptRef = useRef(null);
  const unpaid = invoice.status !== "Paid";
  const payment = invoice.payment;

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

  const pay = async () => {
    if (method === "Cash" && !receipt) return toast("Upload the cash receipt to file against the bank", "error");
    setSaving(true);
    try {
      const res = await apiSend(`/api/invoices/${invoice.id}/pay`, {
        method,
        date,
        receipt: method === "Cash" ? receipt : undefined,
      });
      onPaid(
        `Payment of ${inr(invoice.amount)} recorded for ${invoice.memberName}. Receipt PDF ready.`,
        res.payment
      );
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
      size="lg"
      title={invoice.id}
      subtitle={`${invoice.type} · ${invoice.periodLabel}`}
      footer={
        unpaid ? (
          <>
            {!memberView && <Button variant="ghost" icon="send" onClick={onRemind}>Send reminder</Button>}
            <Button icon={memberView ? "wallet" : "check"} onClick={pay} disabled={saving}>
              {saving ? (memberView ? "Processing…" : "Recording…") : memberView ? `Pay ${inr(invoice.amount)}` : "Record payment"}
            </Button>
          </>
        ) : (
          <>
            {payment && (
              <Button variant="outline" icon="download" onClick={() => downloadPaymentReceipt(payment)}>
                Download receipt
              </Button>
            )}
            <Button variant="ghost" onClick={onClose}>Close</Button>
          </>
        )
      }
    >
      <div className="invoice-top">
        <div>
          <span className="meta-label">Billed to</span>
          <strong>{invoice.memberName}</strong>
          <p>{invoice.unit} · {invoice.unitType}<br />{invoice.email}</p>
        </div>
        <div className="invoice-amount">
          <Badge dot>{invoice.status}</Badge>
          <strong>{inr(invoice.amount)}</strong>
          <span>Due {fmtDate(invoice.dueDate)}</span>
        </div>
      </div>

      <table className="table lines">
        <thead>
          <tr>
            <th>Charge head</th>
            <th className="right">Amount</th>
          </tr>
        </thead>
        <tbody>
          {invoice.lineItems.map((l) => (
            <tr key={l.label}>
              <td>{l.label}</td>
              <td className="right">{inr(l.amount)}</td>
            </tr>
          ))}
          <tr className="total-row">
            <td>Total payable</td>
            <td className="right">{inr(invoice.amount)}</td>
          </tr>
        </tbody>
      </table>

      {unpaid ? (
        <div className="pay-panel">
          <div className="pay-panel-head">
            <h4>{memberView ? "Pay this invoice" : "Record a payment"}</h4>
            <span>Issued {fmtDate(invoice.issuedDate)}{memberView ? "" : ` · ${invoice.reminders || 0} reminders sent`}</span>
          </div>
          <div className="form-grid">
            <Field label="Payment method">
              <Select value={method} onChange={(e) => setMethod(e.target.value)}>
                {METHODS.map((m) => <option key={m}>{m}</option>)}
              </Select>
            </Field>
            <Field label="Received on">
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </Field>
          </div>
          {(method === "UPI" || method === "Net Banking") && (
            <PaymentQr
              compact
              amount={invoice.amount}
              note={`${invoice.id} ${invoice.unit}`}
            />
          )}
          {method === "Cash" && (
            <>
              <Field label="Cash receipt *" hint="JPG, PNG, WEBP, GIF or PDF · max 5 MB">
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
        </div>
      ) : (
        <div className="info-box success">
          <Icon name="check" size={16} />
          <p>
            Settled on {fmtDate(invoice.paidOn || payment?.date)} via {payment?.method || "—"}.
            {" "}Reference <span className="mono">{payment?.reference || "—"}</span>.
          </p>
          {payment && (
            <button type="button" className="receipt-link" onClick={() => downloadPaymentReceipt(payment)}>
              <Icon name="download" size={13} /> Download receipt PDF
            </button>
          )}
        </div>
      )}
    </Modal>
  );
}
