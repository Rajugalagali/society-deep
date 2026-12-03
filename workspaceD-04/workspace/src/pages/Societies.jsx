import { useNavigate } from "react-router-dom";
import { fmtDate, inr, useFetch } from "../utils";
import {
  Badge, Button, Card, EmptyState, LoadingBlock,
  PageHeader, ProgressBar, StatCard, useToast,
} from "../components/UI";

const STATUS_TONE = { Active: "green", Trial: "amber", Suspended: "red", Pending: "amber", Expired: "red", Cancelled: "gray" };
const PLAN_TONE = {
  Enterprise: "violet",
  Growth: "blue",
  Essential: "gray",
  Trial: "green",
  "White Label Plan": "violet",
  "Delygo smart": "blue",
  "Basic Plan": "gray",
  "Premium Plan": "blue",
  "Enterprise Plan": "violet",
};

export default function Societies() {
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading } = useFetch("/api/platform");

  const societies = data?.societies || [];
  const summary = data?.summary || { societies: 0, active: 0, units: 0, residents: 0, mrr: 0, avgCollection: 0 };
  const plans = ["Essential", "Growth", "Enterprise"];

  return (
    <div className="page">
      <PageHeader
        eyebrow="Platform administration"
        title="Societies"
        description="Every society on the platform — subscriptions, adoption, collection health and account status."
      >
        <Button icon="plus" onClick={() => navigate("/societies/new")}>Create New Society</Button>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Societies" value={summary.societies} tone="blue" icon="building" sub={`${summary.active} active accounts`} />
        <StatCard label="Units managed" value={summary.units.toLocaleString("en-IN")} tone="violet" icon="home" sub={`${summary.residents.toLocaleString("en-IN")} residents`} />
        <StatCard label="Monthly recurring revenue" value={inr(summary.mrr)} tone="green" icon="wallet" sub="Across paid plans" />
        <StatCard label="Avg collection rate" value={`${summary.avgCollection}%`} tone="amber" icon="chart" sub="Trailing 30 days" />
      </div>

      <div className="plan-grid">
        {plans.map((p) => {
          const count = societies.filter((s) => s.plan === p).length;
          const price = p === "Enterprise" ? 32900 : p === "Growth" ? 14900 : 4900;
          return (
            <div key={p} className={`plan-card plan-${p.toLowerCase()}`}>
              <div className="plan-top">
                <Badge tone={PLAN_TONE[p]} dot>{p}</Badge>
                <span>{count} {count === 1 ? "society" : "societies"}</span>
              </div>
              <strong>{inr(price)}<small>/month</small></strong>
              <p>{p === "Enterprise" ? "Multi-society groups, SSO and dedicated success manager." : p === "Growth" ? "Full finance, resident app and gate management." : "Core billing and notices for smaller societies."}</p>
            </div>
          );
        })}
      </div>

      <Card bodyClass="flush">
        <header className="card-head">
          <div>
            <h2 className="card-title">All societies</h2>
            <p className="card-subtitle">Subscription and collection performance</p>
          </div>
          <div className="card-action">
            <Button variant="outline" size="sm" icon="download" onClick={() => toast("Societies report exported")}>Export</Button>
          </div>
        </header>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={5} /></div>
        ) : !societies.length ? (
          <EmptyState icon="building" title="No societies yet" description="Onboard the first society to get started." />
        ) : (
          <div className="table-wrap">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>Society</th>
                  <th>Plan</th>
                  <th className="right">Units</th>
                  <th className="right">Residents</th>
                  <th>Collection</th>
                  <th className="right">MRR</th>
                  <th>Joined</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {societies.map((s) => (
                  <tr key={s.id}>
                    <td>
                      <strong>{s.name}</strong>
                      <div className="cell-sub">{[s.city, s.state, s.admin && `admin ${s.admin}`].filter(Boolean).join(" · ")}</div>
                    </td>
                    <td><Badge tone={PLAN_TONE[s.plan]}>{s.plan}</Badge></td>
                    <td className="right mono">{s.units}</td>
                    <td className="right mono">{s.residents}</td>
                    <td>
                      <div className="attendance">
                        <ProgressBar value={s.collectionRate} tone={s.collectionRate >= 90 ? "green" : s.collectionRate >= 80 ? "amber" : "red"} />
                        <span>{s.collectionRate}%</span>
                      </div>
                    </td>
                    <td className="right mono">{s.mrr ? inr(s.mrr) : "—"}</td>
                    <td className="mono">{fmtDate(s.joined)}</td>
                    <td><Badge tone={STATUS_TONE[s.status]} dot>{s.status}</Badge></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

    </div>
  );
}
