import { Link, useNavigate } from "react-router-dom";
import { useFetch, inr, fmtDate, downloadCsv } from "../utils";
import Icon from "../components/Icons";
import { Avatar, Badge, Button, Card, LoadingBlock, PageHeader, ProgressBar, StatCard } from "../components/UI";
import { BlockBars, Donut, Legend, Sparkline, TrendChart } from "../components/Charts";

const MIX_COLORS = ["#1a8a9c", "#5bb8c6", "#e0b04a", "#7ec8d4", "#8aa3b0"];

function daysOverdue(dueDate) {
  const due = new Date(`${dueDate}T00:00:00`);
  const today = new Date();
  return Math.max(0, Math.round((today - due) / 86400000));
}

export default function Overview() {
  const { data, loading, error, reload } = useFetch("/api/dashboard");
  const navigate = useNavigate();

  if (loading && !data) {
    return (
      <div className="page">
        <PageHeader eyebrow="Dashboard" title="Good morning, Aarav" description="Fetching the latest society figures." />
        <Card><LoadingBlock rows={6} /></Card>
      </div>
    );
  }

  if (error && !data) {
    return (
      <div className="page">
        <PageHeader
          eyebrow="Dashboard"
          title="Unable to load dashboard"
          description={error || "The society figures could not be loaded."}
        >
          <Button icon="arrowRight" onClick={() => reload()}>Try again</Button>
        </PageHeader>
      </div>
    );
  }

  const kpis = data?.kpis || {};
  const trend = Array.isArray(data?.trend) ? data.trend : [];
  const revenueMix = Array.isArray(data?.revenueMix) ? data.revenueMix : [];
  const blockStats = Array.isArray(data?.blockStats) ? data.blockStats : [];
  const recentPayments = Array.isArray(data?.recentPayments) ? data.recentPayments : [];
  const overdue = Array.isArray(data?.overdue) ? data.overdue : [];
  const society = data?.society || { name: "Society", registration: "—", established: "—", units: 0, address: "—" };
  const mixTotal = revenueMix.reduce((s, r) => s + Number(r.value || 0), 0);
  const legendItems = revenueMix.map((r, i) => ({
    label: r.label,
    value: inr(r.value, true),
    color: MIX_COLORS[i % MIX_COLORS.length],
  }));

  const exportSummary = () => {
    downloadCsv(
      "deep-kiran-collection-summary.csv",
      trend.map((t) => ({
        Month: t.label,
        Billed: t.billed,
        Collected: t.collected,
        Outstanding: t.pending,
        "Collection rate (%)": t.rate,
      }))
    );
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Dashboard · Wednesday, 21 October 2026"
        title="Good morning, Aarav"
        description={`Here is how ${society.name} is tracking this month — collections, dues and member activity at a glance.`}
      >
        <Button variant="outline" icon="download" onClick={exportSummary}>
          Export summary
        </Button>
        <Button icon="plus" onClick={() => navigate("/billing?generate=1")}>
          Generate invoices
        </Button>
      </PageHeader>

      <div className="stat-grid">
        <StatCard
          label="Collected this month"
          value={inr(kpis.collected)}
          tone="green"
          icon="wallet"
          sub={`${kpis.settledCount} of ${kpis.invoiceCount} invoices settled`}
          spark={<Sparkline values={trend.map((t) => t.collected)} />}
        />
        <StatCard
          label="Outstanding dues"
          value={inr(kpis.outstanding, true)}
          tone="amber"
          icon="clock"
          sub={`${kpis.pendingCount} invoices awaiting payment`}
          spark={<Sparkline values={trend.map((t) => t.pending)} color="#e0b04a" />}
        />
        <StatCard
          label="Collection rate"
          value={`${kpis.collectionRate}%`}
          tone="blue"
          icon="chart"
          sub={
            <span className="rate-block">
              <ProgressBar value={kpis.collectionRate} />
              <span className="muted">Target 95%</span>
            </span>
          }
        />
        <StatCard
          label="Active members"
          value={kpis.activeMembers}
          tone="violet"
          icon="users"
          sub={`${kpis.owners} owners · ${kpis.tenants} tenants`}
        >
          <span className="stat-chip">of {kpis.totalMembers} units</span>
        </StatCard>
      </div>

      <div className="grid grid-main-side">
        <Card
          title="Collection performance"
          subtitle="Billed vs. collected over the last six months"
          action={
            <div className="chart-key">
              <span><i style={{ background: "#1a8a9c" }} /> Collected</span>
              <span><i className="dash" /> Billed</span>
            </div>
          }
        >
          <TrendChart data={trend} />
        </Card>

        <Card title="Revenue mix" subtitle="October charges by head">
          <div className="mix-body">
            <Donut
              data={revenueMix.map((r, i) => ({ ...r, color: MIX_COLORS[i % MIX_COLORS.length] }))}
              centerLabel="Billed"
              centerValue={inr(mixTotal, true)}
              size={178}
              thickness={22}
            />
            <Legend items={legendItems} />
          </div>
        </Card>
      </div>

      <div className="grid grid-main-side">
        <Card
          title="Recent payments"
          subtitle="Latest receipts posted to the society account"
          action={<Link to="/payments" className="text-link">View all <Icon name="arrowRight" size={14} /></Link>}
          bodyClass="flush"
        >
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Unit</th>
                  <th>Method</th>
                  <th>Date</th>
                  <th className="right">Amount</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {recentPayments.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="cell-person">
                        <Avatar name={p.memberName} size={32} />
                        <div>
                          <strong>{p.memberName}</strong>
                          <span>{p.periodLabel}</span>
                        </div>
                      </div>
                    </td>
                    <td className="mono">{p.unit}</td>
                    <td><span className="method">{p.method}</span></td>
                    <td className="muted">{fmtDate(p.date, { day: "numeric", month: "short" })}</td>
                    <td className="right strong">{inr(p.amount)}</td>
                    <td><Badge dot>{p.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>

        <Card
          title="Overdue units"
          subtitle={`${kpis.overdueCount} invoices past due this month`}
          action={<Link to="/billing?status=Overdue" className="text-link">Review <Icon name="arrowRight" size={14} /></Link>}
          bodyClass="flush"
        >
          <ul className="due-list">
            {overdue.map((inv) => (
              <li key={inv.id}>
                <Avatar name={inv.memberName} size={34} />
                <div className="due-copy">
                  <strong>{inv.memberName}</strong>
                  <span>{inv.unit} · {inr(inv.amount)}</span>
                </div>
                <span className="due-days">{daysOverdue(inv.dueDate)}d</span>
              </li>
            ))}
            {!overdue.length && <li className="due-empty">No overdue invoices this month.</li>}
          </ul>
          {kpis.overdueCount > overdue.length && (
            <div className="card-foot-link">
              <Link to="/billing?status=Overdue">See all {kpis.overdueCount} overdue invoices</Link>
            </div>
          )}
        </Card>
      </div>

      <div className="grid grid-2">
        <Card title="Block-wise collection" subtitle="October collection rate by block">
          <div className="block-chart-wrap">
            <BlockBars data={blockStats} />
            <div className="block-meta">
              {blockStats.map((b) => (
                <div key={b.block}>
                  <span>Block {b.block}</span>
                  <strong>{inr(b.collected, true)} <em>/ {inr(b.billed, true)}</em></strong>
                </div>
              ))}
            </div>
          </div>
        </Card>

        <Card title="Society at a glance" subtitle="Registered under the Maharashtra Co-operative Societies Act">
          <div className="society-grid">
            <div>
              <span className="meta-label">Registration</span>
              <strong className="mono">{society.registration}</strong>
            </div>
            <div>
              <span className="meta-label">Established</span>
              <strong>{society.established}</strong>
            </div>
            <div>
              <span className="meta-label">Units</span>
              <strong>{society.units} flats across 4 blocks</strong>
            </div>
            <div>
              <span className="meta-label">Address</span>
              <strong>{society.address}</strong>
            </div>
          </div>
          <div className="banner">
            <span className="banner-icon"><Icon name="shield" size={17} /></span>
            <p>
              <strong>{kpis.unmatchedCount} receipts need reconciliation.</strong> {inr(kpis.unmatchedValue)} is yet to be
              matched with the bank statement.
            </p>
            <Link to="/reconciliation" className="btn btn-subtle btn-sm">Reconcile</Link>
          </div>
        </Card>
      </div>
    </div>
  );
}
