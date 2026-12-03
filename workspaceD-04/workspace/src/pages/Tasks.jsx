import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { fmtDate, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Badge, Button, Card, EmptyState, LoadingBlock, PageHeader, StatCard, Tabs, useToast,
} from "../components/UI";

const PRIORITY_TONE = { Urgent: "red", High: "amber", Medium: "blue", Low: "gray" };

export default function Tasks() {
  const { role } = useRole();
  const toast = useToast();
  const [tab, setTab] = useState("Active");
  const { data, loading, reload } = useFetch(`/api/complaints?assignedTo=${encodeURIComponent(role.person)}`);
  const tasks = data?.complaints || [];
  const summary = data?.summary || { total: 0, open: 0, inProgress: 0, resolved: 0, urgent: 0, avgRating: null };

  const rows = useMemo(() => {
    const sorted = [...tasks].sort((a, b) => {
      const rank = { Urgent: 0, High: 1, Medium: 2, Low: 3 };
      const statusRank = (c) => (c.status === "Resolved" ? 1 : 0);
      return statusRank(a) - statusRank(b) || rank[a.priority] - rank[b.priority] || (a.dueDate > b.dueDate ? 1 : -1);
    });
    if (tab === "Active") return sorted.filter((t) => t.status !== "Resolved");
    if (tab === "Resolved") return sorted.filter((t) => t.status === "Resolved");
    return sorted;
  }, [tasks, tab]);

  const overdue = tasks.filter((t) => t.status !== "Resolved" && t.dueDate < "2026-10-23");

  const update = async (task, status) => {
    try {
      await apiSend(`/api/complaints/${task.id}`, { status }, "PATCH");
      toast(status === "Resolved" ? `${task.id} marked resolved` : `${task.id} started — resident notified`);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow={`${role.label} workspace`}
        title="My work orders"
        description={`Complaints assigned to ${role.person}. Start a job when you reach the flat and mark it resolved with a note.`}
      >
        <Button variant="outline" icon="refresh" onClick={() => reload(true)}>Refresh</Button>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Assigned to me" value={summary.total} tone="blue" icon="invoice" sub={`${summary.open} not started`} />
        <StatCard label="In progress" value={summary.inProgress} tone="amber" icon="clock" sub={`${overdue.length} past due date`} />
        <StatCard label="Resolved" value={summary.resolved} tone="green" icon="check" sub="All time" />
        <StatCard label="Resident rating" value={summary.avgRating ? `${summary.avgRating} / 5` : "—"} tone="violet" icon="sparkles" sub="Average on closed jobs" />
      </div>

      <Card bodyClass="flush">
        <div className="toolbar toolbar-wrap">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { key: "Active", label: "Active", count: tasks.filter((t) => t.status !== "Resolved").length },
              { key: "In Progress", label: "In progress", count: summary.inProgress },
              { key: "Resolved", label: "Resolved", count: summary.resolved },
              { key: "All", label: "All", count: tasks.length },
            ]}
          />
          <span className="muted small">Sorted by priority and due date</span>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={6} /></div>
        ) : !rows.length ? (
          <EmptyState icon="check" title="No work orders here" description="New assignments from the society office will appear in this queue." />
        ) : (
          <div className="task-list">
            {rows.map((t) => {
              const late = t.status !== "Resolved" && t.dueDate < "2026-10-23";
              return (
                <article key={t.id} className={`task-card ${late ? "is-late" : ""}`}>
                  <div className="task-stripe" data-priority={t.priority} />
                  <div className="task-main">
                    <div className="task-tags">
                      <Badge tone={PRIORITY_TONE[t.priority]} dot>{t.priority}</Badge>
                      <Badge tone="gray">{t.category}</Badge>
                      <Badge tone={t.status === "Resolved" ? "green" : t.status === "In Progress" ? "amber" : "gray"} dot>{t.status}</Badge>
                      {late && <Badge tone="red">Overdue</Badge>}
                    </div>
                    <h3>{t.title}</h3>
                    <p>{t.description}</p>
                    <div className="task-meta">
                      <span><Icon name="home" size={14} /> {t.unit} · {t.memberName}</span>
                      <span><Icon name="clock" size={14} /> Due {fmtDate(t.dueDate)}</span>
                      <span className="mono">{t.id}</span>
                    </div>
                  </div>
                  <div className="task-actions">
                    {t.status === "Open" && (
                      <Button size="sm" icon="arrowRight" onClick={() => update(t, "In Progress")}>Start job</Button>
                    )}
                    {t.status === "In Progress" && (
                      <Button size="sm" icon="check" onClick={() => update(t, "Resolved")}>Mark resolved</Button>
                    )}
                    {t.status === "Resolved" && (
                      <div className="task-resolved">
                        <span><Icon name="check" size={15} /> Resolved {fmtDate(t.resolvedAt)}</span>
                        {t.rating && <span className="task-rating"><Icon name="sparkles" size={13} /> {t.rating}/5</span>}
                      </div>
                    )}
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
