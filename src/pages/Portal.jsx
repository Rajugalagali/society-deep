import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiSend, downloadPaymentReceipt } from "../api";
import { fmtDate, inr, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import PaymentQr from "../components/PaymentQr";
import {
  Badge, Button, Card, EmptyState, Field, LoadingBlock, Modal, PageHeader,
  Select, StatCard, useToast,
} from "../components/UI";

const STATUS_TONE = { Paid: "green", Pending: "amber", Overdue: "red", Confirmed: "green", Cancelled: "gray" };
const RECEIPT_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif", "application/pdf"];
const MAX_RECEIPT = 5 * 1024 * 1024;

export default function Portal() {
  const { role } = useRole();
  const navigate = useNavigate();
  const toast = useToast();
  const [payInvoice, setPayInvoice] = useState(null);
  const { data, loading, reload } = useFetch(role.memberId ? `/api/portal/${role.memberId}` : null);

  if (!role.memberId) {
    return <Card><EmptyState icon="home" title="No resident profile linked" description="Switch to a resident or tenant role to see the home dashboard." /></Card>;
  }

  if (loading && !data) return <Card><LoadingBlock rows={8} /></Card>;
  if (!data) return null;

  const { member, invoices, payments, complaints, bookings, outstanding, currentInvoice, notices, amenities } = data;
  const upcoming = bookings.filter((b) => b.date >= "2026-10-23" && b.status !== "Cancelled");
  const openComplaints = complaints.filter((c) => c.status !== "Resolved");
  const paidThisYear = payments.filter((p) => p.date >= "2026-01-01").reduce((s, p) => s + p.amount, 0);

  return (
    <div className="page">
      <PageHeader
        eyebrow={`${member.type} · ${member.unit}`}
        title={`Welcome home, ${member.name.split(" ")[0]}`}
        description={`${member.unitType} ${member.type.toLowerCase()} at Deep-Kiran Society, Block ${member.block}. Member since ${member.since}.`}
      >
        <Button variant="outline" icon="alert" onClick={() => navigate("/complaints")}>Raise complaint</Button>
        <Button icon="calendar" onClick={() => navigate("/amenities")}>Book amenity</Button>
      </PageHeader>

      <div className="portal-hero">
        <div className="portal-dues">
          <span className="eyebrow">Total outstanding</span>
          <strong>{inr(outstanding)}</strong>
          <p>{outstanding > 0 ? "Settle dues to avoid a late fee of ₹250." : "All dues are settled. Thank you!"}</p>
          <div className="portal-dues-actions">
            {currentInvoice && currentInvoice.status !== "Paid" ? (
              <Button icon="wallet" onClick={() => setPayInvoice(currentInvoice)}>Pay now</Button>
            ) : (
              <Button variant="subtle" icon="receipt" onClick={() => navigate("/billing")}>View invoices</Button>
            )}
            <Button variant="ghost" icon="download" onClick={() => toast("Statement downloaded")}>Statement</Button>
          </div>
        </div>
        <div className="portal-current">
          <div className="portal-current-head">
            <span>{currentInvoice ? currentInvoice.periodLabel : "Current cycle"}</span>
            {currentInvoice && <Badge tone={STATUS_TONE[currentInvoice.status]} dot>{currentInvoice.status}</Badge>}
          </div>
          {currentInvoice ? (
            <>
              <div className="portal-amount">{inr(currentInvoice.amount)}</div>
              <div className="portal-lines">
                {currentInvoice.lineItems.map((l) => (
                  <div key={l.label}><span>{l.label}</span><em>{inr(l.amount)}</em></div>
                ))}
              </div>
              <div className="portal-due">
                <Icon name="clock" size={14} /> Due {fmtDate(currentInvoice.dueDate)}
              </div>
            </>
          ) : (
            <p className="muted">No invoice issued for this period yet.</p>
          )}
        </div>
        <div className="portal-quick">
          <span className="eyebrow">Quick actions</span>
          {[
            { icon: "alert", label: "Complaints", hint: `${openComplaints.length} open`, to: "/complaints" },
            { icon: "sparkles", label: "Amenities", hint: `${upcoming.length} upcoming`, to: "/amenities" },
            { icon: "bell", label: "Notices", hint: `${notices.length} new`, to: "/notices" },
            { icon: "receipt", label: "Documents", hint: "Society records", to: "/documents" },
          ].map((a) => (
            <button key={a.label} type="button" className="quick-tile" onClick={() => navigate(a.to)}>
              <span className="quick-icon"><Icon name={a.icon} size={17} /></span>
              <span>
                <strong>{a.label}</strong>
                <small>{a.hint}</small>
              </span>
              <Icon name="chevronRight" size={15} />
            </button>
          ))}
        </div>
      </div>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Paid this year" value={inr(paidThisYear)} tone="green" icon="check" sub={`${payments.length} receipts`} />
        <StatCard label="Open complaints" value={openComplaints.length} tone="amber" icon="alert" sub={`${complaints.length} raised in total`} />
        <StatCard label="Upcoming bookings" value={upcoming.length} tone="violet" icon="calendar" sub={upcoming[0] ? `${upcoming[0].amenityName} on ${fmtDate(upcoming[0].date)}` : "Nothing booked"} />
        <StatCard label="Family members" value={member.familyMembers} tone="blue" icon="users" sub={member.parking ? "1 parking slot allotted" : "No parking slot"} />
      </div>

      <div className="split-grid split-wide">
        <Card
          title="My invoices"
          subtitle="Maintenance bills and payment status"
          action={<Button size="sm" variant="ghost" onClick={() => navigate("/billing")}>View all</Button>}
          bodyClass="flush"
        >
          {!invoices.length ? (
            <EmptyState icon="invoice" title="No invoices yet" />
          ) : (
            <div className="table-wrap">
              <table className="table">
                <thead>
                  <tr><th>Period</th><th>Due date</th><th className="right">Amount</th><th>Status</th><th className="right"></th></tr>
                </thead>
                <tbody>
                  {invoices.slice(0, 5).map((inv) => (
                    <tr key={inv.id}>
                      <td><strong>{inv.periodLabel}</strong><div className="cell-sub mono">{inv.id}</div></td>
                      <td className="mono">{fmtDate(inv.dueDate)}</td>
                      <td className="right mono">{inr(inv.amount)}</td>
                      <td><Badge tone={STATUS_TONE[inv.status]} dot>{inv.status}</Badge></td>
                      <td className="right">
                        {inv.status === "Paid" ? (
                          <Button
                            size="sm"
                            variant="ghost"
                            icon="download"
                            onClick={() => {
                              const pay = inv.payment || payments.find((p) => p.invoiceId === inv.id);
                              if (pay && downloadPaymentReceipt(pay)) toast("Receipt PDF downloaded");
                              else toast("Receipt is not available yet", "error");
                            }}
                          >
                            Receipt
                          </Button>
                        ) : (
                          <Button size="sm" variant="subtle" onClick={() => setPayInvoice(inv)}>Pay</Button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card
          title="My complaints"
          action={<Button size="sm" variant="ghost" onClick={() => navigate("/complaints")}>All</Button>}
          bodyClass="flush"
        >
          {!complaints.length ? (
            <EmptyState icon="alert" title="No complaints raised" description="Raise a complaint and track its resolution." />
          ) : (
            <div className="mini-list">
              {complaints.slice(0, 4).map((c) => (
                <div key={c.id} className="mini-row">
                  <span className={`mini-dot ${c.status === "Resolved" ? "ok" : "warn"}`} />
                  <div>
                    <strong>{c.title}</strong>
                    <span>{c.category} · {fmtDate(c.createdAt)}</span>
                  </div>
                  <Badge tone={c.status === "Resolved" ? "green" : c.status === "Escalated" ? "red" : "amber"}>{c.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>

      <div className="split-grid split-wide">
        <Card title="Upcoming bookings" bodyClass="flush">
          {!upcoming.length ? (
            <EmptyState icon="calendar" title="No upcoming bookings" description="Reserve the clubhouse, hall or guest suite." />
          ) : (
            <div className="mini-list">
              {upcoming.map((b) => (
                <div key={b.id} className="mini-row">
                  <span className="quick-icon quick-icon-sm"><Icon name="calendar" size={15} /></span>
                  <div>
                    <strong>{b.amenityName}</strong>
                    <span>{fmtDate(b.date)} · {b.slot} · {b.guests} guests</span>
                  </div>
                  <Badge tone={STATUS_TONE[b.status]}>{b.status}</Badge>
                </div>
              ))}
            </div>
          )}
        </Card>

        <Card
          title="Latest notices"
          action={<Button size="sm" variant="ghost" onClick={() => navigate("/notices")}>All notices</Button>}
          bodyClass="flush"
        >
          <div className="mini-list">
            {notices.map((n) => (
              <button key={n.id} type="button" className="mini-row mini-row-btn" onClick={() => navigate("/notices")}>
                <span className="quick-icon quick-icon-sm"><Icon name="bell" size={15} /></span>
                <div>
                  <strong>{n.title}</strong>
                  <span>{n.category} · {fmtDate(n.date)} · {n.publishedBy}</span>
                </div>
                {n.pinned && <Badge tone="amber">Pinned</Badge>}
              </button>
            ))}
          </div>
        </Card>
      </div>

      <Card title="Amenities at Deep-Kiran" subtitle="Available to all residents" bodyClass="flush">
        <div className="amenity-strip">
          {amenities.map((a) => (
            <button key={a.id} type="button" className="amenity-strip-item" onClick={() => navigate("/amenities")}>
              <span className="amenity-icon"><Icon name={a.icon || "sparkles"} size={18} /></span>
              <div>
                <strong>{a.name}</strong>
                <span>{a.charge ? `${inr(a.charge)} · ${a.hours}` : `Free · ${a.hours}`}</span>
              </div>
              <Badge tone={a.status === "Available" ? "green" : "amber"}>{a.status}</Badge>
            </button>
          ))}
        </div>
      </Card>

      {payInvoice && (
        <PayModal
          invoice={payInvoice}
          onClose={() => setPayInvoice(null)}
          onDone={(payment) => {
            toast(`Payment successful — ${payInvoice.periodLabel}. Receipt PDF ready.`);
            setPayInvoice(null);
            reload(true);
            if (payment) downloadPaymentReceipt(payment);
          }}
        />
      )}
    </div>
  );
}

function PayModal({ invoice, onClose, onDone }) {
  const toast = useToast();
  const [method, setMethod] = useState("UPI");
  const [receipt, setReceipt] = useState(null);
  const [saving, setSaving] = useState(false);
  const receiptRef = useRef(null);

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
        receipt: method === "Cash" ? receipt : undefined,
      });
      onDone(res.payment);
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
      title={`Pay ${invoice.periodLabel} maintenance`}
      subtitle={`Invoice ${invoice.id} · due ${fmtDate(invoice.dueDate)}`}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>Cancel</Button>
          <Button icon="wallet" onClick={pay} disabled={saving}>{saving ? "Processing…" : `Pay ${inr(invoice.amount)}`}</Button>
        </>
      }
    >
      <div className="pay-summary">
        <span>Amount payable</span>
        <strong>{inr(invoice.amount)}</strong>
        <small>Includes maintenance, water, parking, sinking fund and security.</small>
      </div>
      <div className="form-grid">
        <Field label="Payment method" className="span-2">
          <Select value={method} onChange={(e) => setMethod(e.target.value)}>
            {["UPI", "Card", "Netbanking", "Cash"].map((m) => <option key={m}>{m}</option>)}
          </Select>
        </Field>
        {(method === "UPI" || method === "Netbanking") && (
          <div className="span-2">
            <PaymentQr compact amount={invoice.amount} note={`${invoice.id} ${invoice.periodLabel}`} />
          </div>
        )}
        {method === "Cash" && (
          <div className="span-2">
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
          </div>
        )}
        <div className="info-box span-2">
          <Icon name="shield" size={16} />
          <p>{method === "Cash" ? "Upload the cash slip. It is filed in Documents and marked unmatched until the accountant matches it to the bank." : method === "UPI" || method === "Netbanking" ? "Scan the QR or pay to the society UPI ID, then confirm below. A receipt is issued instantly." : "You will be redirected to the society payment gateway. A receipt is issued instantly."}</p>
        </div>
      </div>
    </Modal>
  );
}
