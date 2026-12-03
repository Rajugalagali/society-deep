import { useMemo, useState } from "react";
import { apiSend } from "../api";
import { useFetch } from "../utils";
import Icon from "../components/Icons";
import {
  Badge, Button, Card, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, useToast,
} from "../components/UI";

export default function Licenses() {
  const toast = useToast();
  const { data, loading, reload } = useFetch("/api/licenses");
  const [connect, setConnect] = useState({ purchaseCode: "", adminEmail: "" });
  const [bundle, setBundle] = useState("");
  const [search, setSearch] = useState("");
  const [saving, setSaving] = useState("");
  const [editing, setEditing] = useState(null);
  const [domainsOpen, setDomainsOpen] = useState(false);
  const [editKey, setEditKey] = useState("");

  const core = data?.core || { connected: false, type: "Unknown", status: "Disconnected", domain: "" };
  const addons = data?.addons || [];
  const domain = data?.domain || "deepkiran.in";

  const visible = useMemo(() => {
    const q = search.toLowerCase();
    return addons.filter((addon) => !q || `${addon.name} ${addon.domain} ${addon.type} ${addon.status}`.toLowerCase().includes(q));
  }, [addons, search]);

  const run = async (key, fn, ok) => {
    setSaving(key);
    try {
      await fn();
      toast(ok);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setSaving("");
    }
  };

  const connectSystem = () => run("connect", () => apiSend("/api/licenses/connect", connect), "Core system license connected");
  const disconnect = () => run("disconnect", () => apiSend("/api/licenses/disconnect"), "Domain disconnected");
  const activateAll = () => run("bundle", () => apiSend("/api/licenses/activate", { purchaseCode: bundle }), "Addon licenses activated");
  const updateAddon = () => {
    if (!editing) return;
    run(`addon-${editing.id}`, () => apiSend(`/api/licenses/addons/${editing.id}`, { purchaseCode: editKey }), `${editing.name} key updated`);
    setEditing(null);
    setEditKey("");
  };
  const deactivate = (addon) => run(`off-${addon.id}`, () => apiSend(`/api/licenses/addons/${addon.id}/deactivate`), `${addon.name} deactivated`);

  if (loading && !data) {
    return (
      <div className="page">
        <PageHeader eyebrow="Platform" title="System & Addon Licensing" description="Manage core product licenses, multi-domain entitlements, and individual addon purchase keys." />
        <Card><LoadingBlock rows={8} /></Card>
      </div>
    );
  }

  return (
    <div className="page">
      <PageHeader
        eyebrow="Platform"
        title="System & Addon Licensing"
        description="Manage core product licenses, multi-domain entitlements, and individual addon purchase keys."
      >
        <span className="domain-chip">
          <Icon name="globe" size={14} />
          Server Domain: {domain}
        </span>
      </PageHeader>

      <div className="license-grid">
        <Card className="license-core">
          <div className="profile-card-head">
            <span className={`profile-card-icon ${core.connected ? "is-green" : "is-rose"}`}>
              <Icon name="shield" size={16} />
            </span>
            <div>
              <h2>Core System License</h2>
              <p className="card-subtitle">Connect purchase code from official marketplace.</p>
            </div>
          </div>

          <div className="license-facts">
            <div>
              <span><Icon name="globe" size={14} /> Domain</span>
              <strong>{domain}</strong>
            </div>
            <div>
              <span><Icon name="link" size={14} /> Type</span>
              <strong className={core.type === "Unknown" ? "text-blue" : ""}>{core.type}</strong>
            </div>
            <div>
              <span><Icon name="shield" size={14} /> Status</span>
              <strong className={core.connected ? "text-green" : "text-red"}>{core.status}</strong>
            </div>
            <div>
              <span><Icon name="key" size={14} /> Purchase Code</span>
              <strong className="mono">{core.purchaseCodeMasked || "••••••••••"}</strong>
            </div>
          </div>

          <div className="license-core-foot">
            <span>Domain Licensing</span>
            <Button size="sm" variant="ghost" className="danger-ghost" onClick={disconnect} disabled={!core.connected || saving === "disconnect"}>
              {saving === "disconnect" ? "Disconnecting…" : "Disconnect Domain"}
            </Button>
          </div>
        </Card>

        <Card>
          <div className="profile-card-head">
            <span className="profile-card-icon is-green"><Icon name="link" size={16} /></span>
            <h2>Connect System License</h2>
          </div>
          <div className="form-stack">
            <Field label="Purchase code">
              <Input
                placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX"
                value={connect.purchaseCode}
                onChange={(e) => setConnect((f) => ({ ...f, purchaseCode: e.target.value }))}
              />
            </Field>
            <Field label="Registered admin email">
              <Input
                type="email"
                placeholder="admin@example.com"
                value={connect.adminEmail}
                onChange={(e) => setConnect((f) => ({ ...f, adminEmail: e.target.value }))}
              />
            </Field>
            <div className="license-connect-actions">
              <Button icon="shield" onClick={connectSystem} disabled={saving === "connect" || !connect.purchaseCode || !connect.adminEmail}>
                {saving === "connect" ? "Connecting…" : "Connect System"}
              </Button>
              <Button variant="outline" icon="globe" onClick={() => setDomainsOpen(true)}>View Active Domains</Button>
            </div>
            <p className="field-hint">Regular licenses are bound to 1 domain. Extended & Multi-domain licenses support activation across multiple domains.</p>
          </div>
        </Card>
      </div>

      <Card>
        <header className="card-head license-addons-head">
          <div>
            <h2 className="card-title">Addon Licenses & Domain Activations</h2>
            <p className="card-subtitle">Verify purchase keys, domain bindings, and single-domain vs multi-domain licenses for all installed modules.</p>
          </div>
          <div className="search-field search-sm">
            <Icon name="search" size={15} />
            <input placeholder="Search addons…" value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
        </header>

        <div className="bundle-box">
          <Field label="Activate a bundle purchase code" className="span-2">
            <div className="bundle-row">
              <Input
                placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX"
                value={bundle}
                onChange={(e) => setBundle(e.target.value)}
              />
              <Button onClick={activateAll} disabled={saving === "bundle" || !bundle.trim()}>
                {saving === "bundle" ? "Activating…" : "Activate all"}
              </Button>
            </div>
            <span className="field-hint">Activates every installed addon the code covers in one go. A single-addon code or store key works here too.</span>
          </Field>
        </div>

        {!visible.length ? (
          <EmptyState icon="key" title="No addons found" description="Installed modules will appear here for license activation." />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Addon module</th>
                  <th>Activated domain</th>
                  <th>Purchase code / key</th>
                  <th>License type</th>
                  <th>Status</th>
                  <th className="right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {visible.map((addon) => (
                  <tr key={addon.id}>
                    <td>
                      <div className="addon-name">
                        <span className="addon-mark">{addon.name.slice(0, 1)}</span>
                        <div>
                          <strong>{addon.name}</strong>
                          <div className="cell-sub">v{addon.version}</div>
                        </div>
                      </div>
                    </td>
                    <td>
                      <span className="domain-inline"><Icon name="globe" size={13} /> {addon.domain || domain}</span>
                    </td>
                    <td className="mono muted">{addon.hasKey ? addon.keyMasked : "— No key entered —"}</td>
                    <td><Badge tone="blue">{addon.type}</Badge></td>
                    <td>
                      <Badge tone={addon.status === "Active" ? "green" : "gray"} dot>{addon.status}</Badge>
                    </td>
                    <td className="right">
                      <div className="row-actions">
                        <Button
                          size="sm"
                          variant="ghost"
                          icon="key"
                          onClick={() => {
                            setEditing(addon);
                            setEditKey("");
                          }}
                        >
                          Update Key
                        </Button>
                        <Button
                          size="sm"
                          variant="ghost"
                          className="danger-ghost"
                          onClick={() => deactivate(addon)}
                          disabled={addon.status !== "Active" || saving === `off-${addon.id}`}
                        >
                          Deactivate
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={editing ? `Update key · ${editing.name}` : "Update key"}
        subtitle="Paste the purchase code issued for this addon."
        footer={
          <>
            <Button variant="ghost" onClick={() => setEditing(null)}>Cancel</Button>
            <Button icon="key" onClick={updateAddon} disabled={!editKey.trim() || saving.startsWith("addon-")}>
              Save key
            </Button>
          </>
        }
      >
        <Field label="Purchase code">
          <Input placeholder="XXXXXXXX-XXXX-XXXX-XXXX-XXXXXXXXXXXX" value={editKey} onChange={(e) => setEditKey(e.target.value)} />
        </Field>
      </Modal>

      <Modal
        open={domainsOpen}
        onClose={() => setDomainsOpen(false)}
        title="Active domains"
        subtitle="Domains bound to the current core license."
        footer={<Button variant="ghost" onClick={() => setDomainsOpen(false)}>Close</Button>}
      >
        <div className="active-domain">
          <Icon name="globe" size={16} />
          <div>
            <strong>{domain}</strong>
            <span>{core.connected ? "Connected" : "Not connected"} · {core.type}</span>
          </div>
        </div>
      </Modal>
    </div>
  );
}
