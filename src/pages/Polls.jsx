import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { fmtDate, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Avatar, Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, StatCard, Tabs, useToast,
} from "../components/UI";

const TYPE_TONE = { Poll: "blue", "Formal vote": "violet" };

const emptyPoll = {
  title: "",
  description: "",
  type: "Poll",
  startsAt: "",
  endsAt: "",
  allowMultiple: false,
  anonymous: false,
  options: ["", ""],
};

const trimTime = (value) => (value ? value.replace("T", " · ") : "");

export default function Polls() {
  const { role } = useRole();
  const toast = useToast();
  const [tab, setTab] = useState("All");
  const [creating, setCreating] = useState(false);
  const [voting, setVoting] = useState(null);
  const [picked, setPicked] = useState([]);
  const [voterId, setVoterId] = useState(role.memberId || "");
  const [form, setForm] = useState(emptyPoll);
  const { data, loading, reload } = useFetch(`/api/polls?memberId=${role.memberId || ""}`);
  const { data: memberData } = useFetch("/api/members");

  const polls = data?.polls || [];
  const summary = data?.summary || { total: 0, open: 0, closed: 0, multipleChoice: 0, anonymous: 0, votesCast: 0 };
  const members = memberData?.members || [];
  const canManage = ["admin", "chairman"].includes(role.key);
  const canVote = Boolean(role.memberId) || canManage;

  const visible = useMemo(
    () =>
      polls.filter((poll) => {
        if (tab === "Open") return poll.status === "Open";
        if (tab === "Closed") return poll.status !== "Open";
        if (tab === "My votes") return Boolean(poll.userVote);
        return true;
      }),
    [polls, tab]
  );

  const openCreate = () => {
    setForm(emptyPoll);
    setCreating(true);
  };

  const updateOption = (index, value) => {
    setForm((current) => ({
      ...current,
      options: current.options.map((option, i) => (i === index ? value : option)),
    }));
  };

  const addOption = () => {
    if (form.options.length >= 10) return;
    setForm((current) => ({ ...current, options: [...current.options, ""] }));
  };

  const removeOption = (index) => {
    if (form.options.length <= 2) return toast("A poll needs at least two options", "error");
    setForm((current) => ({ ...current, options: current.options.filter((_, i) => i !== index) }));
  };

  const create = async (event) => {
    event.preventDefault();
    if (!form.title.trim()) return toast("Add a poll title", "error");
    const options = form.options.map((option) => option.trim()).filter(Boolean);
    if (options.length < 2) return toast("Add at least two options", "error");
    try {
      await apiSend("/api/polls", {
        ...form,
        options,
        createdBy: role.person,
        startsAt: form.startsAt ? form.startsAt : undefined,
        endsAt: form.endsAt ? form.endsAt : undefined,
      });
      toast("Poll created and opened for voting");
      setCreating(false);
      setForm(emptyPoll);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const openVote = (poll) => {
    setVoterId(role.memberId || "");
    setPicked(poll.userVote || []);
    setVoting(poll);
  };

  const toggleOption = (optionId) => {
    if (!voting) return;
    if (voting.allowMultiple) {
      setPicked((current) =>
        current.includes(optionId) ? current.filter((id) => id !== optionId) : [...current, optionId]
      );
    } else {
      setPicked([optionId]);
    }
  };

  const castVote = async (event) => {
    event.preventDefault();
    if (!voterId) return toast("Select the member voting", "error");
    if (!picked.length) return toast("Select an option", "error");
    try {
      await apiSend(`/api/polls/${voting.id}/vote`, { memberId: voterId, optionIds: picked });
      toast("Vote recorded");
      setVoting(null);
      setPicked([]);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const closePoll = async (poll) => {
    try {
      await apiSend(`/api/polls/${poll.id}/close`, {}, "POST");
      toast(`Poll closed — ${poll.title}`);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const removePoll = async (poll) => {
    try {
      await apiSend(`/api/polls/${poll.id}`, {}, "DELETE");
      toast("Poll removed");
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Community voice"
        title="Polls & voting"
        description="Run quick opinion polls and formal society votes — one vote per unit, with live results and turnout."
      >
        {canManage && <Button icon="plus" onClick={openCreate}>Create poll</Button>}
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Open polls" value={summary.open} tone="amber" icon="clock" sub="Accepting votes now" />
        <StatCard label="Closed" value={summary.closed} tone="gray" icon="check" sub="Results published" />
        <StatCard label="Votes cast" value={summary.votesCast} tone="green" icon="users" sub={`Across ${summary.total} polls`} />
        <StatCard label="Multiple choice" value={summary.multipleChoice} tone="violet" icon="scale" sub={`${summary.anonymous} anonymous`} />
      </div>

      <Card bodyClass="flush">
        <div className="toolbar toolbar-wrap">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { key: "All", label: "All", count: polls.length },
              { key: "Open", label: "Open", count: summary.open },
              { key: "Closed", label: "Closed", count: summary.closed },
              ...(role.memberId ? [{ key: "My votes", label: "My votes", count: polls.filter((p) => p.userVote).length }] : []),
            ]}
          />
          <span className="muted small">One vote per unit · results update live</span>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={4} /></div>
        ) : !visible.length ? (
          <EmptyState icon="chart" title="No polls here" description="Polls created by the committee will appear here." />
        ) : (
          <div className="poll-list">
            {visible.map((poll) => (
              <article key={poll.id} className="poll-card">
                <div className="poll-head">
                  <div>
                    <div className="poll-meta">
                      <Badge tone={poll.status === "Open" ? "amber" : "gray"} dot>{poll.status}</Badge>
                      <Badge tone={TYPE_TONE[poll.type] || "blue"}>{poll.type}</Badge>
                      {poll.allowMultiple && <span>Multiple choices</span>}
                      {poll.anonymous && (
                        <span className="poll-anon"><Icon name="shield" size={12} /> Anonymous</span>
                      )}
                      <span className="mono">{poll.id}</span>
                    </div>
                    <h3>{poll.title}</h3>
                    {poll.description && <p>{poll.description}</p>}
                    <div className="poll-byline">
                      <Avatar name={poll.createdBy} size={22} />
                      <span>{poll.createdBy}</span>
                      <span className="poll-dot">·</span>
                      <span>{fmtDate(poll.createdAt)}</span>
                    </div>
                  </div>
                  <div className="poll-side">
                    <span className="muted small">Turnout</span>
                    <strong>{poll.turnout}%</strong>
                    <span className="muted small">{poll.totalVotes} of {poll.eligible} votes</span>
                  </div>
                </div>

                <div className="poll-options">
                  {poll.options.map((option) => {
                    const isMine = poll.userVote?.includes(option.id);
                    const isWinner = poll.status !== "Open" && poll.leadingOption?.id === option.id && option.votes > 0;
                    return (
                      <div key={option.id} className={`poll-option ${isMine ? "is-mine" : ""} ${isWinner ? "is-winner" : ""}`}>
                        <div className="poll-option-top">
                          <span className="poll-option-label">
                            {isWinner && <Icon name="check" size={13} />}
                            {option.label}
                            {isMine && <Badge tone="green">Your vote</Badge>}
                          </span>
                          <span className="poll-option-count mono">
                            {option.votes} {option.votes === 1 ? "vote" : "votes"} · {option.share}%
                          </span>
                        </div>
                        <div className="poll-track">
                          <span style={{ width: `${option.share}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>

                <div className="poll-foot">
                  <div className="poll-dates">
                    <span><Icon name="calendar" size={14} /> Opened {trimTime(poll.startsAt) || fmtDate(poll.createdAt)}</span>
                    <span>
                      <Icon name="clock" size={14} />
                      {poll.status === "Open" ? " Closes " : " Closed "}
                      {trimTime(poll.endsAt) || (poll.closedAt ? fmtDate(poll.closedAt) : "No deadline")}
                    </span>
                  </div>
                  <div className="poll-actions">
                    {poll.status === "Open" && canVote && !poll.userVote && (
                      <Button size="sm" icon="check" onClick={() => openVote(poll)}>
                        {role.memberId ? "Cast my vote" : "Record vote"}
                      </Button>
                    )}
                    {poll.status !== "Open" && poll.leadingOption && (
                      <Badge tone="green" dot>Leading: {poll.leadingOption.label}</Badge>
                    )}
                    {canManage && poll.status === "Open" && (
                      <Button size="sm" variant="outline" onClick={() => closePoll(poll)}>
                        Close poll
                      </Button>
                    )}
                    {canManage && poll.status !== "Open" && (
                      <Button size="sm" variant="danger" onClick={() => removePoll(poll)}>
                        Delete
                      </Button>
                    )}
                  </div>
                </div>
              </article>
            ))}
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
            <Button type="submit" form="poll-vote" icon="check">Submit vote</Button>
          </>
        }
      >
        <form id="poll-vote" className="form-grid" onSubmit={castVote}>
          {!role.memberId && (
            <Field label="Voting member" className="span-2" hint="Staff-assisted voting — select the member casting the vote.">
              <Select value={voterId} onChange={(event) => setVoterId(event.target.value)} required>
                <option value="">Select a member</option>
                {members.map((member) => (
                  <option key={member.id} value={member.id}>{member.name} · {member.unit}</option>
                ))}
              </Select>
            </Field>
          )}
          <div className="poll-choice-list span-2">
            {voting?.options.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`poll-choice ${picked.includes(option.id) ? "active" : ""}`}
                onClick={() => toggleOption(option.id)}
              >
                <span className={`poll-check ${voting.allowMultiple ? "square" : "round"}`}>
                  {picked.includes(option.id) && <Icon name="check" size={12} />}
                </span>
                <span>{option.label}</span>
              </button>
            ))}
          </div>
          <p className="form-note span-2">
            {voting?.allowMultiple
              ? "You may select more than one option. Your vote is final once submitted."
              : "Select one option. Your vote is final once submitted and cannot be changed."}
          </p>
        </form>
      </Modal>

      <Modal
        open={creating}
        onClose={() => setCreating(false)}
        title="Create poll"
        subtitle="Create a new poll or formal vote for society members."
        footer={
          <>
            <Button variant="ghost" onClick={() => setCreating(false)}>Cancel</Button>
            <Button type="submit" form="poll-create">Create poll</Button>
          </>
        }
      >
        <form id="poll-create" className="form-grid poll-form" onSubmit={create}>
          <Field label="Title" className="span-2">
            <Input
              placeholder="e.g. Select the venue for AGM 2026"
              value={form.title}
              onChange={(event) => setForm({ ...form, title: event.target.value })}
              autoFocus
            />
          </Field>
          <Field label="Description (optional)" className="span-2">
            <textarea
              className="input textarea"
              rows={3}
              placeholder="Provide context for voters..."
              value={form.description}
              onChange={(event) => setForm({ ...form, description: event.target.value })}
            />
          </Field>
          <Field label="Type" className="span-2">
            <Select value={form.type} onChange={(event) => setForm({ ...form, type: event.target.value })}>
              <option value="Poll">Poll — informal community vote</option>
              <option value="Formal vote">Formal vote — binding society decision</option>
            </Select>
          </Field>
          <Field label="Starts at (optional)">
            <Input
              type="datetime-local"
              value={form.startsAt}
              onChange={(event) => setForm({ ...form, startsAt: event.target.value })}
            />
          </Field>
          <Field label="Ends at (optional)">
            <Input
              type="datetime-local"
              value={form.endsAt}
              onChange={(event) => setForm({ ...form, endsAt: event.target.value })}
            />
          </Field>
          <div className="poll-toggles span-2">
            <label className="poll-toggle">
              <input
                type="checkbox"
                checked={form.allowMultiple}
                onChange={(event) => setForm({ ...form, allowMultiple: event.target.checked })}
              />
              <span>Allow multiple choices</span>
            </label>
            <label className="poll-toggle">
              <input
                type="checkbox"
                checked={form.anonymous}
                onChange={(event) => setForm({ ...form, anonymous: event.target.checked })}
              />
              <span>Anonymous voting</span>
            </label>
          </div>
          <div className="span-2 poll-option-editor">
            <div className="poll-option-head">
              <span className="field-label">Options <span className="muted">(min 2, max 10)</span></span>
              <span className="muted small">{form.options.length}/10</span>
            </div>
            {form.options.map((option, index) => (
              <div className="poll-option-input" key={index}>
                <span className="poll-option-index">{index + 1}.</span>
                <Input
                  placeholder={`Option ${index + 1}`}
                  value={option}
                  onChange={(event) => updateOption(index, event.target.value)}
                />
                <button
                  type="button"
                  className="poll-option-remove"
                  onClick={() => removeOption(index)}
                  aria-label={`Remove option ${index + 1}`}
                >
                  <Icon name="close" size={15} />
                </button>
              </div>
            ))}
            <button
              type="button"
              className="poll-add-option"
              onClick={addOption}
              disabled={form.options.length >= 10}
            >
              <Icon name="plus" size={14} /> Add option
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
