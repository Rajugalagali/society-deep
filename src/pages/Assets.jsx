import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { fmtDate, inr, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, ProgressBar, Select, StatCard, Tabs, useToast,
} from "../components/UI";

const ASSET_TONE = { Operational: "green", "Service due": "amber", "Under repair": "red" };

export default function Assets() {
  const { role } = useRole();
  const toast = useToast();
  const [tab, setTab] = useState("Assets");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [servicing, setServicing] = useState(null);
  const [nextService, setNextService] = useState("");
  const [stockAction, setStockAction] = useState(null);
  const [quantity, setQuantity] = useState(1);
  const { data, loading, reload } = useFetch("/api/assets");
  const { data: stockData, loading: stockLoading, reload: reloadStock } = useFetch("/api/inventory");

  const assets = data?.assets || [];
  const inventory = stockData?.items || [];
  const assetSummary = data?.summary || { total: 0, value: 0, operational: 0, serviceDue: 0, repair: 0 };
  const stockSummary = stockData?.summary || { total: 0, lowStock: 0, value: 0, categories: 0 };
  const canManage = ["admin", "chairman", "maintenance"].includes(role.key);
  const categories = ["All", ...new Set(assets.map((a) => a.category))];

  const visibleAssets = useMemo(() => {
    const search = query.trim().toLowerCase();
    return assets.filter((asset) => {
      const matchCategory = category === "All" || asset.category === category;
      const matchSearch = !search || `${asset.name} ${asset.vendor} ${asset.location} ${asset.serial}`.toLowerCase().includes(search);
      return matchCategory && matchSearch;
    });
  }, [assets, category, query]);

  const visibleStock = useMemo(() => {
    const search = query.trim().toLowerCase();
    return inventory.filter((item) => !search || `${item.name} ${item.category} ${item.location}`.toLowerCase().includes(search));
  }, [inventory, query]);

  const openService = (asset) => {
    const next = new Date("2026-10-23T00:00:00");
    next.setDate(next.getDate() + 90);
    setNextService(next.toISOString().slice(0, 10));
    setServicing(asset);
  };

  const markServiced = async (event) => {
    event.preventDefault();
    try {
      await apiSend(`/api/assets/${servicing.id}/service`, { nextService });
      toast(`${servicing.name} marked serviced`);
      setServicing(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  const moveStock = async (event) => {
    event.preventDefault();
    const { item, action } = stockAction;
    if (!Number(quantity) || Number(quantity) <= 0) return toast("Enter a quantity above zero", "error");
    try {
      await apiSend(`/api/inventory/${item.id}/${action}`, { quantity: Number(quantity) });
      toast(`${action === "issue" ? "Issued" : "Restocked"} ${quantity} ${item.unit} — ${item.name}`);
      setStockAction(null);
      reloadStock(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page">
      <PageHeader
        eyebrow="Operations & maintenance"
        title="Assets & inventory"
        description="Society infrastructure, service schedules and the maintenance store — all in one register."
      >
        <Button variant="outline" icon="download" onClick={() => toast("Asset register exported")}>
          Export register
        </Button>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Registered assets" value={assetSummary.total} tone="blue" icon="building" sub={`${assetSummary.operational} operational`} />
        <StatCard label="Asset value" value={inr(assetSummary.value)} tone="green" icon="wallet" sub="Replacement cost basis" />
        <StatCard label="Service due" value={assetSummary.serviceDue + assetSummary.repair} tone="amber" icon="clock" sub={`${assetSummary.repair} under repair`} />
        <StatCard label="Low stock items" value={stockSummary.lowStock} tone="violet" icon="receipt" sub={`${stockSummary.total} SKUs tracked`} />
      </div>

      <Card bodyClass="flush">
        <div className="toolbar toolbar-wrap">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { key: "Assets", label: "Assets", count: assets.length },
              { key: "Inventory", label: "Inventory", count: inventory.length },
            ]}
          />
          {tab === "Assets" ? (
            <div className="toolbar-right">
              <Select value={category} onChange={(e) => setCategory(e.target.value)}>
                {categories.map((c) => <option key={c}>{c}</option>)}
              </Select>
              <div className="input-icon">
                <Icon name="search" size={16} />
                <Input placeholder="Search assets" value={query} onChange={(e) => setQuery(e.target.value)} />
              </div>
            </div>
          ) : (
            <div className="input-icon">
              <Icon name="search" size={16} />
              <Input placeholder="Search inventory" value={query} onChange={(e) => setQuery(e.target.value)} />
            </div>
          )}
        </div>

        {tab === "Assets" ? (
          loading && !data ? (
            <div className="pad"><LoadingBlock rows={6} /></div>
          ) : !visibleAssets.length ? (
            <EmptyState icon="building" title="No assets found" description="Adjust the filter or search term." />
          ) : (
            <div className="table-wrap">
              <table className="table table-hover">
                <thead>
                  <tr>
                    <th>Asset</th>
                    <th>Category</th>
                    <th>Location</th>
                    <th>Last service</th>
                    <th>Next service</th>
                    <th className="right">Value</th>
                    <th>Status</th>
                    {canManage && <th className="right">Action</th>}
                  </tr>
                </thead>
                <tbody>
                  {visibleAssets.map((asset) => (
                    <tr key={asset.id}>
                      <td>
                        <strong>{asset.name}</strong>
                        <div className="cell-sub mono">{asset.serial} · {asset.vendor}</div>
                      </td>
                      <td>{asset.category}</td>
                      <td className="muted">{asset.location}</td>
                      <td className="mono">{fmtDate(asset.lastService)}</td>
                      <td>
                        <span className={asset.nextService < "2026-10-23" ? "warning-text strong" : "mono"}>
                          {fmtDate(asset.nextService)}
                        </span>
                      </td>
                      <td className="right mono">{inr(asset.value)}</td>
                      <td><Badge tone={ASSET_TONE[asset.status]} dot>{asset.status}</Badge></td>
                      {canManage && (
                        <td className="right">
                          <Button size="sm" variant="subtle" onClick={() => openService(asset)}>
                            Log service
                          </Button>
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : stockLoading && !stockData ? (
          <div className="pad"><LoadingBlock rows={5} /></div>
        ) : !visibleStock.length ? (
          <EmptyState icon="receipt" title="No inventory items" />
        ) : (
          <div className="table-wrap">
            <table className="table table-hover">
              <thead>
                <tr>
                  <th>Item</th>
                  <th>Category</th>
                  <th>Location</th>
                  <th className="stock-cell">Stock level</th>
                  <th className="right">Unit cost</th>
                  <th>Last issued</th>
                  <th>Status</th>
                  {canManage && <th className="right">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {visibleStock.map((item) => {
                  const low = item.stock <= item.minStock;
                  const ratio = Math.min(100, Math.round((item.stock / Math.max(item.minStock * 2, 1)) * 100));
                  return (
                    <tr key={item.id}>
                      <td>
                        <strong>{item.name}</strong>
                        <div className="cell-sub mono">{item.id}</div>
                      </td>
                      <td>{item.category}</td>
                      <td className="muted">{item.location}</td>
                      <td className="stock-cell">
                        <div className="stock-level">
                          <ProgressBar value={ratio} tone={low ? "red" : "green"} />
                          <span className={low ? "warning-text strong" : "muted"}>
                            {item.stock} {item.unit} · min {item.minStock}
                          </span>
                        </div>
                      </td>
                      <td className="right mono">{inr(item.unitCost)}</td>
                      <td className="mono">{fmtDate(item.lastIssued)}</td>
                      <td><Badge tone={low ? "red" : "green"} dot>{low ? "Low stock" : "In stock"}</Badge></td>
                      {canManage && (
                        <td className="right nowrap">
                          <Button size="sm" variant="subtle" onClick={() => { setQuantity(1); setStockAction({ item, action: "issue" }); }}>
                            Issue
                          </Button>
                          <Button size="sm" variant="ghost" onClick={() => { setQuantity(Math.max(item.minStock - item.stock, 1)); setStockAction({ item, action: "restock" }); }}>
                            Restock
                          </Button>
                        </td>
                      )}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={!!servicing}
        onClose={() => setServicing(null)}
        title="Log asset service"
        subtitle={servicing ? `${servicing.name} · ${servicing.vendor}` : ""}
        footer={
          <>
            <Button variant="ghost" onClick={() => setServicing(null)}>Cancel</Button>
            <Button type="submit" form="asset-service" icon="check">Mark serviced</Button>
          </>
        }
      >
        <form id="asset-service" className="form-grid" onSubmit={markServiced}>
          <Field label="Asset" className="span-2">
            <Input value={servicing?.name || ""} readOnly />
          </Field>
          <Field label="Service completed on">
            <Input value="23 Oct 2026" readOnly />
          </Field>
          <Field label="Next service due">
            <Input type="date" value={nextService} onChange={(e) => setNextService(e.target.value)} required />
          </Field>
          <p className="form-note span-2">Logging a service marks the asset operational and updates its maintenance schedule.</p>
        </form>
      </Modal>

      <Modal
        open={!!stockAction}
        onClose={() => setStockAction(null)}
        title={stockAction?.action === "issue" ? "Issue stock" : "Restock item"}
        subtitle={stockAction ? `${stockAction.item.name} · ${stockAction.item.stock} ${stockAction.item.unit} on hand` : ""}
        footer={
          <>
            <Button variant="ghost" onClick={() => setStockAction(null)}>Cancel</Button>
            <Button type="submit" form="stock-move" icon="check">
              {stockAction?.action === "issue" ? "Issue stock" : "Add stock"}
            </Button>
          </>
        }
      >
        <form id="stock-move" className="form-grid" onSubmit={moveStock}>
          <Field label={`Quantity (${stockAction?.item.unit || "units"})`} className="span-2" hint={stockAction?.action === "issue" ? `Available: ${stockAction.item.stock}` : "Stock will be added to the store register."}>
            <Input type="number" min="1" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
          </Field>
          <Field label="Handled by">
            <Input value={role.person} readOnly />
          </Field>
          <Field label="Date">
            <Input value="23 Oct 2026" readOnly />
          </Field>
        </form>
      </Modal>
    </div>
  );
}
