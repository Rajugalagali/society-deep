import { useMemo, useState } from "react";
import { downloadCsv, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Avatar, Badge, Button, Card, EmptyState, LoadingBlock, PageHeader,
  Select, StatCard, useToast,
} from "../components/UI";

const stamp = (iso) => {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { date: iso, time: "" };
  return {
    date: date.toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" }),
    time: date.toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" }),
  };
};

const category = (action) => {
  if (/Payment|Invoice|Expense|Reconcil/i.test(action)) return "Financial";
  if (/Visitor|Parking|Complaint/i.test(action)) return "Security";
  return "Administrative";
};

const TONE = { Financial: "green", Administrative: "blue", Security: "amber" };

export default function Audit() {
  const { role } = useRole();
  const toast = useToast();
  const [query, setQuery] = useState("");
  const [roleFilter, setRoleFilter] = useState("All");
  const [categoryFilter, setCategoryFilter] = useState("All");
  const { data, loading } = useFetch("/api/audit?limit=300");

  const logs = data?.logs || [];
  const summary = data?.summary || { financial: 0, administrative: 0, security: 0, actors: 0 };
  const roles = data?.roles || [];
  const isAdmin = ["admin", "chairman", "super_admin"].includes(role.key);

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return logs.filter((log) => {
      const matchRole = roleFilter === "All" || log.role === roleFilter;
      const matchCategory = categoryFilter === "All" || category(log.action) === categoryFilter;
      const matchSearch = !search || `${log.actor} ${log.action} ${log.entity} ${log.detail} ${log.ip}`.toLowerCase().includes(search);
      return matchRole && matchCategory && matchSearch;
    });
  }, [logs, query, roleFilter, categoryFilter]);

  const exportLog = () => {
    downloadCsv(
      "society-audit-log.csv",
      visible.map((log) => ({
        timestamp: log.at,
        actor: log.actor,
        role: log.role,
        action: log.action,
        category: category(log.action),
        entity: log.entity,
        detail: log.detail,
        ip: log.ip,
      }))
    );
    toast("Audit log exported");
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Governance & compliance"
        title="Audit log"
        description="Every financial, administrative and security action in the society — who did what, when and from where."
      >
        <Button variant="outline" icon="download" onClick={exportLog} disabled={!visible.length}>
          Export log
        </Button>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Events recorded" value={logs.length} tone="blue" icon="receipt" sub={`${summary.actors} people active`} />
        <StatCard label="Financial actions" value={summary.financial} tone="green" icon="wallet" sub="Payments, invoices and expenses" />
        <StatCard label="Administrative" value={summary.administrative} tone="violet" icon="settings" sub="Notices, documents and settings" />
        <StatCard label="Security events" value={summary.security} tone="amber" icon="shield" sub="Visitors, parking and complaints" />
      </div>

      <Card
        title="Activity trail"
        subtitle={isAdmin ? "Immutable record retained for statutory audits." : "Read-only view of society activity."}
        bodyClass="flush"
        action={<span className="audit-retention"><Icon name="shield" size={14} /> Retention: 7 years</span>}
      >
        <div className="toolbar toolbar-wrap card-toolbar">
          <div className="input-icon">
            <Icon name="search" size={16} />
            <input
              className="input"
              placeholder="Search actor, action, entity or IP"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>
          <div className="toolbar-right">
            <Select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              <option>All</option>
              <option>Financial</option>
              <option>Administrative</option>
              <option>Security</option>
            </Select>
            <Select value={roleFilter} onChange={(e) => setRoleFilter(e.target.value)}>
              <option>All</option>
              {roles.map((r) => <option key={r}>{r}</option>)}
            </Select>
          </div>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={7} /></div>
        ) : !visible.length ? (
          <EmptyState icon="search" title="No audit events" description="Try clearing the filters or search term." />
        ) : (
          <div className="audit-list">
            {visible.map((log) => {
              const when = stamp(log.at);
              return (
                <article key={log.id} className="audit-row">
                  <div className="audit-when">
                    <strong>{when.date}</strong>
                    <span>{when.time}</span>
                  </div>
                  <Avatar name={log.actor} size={34} />
                  <div className="audit-what">
                    <div className="audit-title">
                      <strong>{log.actor}</strong>
                      <span className="muted small">{log.role}</span>
                      <Badge tone={TONE[category(log.action)]}>{category(log.action)}</Badge>
                    </div>
                    <p>
                      {log.action} <span className="mono audit-entity">{log.entity}</span>
                    </p>
                    <div className="audit-detail">{log.detail}</div>
                  </div>
                  <div className="audit-ip">
                    <span className="mono">{log.ip}</span>
                    <span className="muted small">{when.time}</span>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Card>
    </div>
  );
}
