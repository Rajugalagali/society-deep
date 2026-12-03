import { useMemo, useState } from "react";
import { downloadCsv, fmtDate, inr, useFetch } from "../utils";
import Icon from "../components/Icons";
import {
  Avatar, Badge, Button, Card, EmptyState, Input, LoadingBlock, Modal,
  PageHeader, ProgressBar, Select, StatCard, Tabs, useToast,
} from "../components/UI";

export default function Buildings() {
  const toast = useToast();
  const [tab, setTab] = useState("Directory");
  const [query, setQuery] = useState("");
  const [wing, setWing] = useState("All");
  const [unitType, setUnitType] = useState("All");
  const [selected, setSelected] = useState(null);
  const { data, loading } = useFetch("/api/buildings");

  const wings = data?.wings || [];
  const flats = data?.flats || [];
  const areas = data?.commonAreas || [];
  const rules = data?.rules || [];
  const summary = data?.summary || {
    buildings: 1, wings: 0, floors: 0, units: 0, occupied: 0, vacant: 0,
    residents: 0, parkingSlots: 0, commonAreas: 0, collectionRate: 0,
  };
  const unitTypes = ["All", ...new Set(flats.map((f) => f.unitType))];

  const visible = useMemo(() => {
    const search = query.trim().toLowerCase();
    return flats.filter((flat) => {
      const matchWing = wing === "All" || flat.wing === wing;
      const matchType = unitType === "All" || flat.unitType === unitType;
      const matchSearch = !search || `${flat.unit} ${flat.name} ${flat.phone} ${flat.email}`.toLowerCase().includes(search);
      return matchWing && matchType && matchSearch;
    });
  }, [flats, query, wing, unitType]);

  const exportDirectory = () => {
    downloadCsv(
      "deep-kiran-flat-directory.csv",
      visible.map((flat) => ({
        Unit: flat.unit,
        Wing: flat.wing,
        Floor: flat.floor,
        Type: flat.unitType,
        "Area (sq ft)": flat.area,
        Resident: flat.name,
        Occupancy: flat.type,
        Family: flat.familyMembers,
        Parking: flat.parkingSlot || "None",
        "Outstanding (INR)": flat.outstanding,
      }))
    );
    toast("Flat directory exported");
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Society & buildings"
        title="Buildings & flats"
        description="Wing-wise inventory, floor and unit directory, common areas and the society rulebook."
      >
        <Button variant="outline" icon="download" onClick={exportDirectory}>Export directory</Button>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Wings & floors" value={`${summary.wings} wings`} tone="blue" icon="building" sub={`Up to ${summary.floors} floors per wing`} />
        <StatCard label="Units" value={`${summary.occupied}/${summary.units}`} tone="green" icon="home" sub={summary.vacant ? `${summary.vacant} vacant flats` : "Fully occupied"} />
        <StatCard label="Residents" value={summary.residents} tone="violet" icon="users" sub={`${Math.round(summary.residents / Math.max(summary.occupied, 1))} people per flat on average`} />
        <StatCard label="Common areas" value={summary.commonAreas} tone="amber" icon="sparkles" sub={`${summary.parkingSlots} allotted parking slots`} />
      </div>

      <div className="wing-grid">
        {wings.map((w) => (
          <article key={w.block} className="wing-card">
            <div className="wing-top">
              <span className="wing-letter">{w.block}</span>
              <div>
                <strong>{w.name}</strong>
                <span>{w.floorCount || w.floors} floors · {w.units} units</span>
              </div>
              <Badge tone={w.collectionRate >= 90 ? "green" : w.collectionRate >= 80 ? "amber" : "red"} dot>
                {w.collectionRate}%
              </Badge>
            </div>
            <div className="wing-stats">
              <div><span>Residents</span><strong>{w.residents}</strong></div>
              <div><span>Owners</span><strong>{w.owners}</strong></div>
              <div><span>Tenants</span><strong>{w.tenants}</strong></div>
              <div><span>Parking</span><strong>{w.parkingAllotted}/{w.parkingSlots}</strong></div>
            </div>
            <div className="wing-foot">
              <span>Collection rate</span>
              <ProgressBar value={w.collectionRate} tone={w.collectionRate >= 90 ? "green" : w.collectionRate >= 80 ? "amber" : "red"} />
              <strong>{w.outstanding ? inr(w.outstanding, true) : "Nil"} due</strong>
            </div>
          </article>
        ))}
      </div>

      <Card bodyClass="flush">
        <div className="toolbar toolbar-wrap">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { key: "Directory", label: "Flat directory", count: flats.length },
              { key: "Common areas", label: "Common areas", count: areas.length },
              { key: "Rules", label: "Rules & regulations", count: rules.length },
            ]}
          />
          <span className="muted small">Society registered {fmtDate(`${data?.society?.established || 2014}-01-01`)}</span>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={6} /></div>
        ) : tab === "Directory" ? (
          <>
            <div className="toolbar toolbar-wrap directory-toolbar">
              <div className="toolbar-right">
                <Select value={wing} onChange={(e) => setWing(e.target.value)}>
                  <option value="All">All wings</option>
                  {wings.map((w) => <option key={w.block} value={w.block}>{w.name}</option>)}
                </Select>
                <Select value={unitType} onChange={(e) => setUnitType(e.target.value)}>
                  {unitTypes.map((t) => <option key={t} value={t}>{t === "All" ? "All layouts" : t}</option>)}
                </Select>
              </div>
              <div className="input-icon">
                <Icon name="search" size={16} />
                <Input placeholder="Search unit or resident" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            </div>
            {!visible.length ? (
              <EmptyState icon="building" title="No flats match" description="Try a different wing, layout or search term." />
            ) : (
              <div className="table-wrap">
                <table className="table table-hover">
                  <thead>
                    <tr>
                      <th>Unit</th>
                      <th>Resident</th>
                      <th>Layout</th>
                      <th>Family</th>
                      <th>Parking</th>
                      <th className="right">Outstanding</th>
                      <th>Current bill</th>
                      <th className="right">Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((flat) => (
                      <tr key={flat.id} onClick={() => setSelected(flat)}>
                        <td>
                          <strong className="mono">{flat.unit}</strong>
                          <div className="cell-sub">{flat.wing} Wing · Floor {flat.floor}</div>
                        </td>
                        <td>
                          <div className="cell-person">
                            <Avatar name={flat.name} size={32} />
                            <div>
                              <strong>{flat.name}</strong>
                              <span>{flat.type}</span>
                            </div>
                          </div>
                        </td>
                        <td>
                          {flat.unitType}
                          <div className="cell-sub">{flat.area} sq ft</div>
                        </td>
                        <td>{flat.familyMembers}</td>
                        <td className={flat.parkingSlot ? "mono" : "muted"}>{flat.parkingSlot || "None"}</td>
                        <td className={`right ${flat.outstanding ? "warning-text strong" : "muted"}`}>
                          {flat.outstanding ? inr(flat.outstanding) : "Nil"}
                        </td>
                        <td><Badge tone={flat.invoiceStatus === "Paid" ? "green" : flat.invoiceStatus === "Overdue" ? "red" : "amber"}>{flat.invoiceStatus}</Badge></td>
                        <td className="right">
                          <Button size="sm" variant="ghost" icon="chevronRight" onClick={(e) => { e.stopPropagation(); setSelected(flat); }} aria-label={`View ${flat.unit}`} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </>
        ) : tab === "Common areas" ? (
          <div className="area-grid">
            {areas.map((area) => (
              <article key={area.id} className="area-card">
                <div className="area-top">
                  <span className="amenity-icon"><Icon name={area.icon || "sparkles"} size={19} /></span>
                  <Badge tone={area.status === "Open" ? "green" : "amber"} dot>{area.status}</Badge>
                </div>
                <h3>{area.name}</h3>
                <p>{area.description}</p>
                <div className="area-meta">
                  <span><Icon name="users" size={14} /> {area.capacity} people</span>
                  <span><Icon name="clock" size={14} /> {area.hours}</span>
                </div>
                <div className="area-foot">
                  <span className="muted small">Resident access</span>
                  <strong>{area.charge ? `${inr(area.charge)} booking` : "Complimentary"}</strong>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="rules-list">
            {rules.map((rule) => (
              <article key={rule.id} className="rule-row">
                <div className="rule-index">{rule.id.replace("RULE-", "")}</div>
                <div className="rule-main">
                  <div className="rule-top">
                    <strong>{rule.title}</strong>
                    <Badge tone="gray">{rule.category}</Badge>
                  </div>
                  <p>{rule.detail}</p>
                </div>
              </article>
            ))}
          </div>
        )}
      </Card>

      <Modal
        open={!!selected}
        onClose={() => setSelected(null)}
        title={selected ? `Flat ${selected.unit}` : "Flat"}
        subtitle={selected ? `${selected.wing} Wing · Floor ${selected.floor} · ${selected.unitType} · ${selected.area} sq ft` : ""}
        footer={<Button variant="ghost" onClick={() => setSelected(null)}>Close</Button>}
      >
        {selected && (
          <>
            <div className="flat-person">
              <Avatar name={selected.name} size={44} />
              <div>
                <strong>{selected.name}</strong>
                <span>{selected.type} · resident since {selected.since}</span>
              </div>
              <Badge tone={selected.status === "Active" ? "green" : "gray"} dot>{selected.status}</Badge>
            </div>
            <div className="detail-list">
              <div><span>Phone</span><strong className="mono">{selected.phone}</strong></div>
              <div><span>Email</span><strong>{selected.email}</strong></div>
              <div><span>Family members</span><strong>{selected.familyMembers}</strong></div>
              <div><span>Parking slot</span><strong>{selected.parkingSlot || "Not allotted"}</strong></div>
              <div><span>Current invoice</span><Badge tone={selected.invoiceStatus === "Paid" ? "green" : selected.invoiceStatus === "Overdue" ? "red" : "amber"}>{selected.invoiceStatus}</Badge></div>
              <div><span>Outstanding dues</span><strong className={selected.outstanding ? "warning-text" : ""}>{selected.outstanding ? inr(selected.outstanding) : "Nil"}</strong></div>
            </div>
          </>
        )}
      </Modal>
    </div>
  );
}
