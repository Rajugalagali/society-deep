import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiSend } from "../api";
import { useFetch } from "../utils";
import Icon from "../components/Icons";
import {
  Badge, Button, EmptyState, Input, LoadingBlock, Modal, PageHeader, useToast,
} from "../components/UI";

const SECTIONS = [
  { key: "campaigns", label: "Active Campaigns", icon: "megaphone" },
  { key: "pending", label: "Pending Requests", icon: "invoice" },
  { key: "slots", label: "Slot Configuration", icon: "settings" },
];

const STATUS_TABS = ["All Campaigns", "Active", "Paused", "Expired"];

const fmt = (iso) => {
  if (!iso) return "—";
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString("en-US", { month: "numeric", day: "numeric", year: "numeric" });
};

const money = (value) => Number(value || 0).toLocaleString("en-IN");

export default function Ads() {
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, reload } = useFetch("/api/ads");
  const [section, setSection] = useState("campaigns");
  const [status, setStatus] = useState("All Campaigns");
  const [query, setQuery] = useState("");
  const [confirming, setConfirming] = useState(null);

  const campaigns = data?.campaigns || [];
  const slots = data?.slots || [];
  const summary = data?.summary || { total: 0, live: 0, views: 0, clicks: 0, revenue: 0 };

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return campaigns.filter((c) => {
      if (section === "pending" && c.status !== "Pending") return false;
      if (section === "campaigns" && status !== "All Campaigns" && c.status !== status) return false;
      if (!search) return true;
      return `${c.title} ${c.advertiser} ${c.placement} ${(c.societyNames || []).join(" ")}`.toLowerCase().includes(search);
    });
  }, [campaigns, section, status, query]);

  const remove = async () => {
    if (!confirming) return;
    try {
      await apiSend(`/api/ads/${confirming.id}`, null, "DELETE");
      toast("Campaign removed");
      setConfirming(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const updateCampaign = async (campaign, patch, message) => {
    try {
      await apiSend(`/api/ads/${campaign.id}`, patch, "PATCH");
      toast(message);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const toggleSlot = async (slot) => {
    try {
      await apiSend(`/api/ads/slots/${slot.id}`, { active: !slot.active }, "PATCH");
      toast(slot.active ? "Slot deactivated" : "Slot activated");
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page ads-page">
      <PageHeader
        title="Advertisement Management"
        description="Create, monitor, and manage global and society-targeted advertising campaigns."
      >
        <Button icon="plus" onClick={() => navigate("/ads/new")}>Create Campaign</Button>
      </PageHeader>

      <div className="ads-toolbar">
        <div className="ads-sections">
          {SECTIONS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`ads-section ${section === item.key ? "active" : ""}`}
              onClick={() => setSection(item.key)}
            >
              <Icon name={item.icon} size={14} />
              {item.label}
            </button>
          ))}
        </div>
        <span className="ads-listed"><Icon name="layers" size={14} /> {campaigns.length} Campaigns listed</span>
      </div>

      {section !== "slots" && (
        <div className="ads-stats">
          <article className="ads-stat">
            <header><span className="ads-stat-icon green"><Icon name="megaphone" size={16} /></span><em>OVERVIEW</em></header>
            <p>TOTAL CAMPAIGNS</p>
            <strong>{summary.total}</strong>
            <span>Across all placements</span>
          </article>
          <article className="ads-stat">
            <header><span className="ads-stat-icon green"><Icon name="target" size={16} /></span><em className="live">LIVE</em></header>
            <p>ACTIVE ADS</p>
            <strong>{summary.live}</strong>
            <span>Currently delivering</span>
          </article>
          <article className="ads-stat">
            <header><span className="ads-stat-icon blue"><Icon name="eye" size={16} /></span><em className="reach">REACH</em></header>
            <p>TOTAL VIEWS</p>
            <strong>{money(summary.views)}</strong>
            <span>Resident impressions</span>
          </article>
          <article className="ads-stat">
            <header><span className="ads-stat-icon amber"><Icon name="pin" size={16} /></span><em className="engage">ENGAGEMENT</em></header>
            <p>TOTAL CLICKS</p>
            <strong>{money(summary.clicks)}</strong>
            <span>Resident interactions</span>
          </article>
          <article className="ads-stat">
            <header><span className="ads-stat-icon violet"><Icon name="sparkles" size={16} /></span><em className="rev">REVENUE</em></header>
            <p>AD REVENUE (₹)</p>
            <strong>{money(summary.revenue)}</strong>
            <span>Monetization receipts</span>
          </article>
        </div>
      )}

      {section === "slots" ? (
        <section className="ads-card">
          <header className="ads-card-head">
            <h2>Slot Configuration</h2>
            <p>Only active ad slots can be selected when creating a campaign.</p>
          </header>
          {loading && !data ? <div className="pad"><LoadingBlock rows={4} /></div> : (
            <div className="ad-slot-config">
              {slots.map((slot) => (
                <article key={slot.id} className={`ad-slot-row ${slot.active ? "on" : ""}`}>
                  <span className="ad-slot-mark"><Icon name={slot.icon || "image"} size={16} /></span>
                  <div>
                    <strong>{slot.name}</strong>
                    <span>{slot.kind} · {slot.ratio} · {slot.size}</span>
                  </div>
                  <em>₹{slot.rate}/day</em>
                  <button type="button" className={`slot-switch ${slot.active ? "on" : ""}`} onClick={() => toggleSlot(slot)}>
                    {slot.active ? "Active" : "Inactive"}
                  </button>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : (
        <section className="ads-card">
          <header className="ads-card-head ads-list-head">
            {section === "campaigns" ? (
              <div className="ads-status-tabs">
                {STATUS_TABS.map((tab) => (
                  <button key={tab} type="button" className={status === tab ? "active" : ""} onClick={() => setStatus(tab)}>
                    {tab}
                  </button>
                ))}
              </div>
            ) : <h2>Pending Requests</h2>}
            <div className="ads-search">
              <div className="input-icon">
                <Icon name="search" size={15} />
                <Input placeholder="Search by title or keyword..." value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
              <Button variant="subtle" icon="filter">Filter</Button>
            </div>
          </header>

          {loading && !data ? (
            <div className="pad"><LoadingBlock rows={5} /></div>
          ) : !visible.length ? (
            <EmptyState icon="megaphone" title="No campaigns found" description="Create a campaign or adjust filters." />
          ) : (
            <div className="table-wrap">
              <table className="table ads-table">
                <thead>
                  <tr>
                    <th>Campaign</th>
                    <th>Schedule</th>
                    <th>Targeting</th>
                    <th>Placement</th>
                    <th>Performance</th>
                    <th>Spend &amp; Model</th>
                    <th>Status</th>
                    <th className="right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {visible.map((c) => (
                    <tr key={c.id}>
                      <td>
                        <div className="ad-campaign-cell">
                          <span className={`ad-thumb ${c.global ? "global" : ""}`}>
                            {c.creativeUrl ? <img src={c.creativeUrl} alt="" /> : <Icon name="image" size={18} />}
                            {c.global && <em>GLOBAL</em>}
                          </span>
                          <div>
                            <strong>{c.title}</strong>
                            <span><Icon name="users" size={11} /> {c.advertiser}</span>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="ad-schedule">
                          <span><Icon name="calendar" size={12} /> {fmt(c.startDate)}</span>
                          <span><Icon name="clock" size={12} /> {fmt(c.endDate)}</span>
                        </div>
                      </td>
                      <td>
                        <span className="ad-target"><Icon name="pin" size={12} /> {c.global || !c.societyNames?.length ? "All Societies" : c.societyNames.join(", ")}</span>
                      </td>
                      <td><span className={`place-chip place-${c.slotId}`}>{c.placement}</span></td>
                      <td>
                        <div className="ad-perf">
                          <span className="perf-views"><Icon name="eye" size={11} /> {c.views}</span>
                          <span className="perf-clicks"><Icon name="pin" size={11} /> {c.clicks}</span>
                          <small>{Number(c.ctr).toFixed(2)}% CTR</small>
                        </div>
                      </td>
                      <td><span className="model-chip">{c.model}</span></td>
                      <td><Badge tone={c.status === "Active" ? "green" : c.status === "Paused" ? "amber" : c.status === "Pending" ? "blue" : "gray"} dot>{c.status}</Badge></td>
                      <td className="right">
                        <div className="row-actions">
                          {c.status === "Pending" && (
                            <button className="icon-btn" onClick={() => updateCampaign(c, { status: "Active" }, "Campaign approved")} title="Approve">
                              <Icon name="check" size={16} />
                            </button>
                          )}
                          <button className="icon-btn" onClick={() => navigate(`/ads/${c.id}/edit`)} title="Edit">
                            <Icon name="edit" size={16} />
                          </button>
                          <button className="icon-btn" onClick={() => setConfirming(c)} title="Delete">
                            <Icon name="trash" size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Remove campaign"
        subtitle="This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="dark" icon="trash" onClick={remove}>Remove</Button>
          </>
        }
      >
        <p className="confirm-copy">Remove <strong>{confirming?.title}</strong> from advertisement management?</p>
      </Modal>
    </div>
  );
}
