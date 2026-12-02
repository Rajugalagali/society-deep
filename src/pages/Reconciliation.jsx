import { useEffect, useMemo, useState } from "react";
import { fmtDate, inr, useFetch } from "../utils";
import { apiSend } from "../api";
import Icon from "../components/Icons";
import {
  Avatar,
  Badge,
  Button,
  Card,
  EmptyState,
  LoadingBlock,
  PageHeader,
  StatCard,
  Tabs,
  useToast,
} from "../components/UI";

const PAGE_SIZE = 12;

export default function Reconciliation() {
  const [tab, setTab] = useState("All");
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const [page, setPage] = useState(0);
  const toast = useToast();
  const { data, loading, reload } = useFetch("/api/reconciliation");
  const { data: bankData } = useFetch("/api/bank-accounts");

  const entries = data?.entries || [];
  const summary = data?.summary || { matched: 0, unmatched: 0, matchedValue: 0, unmatchedValue: 0, total: 0 };

  const rows = useMemo(() => {
    const q = search.toLowerCase();
    return entries.filter((r) => {
      const matchesTab = tab === "All" || r.status === tab;
      const matchesSearch =
        !q ||
        r.memberName.toLowerCase().includes(q) ||
        r.unit.toLowerCase().includes(q) ||
        r.bankReference.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q);
      return matchesTab && matchesSearch;
    });
  }, [entries, tab, search]);

  const pageCount = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const visible = rows.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE);

  useEffect(() => {
    setPage(0);
  }, [tab, search]);

  const toggle = async (entry) => {
    try {
      const res = await apiSend(`/api/reconciliation/${entry.id}/toggle`, {});
      toast(
        res.status === "Matched"
          ? `${entry.id} matched with ${entry.bankReference}`
          : `${entry.id} moved back to unmatched`
      );
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const autoMatch = async () => {
    setBusy(true);
    try {
      const res = await apiSend("/api/reconciliation/auto-match", {});
      toast(res.matched ? `${res.matched} receipts auto-matched with the bank statement` : "No receipts could be auto-matched");
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Account reconciliation"
        title="Reconciliation"
        description="Match every society receipt with its bank statement entry and keep the books audit-ready."
      >
        <Button variant="outline" icon="refresh" onClick={() => reload()} disabled={loading}>Refresh</Button>
        <Button icon="link" onClick={autoMatch} disabled={busy || !summary.unmatched}>
          {busy ? "Matching…" : "Auto-match receipts"}
        </Button>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Matched receipts" value={summary.matched} tone="green" icon="check" sub={inr(summary.matchedValue, true)} />
        <StatCard label="Awaiting match" value={summary.unmatched} tone="amber" icon="clock" sub={inr(summary.unmatchedValue, true)} />
        <StatCard label="Match rate" value={`${summary.total ? Math.round((summary.matched / summary.total) * 100) : 100}%`} tone="blue" icon="scale" sub={`${summary.total} receipts in the ledger`} />
        <StatCard label="Variance found" value={inr(summary.variance)} tone="violet" icon="alert" sub="Amount difference across entries" />
      </div>

      <div className="grid grid-ledger">
        <Card bodyClass="flush">
          <div className="toolbar toolbar-wrap">
            <Tabs
              value={tab}
              onChange={setTab}
              items={[
                { key: "All", label: "All receipts", count: summary.total },
                { key: "Matched", label: "Matched", count: summary.matched },
                { key: "Unmatched", label: "Unmatched", count: summary.unmatched },
              ]}
            />
            <div className="search-field search-sm">
              <Icon name="search" size={15} />
              <input placeholder="Search reference, member or unit" value={search} onChange={(e) => setSearch(e.target.value)} />
            </div>
          </div>

          {loading && !data ? (
            <div className="pad"><LoadingBlock rows={8} /></div>
          ) : !rows.length ? (
            <EmptyState icon="scale" title="Nothing to reconcile here" description="All receipts match the bank statement for this filter." />
          ) : (
            <div className="table-wrap">
              <table className="table table-hover">
                <thead>
                  <tr>
                    <th>Receipt</th>
                    <th>Member</th>
                    <th>Bank reference</th>
                    <th className="right">Amount</th>
                    <th />
                  </tr>
                </thead>
                <tbody>
                  {visible.map((r) => (
                    <tr key={r.id}>
                      <td>
                        <div className="receipt-line">
                          <strong className="mono">{r.id}</strong>
                          <Badge dot>{r.status}</Badge>
                        </div>
                        <div className="cell-sub mono">{r.paymentId} · {r.invoiceId}</div>
                      </td>
                      <td>
                        <div className="cell-person">
                          <Avatar name={r.memberName} size={32} />
                          <div>
                            <strong>{r.memberName}</strong>
                            <span>{r.unit} · {r.periodLabel}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <span className="mono">{r.bankReference}</span>
                        <div className="cell-sub">Settled {fmtDate(r.settledOn || r.date)}</div>
                      </td>
                      <td className="right strong">{inr(r.amount)}</td>
                      <td className="right">
                        <Button
                          size="sm"
                          variant={r.status === "Matched" ? "ghost" : "subtle"}
                          icon={r.status === "Matched" ? "close" : "check"}
                          onClick={() => toggle(r)}
                        >
                          {r.status === "Matched" ? "Unmatch" : "Match"}
                        </Button>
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
                Showing {page * PAGE_SIZE + 1}–{Math.min(rows.length, (page + 1) * PAGE_SIZE)} of {rows.length} entries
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
          <Card
            title="Bank statement"
            subtitle={bankData?.summary?.primary
              ? `${bankData.summary.primary.bankName} · ${bankData.summary.primary.maskedNumber}`
              : "No primary account"}
          >
            <div className="bank-card">
              <div className="bank-card-top">
                <span className="bank-logo"><Icon name="bank" size={18} /></span>
                <div>
                  <strong>{bankData?.summary?.primary?.type || "Current"} account</strong>
                  <span>{bankData?.summary?.primary?.name || "Deep-Kiran Society"}</span>
                </div>
              </div>
              <p className="bank-balance">{inr((summary.matchedValue || 0) + 1240500, true)}</p>
              <p className="bank-meta">Available balance · updated 21 Oct, 9:40 am</p>
              <div className="bank-strip">
                <span>Statement lines</span>
                <strong>{summary.total}</strong>
              </div>
            </div>
          </Card>

          <Card title="How matching works" subtitle="Receipt to statement">
            <ul className="checklist">
              <li><Icon name="check" size={15} /> Receipt references are compared with the bank narration.</li>
              <li><Icon name="check" size={15} /> Amount and settlement date are verified for each entry.</li>
              <li><Icon name="check" size={15} /> Cash receipts stay unmatched until deposited in the bank.</li>
              <li><Icon name="check" size={15} /> Unmatched items appear in the monthly audit report.</li>
            </ul>
            <div className="note">
              <Icon name="shield" size={15} />
              <p>Matched entries are locked to the ledger and cannot be edited from billing.</p>
            </div>
          </Card>
        </div>
      </div>
    </div>
  );
}
