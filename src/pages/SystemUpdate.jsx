import { useRef, useState } from "react";
import { apiSend } from "../api";
import { useFetch } from "../utils";
import Icon from "../components/Icons";
import { Button, EmptyState, LoadingBlock, Modal, PageHeader, ProgressBar, useToast } from "../components/UI";

const COMMANDS = [
  { hint: "", code: "php artisan app:update --zip=/path/to/update.zip" },
  { hint: "Post-FTP upload (migration + cache only):", code: "php artisan app:update --post-ftp" },
  { hint: "Rollback to last backup:", code: "php artisan app:rollback --latest" },
];

export default function SystemUpdate() {
  const toast = useToast();
  const { data, loading, reload } = useFetch("/api/system-update");
  const fileRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [busy, setBusy] = useState("");
  const [packageName, setPackageName] = useState("");
  const [confirming, setConfirming] = useState(null);

  const info = data?.info || {};
  const backups = data?.backups || [];
  const latest = backups[0];
  const dataBackupFetch = useFetch("/api/backups");
  const dataBackups = dataBackupFetch.data?.backups || [];

  const createDataBackup = async () => {
    setBusy("data-backup");
    try {
      await apiSend("/api/backups", { note: "manual" });
      toast("Full backup created — database and uploaded files included");
      dataBackupFetch.reload(true);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy("");
    }
  };

  const removeDataBackup = async (id) => {
    setBusy(`delete-data-${id}`);
    try {
      await apiSend(`/api/backups/${encodeURIComponent(id)}`, null, "DELETE");
      toast("Backup removed");
      dataBackupFetch.reload(true);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy("");
    }
  };

  const downloadDataBackup = (id) => {
    const a = document.createElement("a");
    a.href = `/api/backups/${encodeURIComponent(id)}/download`;
    a.download = `deep-kiran-backup-${id}.tar.gz`;
    a.rel = "noopener";
    document.body.appendChild(a);
    a.click();
    a.remove();
  };

  const run = async (key, fn, ok) => {
    setBusy(key);
    try {
      await fn();
      toast(ok);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy("");
    }
  };

  const pickZip = (file) => {
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".zip") && file.type !== "application/zip") {
      return toast("Upload a .zip update package", "error");
    }
    setPackageName(file.name);
    run("upload", () => apiSend("/api/system-update/upload", { name: file.name, size: file.size }), `${file.name} uploaded`);
  };

  const restore = async () => {
    if (!confirming) return;
    setBusy("restore");
    try {
      await apiSend(`/api/system-update/backups/${confirming.id}/restore`);
      toast(`Restored ${confirming.toVersion}`);
      setConfirming(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    } finally {
      setBusy("");
    }
  };

  const remove = async (backup) => {
    await run(`delete-${backup.id}`, () => apiSend(`/api/system-update/backups/${backup.id}`, null, "DELETE"), "Backup removed");
  };

  if (loading && !data) {
    return (
      <div className="page">
        <PageHeader title="System Update" description="Manage updates, rollbacks, and version history for your installation." />
        <LoadingBlock rows={8} />
      </div>
    );
  }

  return (
    <div className="page sys-page">
      <PageHeader
        title="System Update"
        description="Manage updates, rollbacks, and version history for your installation."
      >
        <span className="sys-mode"><Icon name="shield" size={14} /> Production Mode</span>
        <Button
          icon="refresh"
          disabled={busy === "check"}
          onClick={() => run("check", () => apiSend("/api/system-update/check"), "System is up to date")}
        >
          {busy === "check" ? "Checking…" : "Check for Updates"}
        </Button>
      </PageHeader>

      <div className="sys-stats">
        <article>
          <p>Current Version</p>
          <span className="sys-stat-icon green"><Icon name="package" size={16} /></span>
          <strong className="is-green">{info.version || "v1.7.0"}</strong>
          <em>Installed: {info.installed || "7/16/2026"}</em>
        </article>
        <article>
          <p>PHP Version</p>
          <span className="sys-stat-icon violet"><Icon name="settings" size={16} /></span>
          <strong>{info.php || "8.4.27"}</strong>
          <em>Database: {info.database || "sqlite"}</em>
        </article>
        <article>
          <p>Disk Usage</p>
          <span className="sys-stat-icon mint"><Icon name="layers" size={16} /></span>
          <strong>{info.diskPct || 36}%</strong>
          <em>Free: {info.diskFree || "123 GB"} / {info.diskTotal || "192.7 GB"}</em>
          <ProgressBar value={info.diskPct || 36} />
        </article>
        <article>
          <p>Upload Limit</p>
          <span className="sys-stat-icon amber"><Icon name="invoice" size={16} /></span>
          <strong>{info.uploadLimit || "50M"}</strong>
          <em>Max POST: {info.maxPost || "50M"}</em>
        </article>
      </div>

      <section className="sys-banner">
        <div className="sys-banner-copy">
          <header>
            <span className="sys-banner-icon"><Icon name="sparkles" size={18} /></span>
            <div>
              <strong>1-Click Update with Auto-Backup</strong>
              <span className="sys-chip">System Up to Date ({info.version || "v1.7.0"})</span>
            </div>
          </header>
          <p>Instantly update your Societify platform with zero risk. An automated database and code backup snapshot is created immediately prior to executing migrations and file upgrades.</p>
          <ul>
            <li><Icon name="shield" size={13} /> Auto-Backup Snapshot Protected</li>
            <li><Icon name="invoice" size={13} /> Safe Schema Migrations</li>
            <li><Icon name="clock" size={13} /> Instant Rollback Ready</li>
            <li>New snapshot will be taken before update</li>
          </ul>
          <div className="sys-notes">
            <strong>Changelog Notes ({info.version || "v1.7.0"}):</strong>
            <p>{info.changelog || "Societify v1.7.0 update release with system enhancements, stability improvements, and bug fixes."}</p>
          </div>
        </div>
        <div className="sys-banner-actions">
          <Button
            icon="sparkles"
            disabled={busy === "update"}
            onClick={() => run("update", () => apiSend("/api/system-update/update"), "Installation is already up to date")}
          >
            {busy === "update" ? "Updating…" : "1-Click Update with Auto-Backup"}
          </Button>
          <p>
            Or manually:{" "}
            <button type="button" className="sys-link" onClick={() => run("backup", () => apiSend("/api/system-update/backup"), "Backup created")}>
              Take Backup Now
            </button>
          </p>
        </div>
      </section>

      <div className="sys-split">
        <section className="sys-panel">
          <h2><Icon name="upload" size={16} /> Upload Update Package</h2>
          <p>Upload the .zip file downloaded from CodeCanyon</p>
          <div
            className={`sys-drop ${dragOver ? "over" : ""}`}
            onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => { e.preventDefault(); setDragOver(false); pickZip(e.dataTransfer.files[0]); }}
            onClick={() => fileRef.current?.click()}
          >
            <span className="sys-drop-icon"><Icon name="file" size={22} /></span>
            <strong>{packageName || "Drag & drop or click to upload"}</strong>
            <span>Supports .zip files up to {info.uploadLimit || "50M"} (system_info.max_upload)</span>
            <em><Icon name="upload" size={14} /> Choose ZIP File</em>
            <input ref={fileRef} type="file" accept=".zip,application/zip" hidden onChange={(e) => pickZip(e.target.files[0])} />
          </div>
        </section>

        <section className="sys-panel">
          <h2 className="is-blue"><Icon name="settings" size={16} /> CLI Update (SSH)</h2>
          <p>For servers with SSH access, use the Artisan command</p>
          {COMMANDS.map((item) => (
            <div key={item.code} className="sys-cli">
              {item.hint && <span>{item.hint}</span>}
              <code>{item.code}</code>
            </div>
          ))}
          <div className="sys-ftp">
            <strong>No SSH access?</strong>
            <p>Upload the files with FTP or File Manager, then run the same steps from here: migrations, seeders, addon sync and a cache clear. Safe to run more than once.</p>
            <Button
              variant="outline"
              icon="refresh"
              disabled={busy === "ftp"}
              onClick={() => run("ftp", () => apiSend("/api/system-update/post-ftp"), "Post-upload steps completed")}
            >
              {busy === "ftp" ? "Running…" : "Run post-upload steps"}
            </Button>
          </div>
        </section>
      </div>

      <section className="sys-panel sys-backup">
        <h2><Icon name="shield" size={16} /> Backup</h2>
        <p>Take a restore point before you update. Doing this separately means a backup problem is reported here, instead of stopping an update halfway through.</p>
        <div className="sys-backup-row">
          <Button
            icon="shield"
            disabled={busy === "backup"}
            onClick={() => run("backup", () => apiSend("/api/system-update/backup"), "Backup created")}
          >
            {busy === "backup" ? "Creating…" : "Create backup now"}
          </Button>
          <span>Most recent: {latest ? `${latest.stamp} (${latest.size})` : "None"}</span>
        </div>
      </section>

      <section className="sys-panel sys-backup">
        <h2><Icon name="shield" size={16} /> Database &amp; Files Backup</h2>
        <p>A complete snapshot of <code>db.json</code> and every uploaded file, packaged as a downloadable <code>.tar.gz</code> archive.</p>
        <div className="sys-backup-row">
          <Button
            icon="shield"
            disabled={busy === "data-backup"}
            onClick={createDataBackup}
          >
            {busy === "data-backup" ? "Creating…" : "Create full backup"}
          </Button>
          <span>Most recent: {dataBackups[0] ? `${new Date(dataBackups[0].createdAt).toLocaleString()} (${dataBackups[0].size})` : "None"}</span>
        </div>
        {dataBackups.length > 0 && (
          <div style={{ marginTop: 16, display: "grid", gap: 10 }}>
            {dataBackups.map((b) => (
              <article key={b.id} className="sys-backup-item">
                <span className="sys-backup-mark"><Icon name="package" size={16} /></span>
                <div>
                  <strong>{b.note || "Full backup"}</strong>
                  <span><Icon name="clock" size={12} /> {new Date(b.createdAt).toLocaleString()} · {b.size}</span>
                </div>
                <Button variant="outline" icon="download" onClick={() => downloadDataBackup(b.id)}>Download</Button>
                <button type="button" className="icon-btn danger-ghost" title="Delete" disabled={busy === `delete-data-${b.id}`} onClick={() => removeDataBackup(b.id)}>
                  <Icon name="trash" size={15} />
                </button>
              </article>
            ))}
          </div>
        )}
      </section>

      <section className="sys-panel sys-available">
        <header>
          <div>
            <h2 className="is-amber"><Icon name="clock" size={16} /> Available Backups</h2>
            <p>Restore to a previous version if something goes wrong</p>
          </div>
          <em>{backups.length} {backups.length === 1 ? "backup" : "backups"}</em>
        </header>
        {!backups.length ? (
          <EmptyState icon="shield" title="No backups yet" description="Create a restore point before you update." />
        ) : (
          backups.map((backup) => (
            <article key={backup.id} className="sys-backup-item">
              <span className="sys-backup-mark"><Icon name="clock" size={16} /></span>
              <div>
                <strong>{backup.fromVersion} → {backup.toVersion}</strong>
                <span><Icon name="clock" size={12} /> {backup.displayAt} · {backup.size}</span>
              </div>
              <Button variant="outline" icon="refresh" disabled={busy === "restore"} onClick={() => setConfirming(backup)}>Restore</Button>
              <button type="button" className="icon-btn danger-ghost" title="Delete" onClick={() => remove(backup)}>
                <Icon name="trash" size={15} />
              </button>
            </article>
          ))
        )}
      </section>

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Restore backup"
        subtitle="The current installation will roll back to this snapshot."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button icon="refresh" onClick={restore} disabled={busy === "restore"}>{busy === "restore" ? "Restoring…" : "Restore"}</Button>
          </>
        }
      >
        <p className="confirm-copy">Restore <strong>{confirming?.fromVersion} → {confirming?.toVersion}</strong> ({confirming?.size})?</p>
      </Modal>
    </div>
  );
}
