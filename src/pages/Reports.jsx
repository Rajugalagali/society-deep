import { downloadCsv, fmtDate, inr, percent, useFetch } from "../utils";
import Icon from "../components/Icons";
import { Badge, Button, Card, LoadingBlock, PageHeader, ProgressBar, StatCard, useToast } from "../components/UI";
import { BlockBars, Donut, Legend } from "../components/Charts";

const EXPENSE_COLORS = ["#1a8a9c", "#156878", "#5bb8c6", "#e0b04a", "#7ec8d4", "#8aa3b0"];

export default function Reports() {
  const { data, loading, error } = useFetch("/api/reports");
  const toast = useToast();

  if (loading && !data) {
    return (
      <div className="page">
        <PageHeader eyebrow="Reports" title="Reports & documentation" description="Preparing the latest financial pack." />
        <Card><LoadingBlock rows={7} /></Card>
      </div>
    );
  }
  if (error || !data) {
    return <div className="page"><PageHeader title="Unable to load reports" description={error} /></div>;
  }

  const { months, expenses, totalExpenses, totalCollected, totalBilled, totalOutstanding, surplus, blockStats, society } = data;
  const current = months[months.length - 1];

  const exportMonthly = () => {
    downloadCsv(
      "deep-kiran-monthly-collection-report.csv",
      months.map((m) => ({
        Month: m.label,
        Invoices: m.invoices,
        "Paid invoices": m.paidInvoices,
        Billed: m.billed,
        Collected: m.collected,
        Outstanding: m.outstanding,
        "Collection rate (%)": m.rate,
      }))
    );
    toast("Monthly collection report downloaded");
  };

  const exportBlocks = () => {
    downloadCsv(
      "deep-kiran-block-wise-report.csv",
      blockStats.map((b) => ({
        Block: b.block,
        Units: b.units,
        Billed: b.billed,
        Collected: b.collected,
        Outstanding: b.outstanding,
        "Collection rate (%)": b.rate,
      }))
    );
    toast("Block-wise collection report downloaded");
  };

  const exportExpenses = () => {
    downloadCsv(
      "deep-kiran-expense-register.csv",
      expenses.map((e) => ({ Head: e.category, "Amount (INR)": e.amount }))
    );
    toast("Expense register downloaded");
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow={`Financial year 2026–27 · ${society.name}`}
        title="Reports & documentation"
        description="Monthly collection statements, block-wise performance and the society expense register — ready to share with members."
      >
        <Button variant="outline" icon="download" onClick={exportMonthly}>Download CSV</Button>
        <Button icon="receipt" onClick={() => window.print()}>Print report</Button>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Total billed (FY)" value={inr(totalBilled, true)} tone="green" icon="invoice" sub={`${months.reduce((s, m) => s + m.invoices, 0)} invoices raised`} />
        <StatCard label="Total collected" value={inr(totalCollected, true)} tone="blue" icon="wallet" sub={`${percent(totalCollected, totalBilled)}% of billed amount`} />
        <StatCard label="Outstanding" value={inr(totalOutstanding, true)} tone="amber" icon="clock" sub="To be recovered from members" />
        <StatCard label="Operating surplus" value={inr(surplus, true)} tone="violet" icon="chart" sub={`Expenses ${inr(totalExpenses, true)}`} />
      </div>

      <div className="grid grid-main-side align-start">
        <Card
          title="Monthly collection statement"
          subtitle="Billing and recovery for the current financial year"
          action={<Button size="sm" variant="subtle" icon="download" onClick={exportMonthly}>Export</Button>}
          bodyClass="flush"
        >
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Billing cycle</th>
                  <th className="right">Billed</th>
                  <th className="right">Collected</th>
                  <th className="right">Outstanding</th>
                  <th className="rate-col">Collection rate</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {months.slice().reverse().map((m) => (
                  <tr key={m.period}>
                    <td>
                      <strong>{m.label}</strong>
                      <div className="cell-sub">{m.paidInvoices} of {m.invoices} invoices paid</div>
                    </td>
                    <td className="right">{inr(m.billed)}</td>
                    <td className="right strong">{inr(m.collected)}</td>
                    <td className={`right ${m.outstanding ? "warning-text" : "muted"}`}>{m.outstanding ? inr(m.outstanding) : "—"}</td>
                    <td className="rate-col">
                      <div className="rate-cell">
                        <ProgressBar value={m.rate} tone={m.rate >= 90 ? "green" : m.rate >= 75 ? "amber" : "red"} />
                        <span>{m.rate}%</span>
                      </div>
                    </td>
                    <td>
                      {m.period === current.period ? <Badge tone="amber" dot>In progress</Badge> : <Badge tone="green">Closed</Badge>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="table-note">
            Figures are updated live from the billing ledger. October is the current open cycle.
          </div>
        </Card>

        <div className="side-stack">
          <Card title="Recovery health" subtitle="Current financial year">
            <div className="health">
              <div className="health-ring">
                <Donut
                  data={[
                    { label: "Collected", value: totalCollected, color: "#1a8a9c" },
                    { label: "Outstanding", value: totalOutstanding, color: "#dce8ec" },
                  ]}
                  centerLabel="Collected"
                  centerValue={`${percent(totalCollected, totalBilled)}%`}
                  size={158}
                  thickness={16}
                />
              </div>
              <div className="health-copy">
                <div><span>Recovered</span><strong>{inr(totalCollected, true)}</strong></div>
                <div><span>Pending</span><strong>{inr(totalOutstanding, true)}</strong></div>
                <p>Society policy targets a 95% collection rate each cycle.</p>
              </div>
            </div>
          </Card>

          <Card title="Report pack" subtitle="Share with society members">
            <ul className="export-list">
              <li>
                <span className="export-icon"><Icon name="chart" size={16} /></span>
                <div><strong>Collection summary</strong><span>Monthly billed vs collected</span></div>
                <button onClick={exportMonthly} aria-label="Download"><Icon name="download" size={16} /></button>
              </li>
              <li>
                <span className="export-icon"><Icon name="building" size={16} /></span>
                <div><strong>Block-wise recovery</strong><span>Performance across 4 blocks</span></div>
                <button onClick={exportBlocks} aria-label="Download"><Icon name="download" size={16} /></button>
              </li>
              <li>
                <span className="export-icon"><Icon name="receipt" size={16} /></span>
                <div><strong>Expense register</strong><span>Operational spends by head</span></div>
                <button onClick={exportExpenses} aria-label="Download"><Icon name="download" size={16} /></button>
              </li>
            </ul>
            <p className="generated">Generated {fmtDate(data.generatedAt.slice(0, 10))} · Deep-Kiran Society</p>
          </Card>
        </div>
      </div>

      <div className="grid grid-2">
        <Card title="Block-wise recovery" subtitle="Collected against billed for the financial year">
          <div className="block-chart-wrap">
            <BlockBars data={blockStats} />
            <div className="block-meta">
              {blockStats.map((b) => (
                <div key={b.block}>
                  <span>Block {b.block} · {b.units} units</span>
                  <strong>{inr(b.collected, true)} <em>/ {inr(b.billed, true)}</em></strong>
                </div>
              ))}
            </div>
          </div>
          <div className="chart-key chart-key-foot">
            <span><i style={{ background: "#1a8a9c" }} /> Collected</span>
            <span><i style={{ background: "#dce8ec" }} /> Billed</span>
          </div>
        </Card>

        <Card title="Expense register" subtitle="Where the maintenance money goes">
          <div className="mix-body">
            <Donut
              data={expenses.map((e, i) => ({ label: e.category, value: e.amount, color: EXPENSE_COLORS[i % EXPENSE_COLORS.length] }))}
              centerLabel="Spent"
              centerValue={inr(totalExpenses, true)}
              size={168}
              thickness={20}
            />
            <Legend
              items={expenses.map((e, i) => ({
                label: e.category,
                value: inr(e.amount, true),
                color: EXPENSE_COLORS[i % EXPENSE_COLORS.length],
              }))}
            />
          </div>
        </Card>
      </div>

      <Card title="Financial position" subtitle="Collection against operating expenditure, current financial year">
        <div className="position-grid">
          <div>
            <span className="meta-label">Collected from members</span>
            <strong className="position-value">{inr(totalCollected)}</strong>
          </div>
          <div>
            <span className="meta-label">Operating expenses</span>
            <strong className="position-value">{inr(totalExpenses)}</strong>
          </div>
          <div>
            <span className="meta-label">Net surplus</span>
            <strong className={`position-value ${surplus >= 0 ? "positive" : "warning-text"}`}>{inr(surplus)}</strong>
          </div>
          <div>
            <span className="meta-label">Outstanding recoverable</span>
            <strong className="position-value warning-text">{inr(totalOutstanding)}</strong>
          </div>
        </div>
        <div className="position-bar">
          <span style={{ width: `${Math.min(100, percent(totalExpenses, Math.max(totalCollected, 1)))}%` }} />
        </div>
        <p className="position-note">
          {percent(totalExpenses, Math.max(totalCollected, 1))}% of collections consumed by operating expenditure. Surplus is
          transferred to the sinking fund and repairs reserve.
        </p>
      </Card>
    </div>
  );
}
