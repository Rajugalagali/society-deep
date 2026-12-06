const fs = require("fs");
const path = require("path");
const { execFileSync } = require("child_process");

const UPLOAD_ROOT = path.join(__dirname, "uploads");
const BACKUP_ROOT = path.join(__dirname, "backups");
const DB_PATH = path.join(__dirname, "db.json");

const CATEGORIES = [
  "residents",
  "complaints",
  "visitors",
  "notices",
  "documents",
  "payments",
  "expenses",
  "staff",
  "vendors",
  "misc",
];

const EXT_BY_MIME = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "image/svg+xml": "svg",
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "text/csv": "csv",
  "text/plain": "txt",
};

const IMAGE_MIMES = new Set(["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif", "image/svg+xml"]);
const DOC_MIMES = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.ms-excel",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "text/csv",
  "text/plain",
]);

const DEFAULT_ALLOWED = new Set([...IMAGE_MIMES, ...DOC_MIMES]);
const DEFAULT_MAX_BYTES = 10 * 1024 * 1024;

function ensureDirs() {
  if (!fs.existsSync(UPLOAD_ROOT)) fs.mkdirSync(UPLOAD_ROOT, { recursive: true });
  CATEGORIES.forEach((category) => {
    const dir = path.join(UPLOAD_ROOT, category);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  });
  if (!fs.existsSync(BACKUP_ROOT)) fs.mkdirSync(BACKUP_ROOT, { recursive: true });
}

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${n} B`;
}

function httpError(message, status = 400) {
  const error = new Error(message);
  error.status = status;
  return error;
}

function normalizeCategory(category) {
  const value = String(category || "").toLowerCase().trim();
  return CATEGORIES.includes(value) ? value : "misc";
}

function sanitizeBaseName(name, fallback = "file") {
  const base = path.basename(String(name || "")).replace(/\.[^.]+$/, "");
  const safe = base.replace(/[^a-zA-Z0-9._-]/g, "_").replace(/^[._]+/, "").slice(0, 60);
  return safe || fallback;
}

function parseDataUrl(dataUrl) {
  const match = /^data:([^;,]+)(?:;[^,]*)?;base64,(.+)$/s.exec(String(dataUrl || ""));
  if (!match) return null;
  return { mime: match[1].toLowerCase().trim(), buffer: Buffer.from(match[2], "base64") };
}

function extForMime(mime) {
  return EXT_BY_MIME[String(mime || "").toLowerCase()] || null;
}

function atomicWriteFile(targetPath, data) {
  const dir = path.dirname(targetPath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmp = `${targetPath}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  fs.writeFileSync(tmp, data);
  try {
    fs.renameSync(tmp, targetPath);
  } catch (err) {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    throw err;
  }
}

