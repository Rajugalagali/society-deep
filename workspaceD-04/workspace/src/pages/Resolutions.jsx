import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { fmtDate, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, StatCard, Tabs, useToast,
} from "../components/UI";

const TONE = { Open: "amber", Passed: "green", Rejected: "red" };
const CHOICES = ["For", "Against", "Abstain"];

export default function Resolutions() {
  const { role } = useRole();
  const toast = useToast();
  const [tab, setTab] = useState("All");
  const [voting, setVoting] = useState(null);
  const [choice, setChoice] = useState("For");
  const [voterId, setVoterId] = useState(role.memberId || "");
  const [creating, setCreating] = useState(false);
  const [form, setForm] = useState({ title: "", description: "", type: "Committee", closesAt: "2026-11-06" });
  const { data, loading, reload } = useFetch(`/api/resolutions?memberId=${role.memberId || ""}`);
  const { data: memberData } = useFetch("/api/members");

  const resolutions = data?.resolutions || [];
  const summary = data?.summary || { open: 0, passed: 0, rejected: 0, averageTurnout: 0 };
  const members = memberData?.members || [];
  const canManage = ["admin", "chairman"].includes(role.key);
  const eligible = members.length || 56;

  const visible = useMemo(
    () => resolutions.filter((r) => tab === "All" || r.status === tab),
    [resolutions, tab]
  );

  const openVote = (resolution) => {
    setChoice("For");
    setVoterId(role.memberId || "");
    setVoting(resolution);
  };

  const castVote = async (event) => {
    event.preventDefault();
    if (!voterId) return toast("Select the member voting", "error");
    try {
      await apiSend(`/api/resolutions/${voting.id}/vote`, { memberId: voterId, choice });
      toast(`Vote recorded — ${choice}`);
      setVoting(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const closeVoting = async (resolution) => {
    try {
      const result = await apiSend(`/api/resolutions/${resolution.id}/close`, {}, "POST");
      toast(`Voting closed — resolution ${result.status.toLowerCase()}`);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const create = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) return toast("Add a resolution title", "error");
    try {
      await apiSend("/api/resolutions", form);
      toast("Resolution opened for voting");
      setCreating(false);
      setForm({ title: "", description: "", type: "Committee", closesAt: "2026-11-06" });
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Committee & democracy"
        title="Resolutions & voting"
        description="Proposals before the society — cast your vote, track turnout and record committee decisions."
      >
        {canManage && <Button icon="plus" onClick={() => setCreating(true)}>New resolution</Button>}
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Open for voting" value={summary.open} tone="amber" icon="clock" sub="Awaiting member votes" />
        <StatCard label="Passed" value={summary.passed} tone="green" icon="check" sub="Carried by majority" />
        <StatCard label="Rejected" value={summary.rejected} tone="red" icon="close" sub="Did not carry" />
        <StatCard label="Average turnout" value={`${summary.averageTurnout}%`} tone="violet" icon="users" sub={`${eligible} eligible voters`} />
      </div>

      <Card bodyClass="flush">
        <div className="toolbar toolbar-wrap">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { key: "All", label: "All", count: resolutions.length },
              { key: "Open", label: "Open", count: summary.open },
              { key: "Passed", label: "Passed", count: summary.passed },
              { key: "Rejected", label: "Rejected", count: summary.rejected },
            ]}
          />
          <span className="muted small">One vote per unit · secret ballot</span>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={5} /></div>
        ) : !visible.length ? (
          <EmptyState icon="scale" title="No resolutions here" description="Proposals for this view will appear here." />
        ) : (
          <div className="resolution-list">
            {visible.map((resolution) => {
              const total = resolution.totalVotes || 0;
              const share = (count) => (total ? Math.round((count / total) * 100) : 0);
              return (
                <article key={resolution.id} className="resolution-card">
                  <div className="resolution-head">
                    <div>
                      <div className="resolution-meta">
                        <Badge tone={TONE[resolution.status]} dot>{resolution.status}</Badge>
                        <span>{resolution.type}</span>
                        <span className="mono">{resolution.id}</span>
                      </div>
                      <h3>{resolution.title}</h3>
                      <p>{resolution.description}</p>
                    </div>
                    <div className="resolution-side">
                      <span className="muted small">Turnout</span>
                      <strong>{resolution.turnout}%</strong>
                      <span className="muted small">{total} of {resolution.eligible} votes</span>
                    </div>
                  </div>

                  <div className="vote-bars">
                    {CHOICES.map((option) => {
                      const count = resolution.counts[option.toLowerCase()] || 0;
                      return (
                        <div key={option} className={`vote-row vote-${option.toLowerCase()}`}>
                          <span className="vote-label">{option}</span>
                          <div className="vote-track"><span style={{ width: `${share(count)}%` }} /></div>
                          <strong className="mono">{count}</strong>
                        </div>
                      );
                    })}
                  </div>

                  <div className="resolution-foot">
                    <div className="resolution-dates">
                      <span><Icon name="calendar" size={14} /> Opened {fmtDate(resolution.openedAt)}</span>
                      <span><Icon name="clock" size={14} /> {resolution.status === "Open" ? "Closes" : "Closed"} {fmtDate(resolution.closedAt || resolution.closesAt)}</span>
                    </div>
                    <div className="resolution-actions">
                      {resolution.userVote && (
                        <Badge tone="blue" dot>Your vote: {resolution.userVote}</Badge>
                      )}
                      {resolution.status === "Open" && !resolution.userVote && (role.memberId || canManage) && (
                        <Button size="sm" icon="check" onClick={() => openVote(resolution)}>
                          {role.memberId ? "Cast my vote" : "Record vote"}
                        </Button>
                      )}
                      {canManage && resolution.status === "Open" && (
                        <Button size="sm" variant="outline" onClick={() => closeVoting(resolution)}>
                          Close voting
                        </Button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </Card>

      <Modal
        open={!!voting}
        onClose={() => setVoting(null)}
        title="Cast your vote"
        subtitle={voting?.title}
        footer={
          <>
            <Button variant="ghost" onClick={() => setVoting(null)}>Cancel</Button>
            <Button type="submit" form="vote-form" icon="check">Submit vote</Button>
          </>
        }
      >
        <form id="vote-form" className="form-grid" onSubmit={castVote}>
          {!role.memberId && (
            <Field label="Voting member" className="span-2" hint="Staff-assisted voting — select the member casting the vote.">
              <Select value={voterId} onChange={(e) => setVoterId(e.target.value)} required>
                <option value="">Select a member</option>
                {members.map((m) => (
                  <option key={m.id} value={m.id}>{m.name} · {m.unit}</option>
                ))}
              </Select>
            </Field>
          )}
          <div className="vote-choices span-2">
            {CHOICES.map((option) => (
              <button
                key={option}
                type="button"
                className={`vote-choice ${choice === option ? "active" : ""}`}
                onClick={() => setChoice(option)}
              >
                <span className={`legend-dot dot-${option === "For" ? "green" : option === "Against" ? "red" : "amber"}`} />
                {option}
              </button>
            ))}
          </div>
          <p className="form-note span-2">Your vote is final once submitted and cannot be changed.</p>
        </form>
      </Modal>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="New resolution"
        subtitle="Open a proposal for member voting."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
            <Button type="submit" form="resolution-create" icon="send">Open voting</Button>
          </>
        }
      >
        <form id="resolution-create" className="form-grid" onSubmit={create}>
          <Field label="Resolution title" className="span-2">
            <Input placeholder="Install EV charging points in the basement" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required />
          </Field>
          <Field label="Description" className="span-2">
            <Input placeholder="What members are voting on and the cost involved" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
          </Field>
          <Field label="Type">
            <Select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
              <option>Committee</option>
              <option>EGM</option>
              <option>Event</option>
              <option>AGM</option>
            </Select>
          </Field>
          <Field label="Voting closes on">
            <Input type="date" value={form.closesAt} onChange={(e) => setForm({ ...form, closesAt: e.target.value })} required />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