function saveUpload({ file, category = "misc", allowed = null, maxBytes = DEFAULT_MAX_BYTES, minBytes = 0, label = "File" } = {}) {
  if (!file || !file.dataUrl) throw httpError(`${label} could not be read`);
  const parsed = parseDataUrl(file.dataUrl);
  if (!parsed) throw httpError(`${label} could not be read`);
  const mime = parsed.mime;
  const ext = extForMime(mime);
  if (!ext) throw httpError(`${label} type ${mime || "unknown"} is not allowed`);
  const allow = allowed instanceof Set ? allowed : allowed ? new Set(allowed) : DEFAULT_ALLOWED;
  if (!allow.has(mime)) throw httpError(`${label} type ${mime} is not allowed`);
  const buffer = parsed.buffer;
  if (!buffer.length) throw httpError(`${label} is empty`);
  if (minBytes && buffer.length < minBytes) throw httpError(`${label} must be at least ${formatBytes(minBytes)}`);
  if (buffer.length > maxBytes) throw httpError(`${label} must be ${formatBytes(maxBytes)} or smaller`);

  const safeCategory = normalizeCategory(category);
  const dir = path.join(UPLOAD_ROOT, safeCategory);
  fs.mkdirSync(dir, { recursive: true });
  const base = sanitizeBaseName(file.name, label.toLowerCase().replace(/\s+/g, "-"));
  const fileName = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}-${base}.${ext}`;
  atomicWriteFile(path.join(dir, fileName), buffer);

  return {
    name: String(file.name || `${base}.${ext}`),
    type: ext,
    mime,
    size: formatBytes(buffer.length),
    bytes: buffer.length,
    url: `/uploads/${safeCategory}/${fileName}`,
    relativePath: `${safeCategory}/${fileName}`,
    category: safeCategory,
    uploadedAt: new Date().toISOString(),
  };
}

function saveUploads({ files, category = "misc", allowed = null, maxBytes = DEFAULT_MAX_BYTES, minBytes = 0, label = "File", limit = 8 } = {}) {
  const list = Array.isArray(files) ? files.filter(Boolean) : [];
  if (!list.length) return [];
  if (list.length > limit) throw httpError(`You can upload up to ${limit} files at once`);
  return list.map((file) => saveUpload({ file, category, allowed, maxBytes, minBytes, label }));
}

function resolveUpload(url) {
  if (!url) throw httpError("Missing file reference", 400);
  const clean = String(url).split("?")[0];
  if (!clean.startsWith("/uploads/")) throw httpError("Invalid file path", 400);
  const rel = clean.replace(/^\/uploads\//, "");
  if (!rel || rel.includes("\0")) throw httpError("Invalid file path", 400);
  const abs = path.resolve(UPLOAD_ROOT, rel);
  const rootWithSep = UPLOAD_ROOT + path.sep;
  if (abs !== UPLOAD_ROOT && !abs.startsWith(rootWithSep)) throw httpError("Invalid file path", 400);
  return abs;
}

function deleteUpload(url) {
  if (!url) return false;
  let abs;
  try { abs = resolveUpload(url); } catch { return false; }
  try {
    if (fs.existsSync(abs)) { fs.unlinkSync(abs); return true; }
  } catch (err) {
    if (err.code !== "ENOENT") console.warn("Could not delete upload:", err.message);
  }
  return false;
}

function deleteUploads(items) {
  const urls = new Set();
  const walk = (value) => {
    if (!value) return;
    if (typeof value === "string") { if (value.startsWith("/uploads/")) urls.add(value); return; }
    if (Array.isArray(value)) { value.forEach(walk); return; }
    if (typeof value === "object") {
      if (value.url) urls.add(value.url);
      ["attachment", "photo", "avatar", "receipt", "slip", "logo", "image", "file"].forEach((key) => {
        if (typeof value[key] === "string" && value[key].startsWith("/uploads/")) urls.add(value[key]);
      });
    }
  };
  walk(items);
  return Array.from(urls).filter((url) => deleteUpload(url)).length;
}

function readJsonFile(filePath, fallback = null) {
  try {
    return JSON.parse(fs.readFileSync(filePath, "utf8"));
  } catch {
    return fallback;
  }
}

function dirSize(dir) {
  let total = 0;
  if (!fs.existsSync(dir)) return 0;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) total += dirSize(full);
    else if (entry.isFile()) {
      try { total += fs.statSync(full).size; } catch { /* ignore */ }
    }
  }
  return total;
}

function copyRecursive(src, dest) {
  if (!fs.existsSync(src)) return;
  const stat = fs.statSync(src);
  if (stat.isDirectory()) {
    fs.mkdirSync(dest, { recursive: true });
    for (const entry of fs.readdirSync(src)) {
      copyRecursive(path.join(src, entry), path.join(dest, entry));
    }
  } else if (stat.isFile()) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
  }
}

function timestampId() {
  return new Date().toISOString().replace(/[:.]/g, "-");
}

function createBackup(note = "") {
  ensureDirs();
  const id = `${timestampId()}-${Math.random().toString(36).slice(2, 6)}`;
  const dir = path.join(BACKUP_ROOT, id);
  fs.mkdirSync(dir, { recursive: true });
  const files = [];
  if (fs.existsSync(DB_PATH)) {
    fs.copyFileSync(DB_PATH, path.join(dir, "db.json"));
    files.push("db.json");
  }
  copyRecursive(UPLOAD_ROOT, path.join(dir, "uploads"));
  const sizeBytes = dirSize(dir);
  const meta = {
    id,
    createdAt: new Date().toISOString(),
    note: String(note || ""),
    files,
    sizeBytes,
    size: formatBytes(sizeBytes),
    includesUploads: fs.existsSync(path.join(dir, "uploads")),
  };
  atomicWriteFile(path.join(dir, "backup.json"), JSON.stringify(meta, null, 2));
  return meta;
}

function listBackups() {
  if (!fs.existsSync(BACKUP_ROOT)) return [];
  return fs
    .readdirSync(BACKUP_ROOT, { withFileTypes: true })
    .filter((entry) => entry.isDirectory())
    .map((entry) => {
      const meta = readJsonFile(path.join(BACKUP_ROOT, entry.name, "backup.json"));
      return meta || { id: entry.name, createdAt: "", size: "", sizeBytes: 0, note: "" };
    })
    .sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

function safeBackupDir(id) {
  const clean = String(id || "").replace(/[^a-zA-Z0-9._-]/g, "");
  if (!clean) throw httpError("Backup not found", 404);
  const dir = path.join(BACKUP_ROOT, clean);
  if (!fs.existsSync(dir)) throw httpError("Backup not found", 404);
  return dir;
}

function backupArchivePath(id) {
  const dir = safeBackupDir(id);
  if (!fs.existsSync(dir)) throw httpError("Backup not found", 404);
  const archive = path.join(BACKUP_ROOT, `${path.basename(dir)}.tar.gz`);
  if (!fs.existsSync(archive)) {
    try {
      execFileSync("tar", ["-czf", archive, "-C", BACKUP_ROOT, path.basename(dir)], { stdio: "ignore" });
    } catch (err) {
      throw httpError(`Could not package backup: ${err.message}`, 500);
    }
  }
  return archive;
}

function deleteBackup(id) {
  const dir = safeBackupDir(id);
  const archive = path.join(BACKUP_ROOT, `${path.basename(dir)}.tar.gz`);
  fs.rmSync(dir, { recursive: true, force: true });
  if (fs.existsSync(archive)) fs.rmSync(archive, { force: true });
  return true;
}

module.exports = {
  UPLOAD_ROOT,
  BACKUP_ROOT,
  DB_PATH,
  CATEGORIES,
  EXT_BY_MIME,
  IMAGE_MIMES,
  DOC_MIMES,
  DEFAULT_ALLOWED,
  ensureDirs,
  formatBytes,
  httpError,
  normalizeCategory,
  saveUpload,
  saveUploads,
  resolveUpload,
  deleteUpload,
  deleteUploads,
  readJsonFile,
  atomicWriteFile,
  createBackup,
  listBackups,
  backupArchivePath,
  deleteBackup,
};
