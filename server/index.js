const express = require("express");
const fs = require("fs");
const path = require("path");
const { load, persist, periodLabel } = require("./data");
const storage = require("./storage");

storage.ensureDirs();

const app = express();
app.use(express.json({ limit: "32mb" }));

let db = load();

const memberById = (id) => db.members.find((m) => m.id === id);
const invoiceById = (id) => db.invoices.find((i) => i.id === id);
const ROLE_MEMBER_IDS = { resident: "M-1001", tenant: "M-1008" };
const scopedMemberId = (req) => ROLE_MEMBER_IDS[String(req.get("X-Role") || "").toLowerCase()] || "";

function save() {
  persist(db);
}

function safeHeaderFilename(input, fallback = "download") {
  const ascii = String(input || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^\x20-\x7E]/g, "-")
    .replace(/[/\\?%*:|"<>]/g, "-")
    .replace(/\s+/g, " ")
    .trim();
  return ascii || fallback;
}

function nextSequentialId(collection, prefix, start) {
  const pattern = new RegExp(`^${prefix}-(\\d+)$`);
  let max = Number(start) - 1;
  (collection || []).forEach((item) => {
    const match = pattern.exec(String(item?.id || ""));
    if (match) max = Math.max(max, Number(match[1]));
  });
  return `${prefix}-${max + 1}`;
}

const AUDIT_ACTORS = {
  superadmin: ["Platform Ops", "Super Admin"],
  admin: ["Aarav Sharma", "Society Admin"],
  chairman: ["Meera Iyer", "Chairman"],
  accountant: ["Nikhil Desai", "Accountant"],
  security: ["Ravi Kadam", "Security Staff"],
  maintenance: ["Ramesh Pawar", "Maintenance Staff"],
  resident: ["Arjun Chopra", "Resident"],
  tenant: ["Varun Reddy", "Tenant"],
};

const auditAction = (req) => {
  const path = req.path;
  const method = req.method;
  if (path.endsWith("/pay")) return "Payment recorded";
  if (path.includes("/invoices/generate")) return "Invoices generated";
  if (path.endsWith("/remind")) return "Reminder sent";
  if (path.includes("/reconciliation")) return "Reconciliation updated";
  if (path.includes("/complaints") && method === "POST") return "Complaint raised";
  if (path.includes("/complaints") && method === "DELETE") return "Complaint deleted";
  if (path.includes("/complaints")) return "Complaint updated";
  if (path.includes("/notices") && method === "DELETE") return "Notice deleted";
  if (path.includes("/notices")) return "Notice published";
  if (path.includes("/visitors") && method === "POST") return "Visitor checked in";
  if (path.includes("/visitors")) return "Visitor updated";
  if (path.includes("/bookings") && method === "POST") return "Amenity booked";
  if (path.includes("/bookings")) return "Booking updated";
  if (path.includes("/documents")) {
    if (method === "DELETE") return "Document removed";
    if (method === "PATCH" || method === "PUT") return "Document updated";
    return "Document uploaded";
  }
  if (path.includes("/meetings")) {
    if (method === "DELETE") return "Meeting removed";
    if (method === "PATCH" || method === "PUT") return "Meeting updated";
    return "Meeting scheduled";
  }
  if (path.includes("/settings")) return "Settings updated";
  if (path.includes("/billing-components")) {
    if (method === "DELETE") return "Billing component removed";
    if (method === "POST") return "Billing component added";
    return "Billing component updated";
  }
  if (path.includes("/societies")) return "Society onboarded";
  if (path.includes("/parking")) {
    if (path.includes("release")) return "Parking released";
    if (method === "POST" && path === "/api/parking") return "Parking slot added";
    if (method === "DELETE") return "Parking slot removed";
    if (method === "PATCH") return "Parking slot updated";
    return "Parking assigned";
  }
  if (path.includes("/assets")) return "Asset serviced";
  if (path.includes("/inventory")) return "Inventory updated";
  if (path.includes("/expense-categories")) {
    if (method === "DELETE") return "Expense category removed";
    if (method === "POST") return "Expense category added";
    return "Expense category updated";
  }
  if (path.includes("/expenses")) {
    if (method === "DELETE") return "Expense removed";
    if (method === "PATCH" && req.body?.status === "Paid") return "Expense paid from bank";
    if (method === "POST" && req.body?.bankAccountId) return "Expense paid from bank";
    if (method === "POST") return "Expense raised";
    return "Expense updated";
  }
  if (path.includes("/resolutions")) return "Resolution updated";
  if (path.includes("/polls")) {
    if (path.endsWith("/vote")) return "Vote cast";
    if (path.endsWith("/close")) return "Poll closed";
    if (method === "DELETE") return "Poll removed";
    if (method === "POST") return "Poll created";
    return "Poll updated";
  }
  if (path.includes("/platform-users")) {
    if (method === "DELETE") return "Platform user removed";
    if (method === "POST") return "Platform user created";
    return "Platform user updated";
  }
  if (path.includes("/access")) return "User access updated";
  if (path.includes("/bank-accounts")) {
    const sub = path.split("/")[3] || "";
    if (method === "DELETE") return "Bank account removed";
    if (sub === "primary") return "Primary account changed";
    if (method === "POST") return "Bank account added";
    return "Bank account updated";
  }
  if (path.includes("/team")) {
    if (path.endsWith("/credentials")) return "Team credentials updated";
    if (method === "DELETE") return "Team member removed";
    if (method === "POST") return "Team member added";
    return "Team member updated";
  }
  if (path.includes("/delivery-companies")) {
    if (method === "DELETE") return "Delivery company removed";
    if (method === "POST") return "Delivery company added";
    return "Delivery company updated";
  }
  if (path.includes("/role-permissions")) return "Role permissions updated";
  if (path.includes("/languages")) {
    if (method === "DELETE") return "Language removed";
    if (method === "POST") return "Language added";
    return "Language updated";
  }
  if (path.includes("/subscriptions")) {
    if (path.includes("/requests")) return "Payment request updated";
    if (method === "DELETE") return "Subscription plan removed";
    if (method === "POST") return "Subscription plan added";
    return "Subscription plan updated";
  }
  if (path.includes("/notification-templates")) return "Notification template updated";
  if (path.includes("/auth/login")) return "Signed in";
  if (path.includes("/system-settings")) return "System settings updated";
  if (path.includes("/system-update")) {
    if (path.includes("/restore")) return "System backup restored";
    if (path.includes("/backup")) return "System backup created";
    if (method === "DELETE") return "System backup removed";
    if (path.includes("/upload")) return "Update package uploaded";
    if (path.includes("/update")) return "System update applied";
    if (path.includes("/post-ftp")) return "Post-upload steps completed";
    return "System update checked";
  }
  if (path.includes("/ads")) {
    if (method === "DELETE") return "Ad campaign removed";
    if (method === "POST") return "Ad campaign created";
    return "Ad campaign updated";
  }
  if (path.includes("/profile")) return "Profile updated";
  if (path.includes("/licenses")) {
    if (path.includes("disconnect")) return "License disconnected";
    if (path.includes("deactivate")) return "Addon license deactivated";
    return "License updated";
  }
  if (path.includes("/pets")) {
    if (path.includes("/vaccinations")) {
      if (method === "DELETE") return "Vaccination removed";
      return "Vaccination recorded";
    }
    if (method === "DELETE") return "Pet deregistered";
    if (method === "POST") return "Pet registered";
    return "Pet updated";
  }
  if (path.includes("/service-providers")) return method === "DELETE" ? "Service provider removed" : "Service provider updated";
  if (path.includes("/services")) return "Service category added";
  const module = path.split("/").filter(Boolean)[1] || "record";
  return `${module.replace(/-/g, " ")} ${method === "POST" ? "created" : "updated"}`;
};

app.use((req, res, next) => {
  const mutations = ["POST", "PATCH", "PUT", "DELETE"];
  if (!mutations.includes(req.method) || !req.path.startsWith("/api/") || req.path.startsWith("/api/audit") || req.path.startsWith("/api/auth")) {
    return next();
  }
  res.on("finish", () => {
    if (res.statusCode >= 400 || !Array.isArray(db.auditLogs)) return;
    const [actor, roleLabel] = AUDIT_ACTORS[req.get("X-Role")] || ["Console user", "Signed-in user"];
    const parts = req.path.split("/").filter(Boolean);
    const body = req.body || {};
    const detailParts = ["title", "name", "status", "amount", "choice", "quantity", "method", "memberId", "note", "message"]
      .filter((key) => body[key] !== undefined && body[key] !== "")
      .map((key) => `${key}: ${body[key]}`);
    db.auditLogs.unshift({
      id: `AUD-${Date.now()}`,
      at: new Date().toISOString(),
      actor,
      role: roleLabel,
      action: auditAction(req),
      entity: parts[2] || parts[1] || "society",
      detail: detailParts.join(" · ").slice(0, 140) || `${req.method} ${req.path}`,
      ip: (req.ip || "127.0.0.1").replace("::ffff:", ""),
    });
    if (db.auditLogs.length > 300) db.auditLogs.length = 300;
    save();
  });
  next();
});

function enrichInvoice(inv) {
  const member = memberById(inv.memberId) || {};
  const payment = db.payments.find((p) => p.invoiceId === inv.id) || null;
  return {
    ...inv,
    payment,
    memberName: member.name,
    unit: member.unit,
    block: member.block,
    unitType: member.unitType,
    phone: member.phone,
    email: member.email,
  };
}

function enrichPayment(p) {
  const member = memberById(p.memberId) || {};
  const inv = invoiceById(p.invoiceId) || {};
  return {
    ...p,
    memberName: member.name,
    unit: member.unit,
    periodLabel: inv.periodLabel,
    period: inv.period,
    receiptUrl: p.receiptUrl || "",
    receiptName: p.receiptName || "",
    receiptId: p.receiptId || "",
    receiptMime: p.receiptMime || "",
    receiptHtmlUrl: p.receiptHtmlUrl || "",
  };
}

function inrText(value) {
  return "INR " + Number(value || 0).toLocaleString("en-IN");
}

function htmlEscape(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

function societyProfile() {
  const settings = db.settings?.society || {};
  const society = db.society || {};
  return {
    name: settings.name || society.name || "Deep-Kiran Society",
    legalName: society.legalName || settings.name || "Deep-Kiran Co-operative Housing Society Ltd.",
    address: settings.address || society.address || "Kopari colony thanekar wadi Thane-E",
    email: settings.email || "office@deepkiran.in",
    phone: settings.phone || "+91 20 4567 1200",
    registration: settings.registration || society.registration || "REG/MH/HSG/2014/02841",
    pan: settings.pan || "AAATG1234F",
  };
}

function receiptRows(payment, member, inv, society) {
  return [
    ["Receipt no.", payment.reference || payment.id],
    ["Payment ID", payment.id],
    ["Invoice", `${payment.invoiceId || "—"}  ${inv.periodLabel || ""}`.trim()],
    ["Received from", member.name || "Resident"],
    ["Unit", member.unit || "—"],
    ["Amount", inrText(payment.amount)],
    ["Mode", payment.method || "UPI"],
    ["Date", payment.date],
    ["Society", society.name],
    ["Address", society.address],
  ];
}

function receiptHtml(payment, member, inv, society) {
  const rows = receiptRows(payment, member, inv, society)
    .map(([label, value]) => `<tr><th>${htmlEscape(label)}</th><td>${htmlEscape(value)}</td></tr>`)
    .join("");
  const charges = (inv.lineItems || [])
    .map((item) => `<tr><td>${htmlEscape(item.label)}</td><td class="amt">${htmlEscape(inrText(item.amount))}</td></tr>`)
    .join("");
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${htmlEscape(society.name)} — Payment receipt</title>
  <style>
    * { box-sizing: border-box; }
    body { margin: 0; background: #f4f7f5; font-family: Arial, Helvetica, sans-serif; color: #173028; }
    .sheet { width: 720px; margin: 24px auto; background: #fff; border: 1px solid #d7e3dc; }
    .masthead { padding: 22px 28px 18px; background: #0f6b56; color: #fff; }
    .masthead .kicker { margin: 0 0 6px; font-size: 11px; letter-spacing: .16em; text-transform: uppercase; opacity: .85; }
    .masthead h1 { margin: 0; font-size: 26px; font-weight: 700; letter-spacing: .01em; }
    .masthead p { margin: 8px 0 0; font-size: 12px; line-height: 1.45; opacity: .92; }
    .badge { display: inline-block; margin-top: 12px; padding: 4px 10px; border: 1px solid rgba(255,255,255,.35); font-size: 11px; letter-spacing: .08em; text-transform: uppercase; }
    .body { padding: 22px 28px 10px; }
    table { width: 100%; border-collapse: collapse; }
    .meta th { width: 160px; padding: 8px 0; text-align: left; font-size: 11px; color: #5b6d66; font-weight: 600; border-bottom: 1px solid #eef3f0; }
    .meta td { padding: 8px 0; font-size: 13px; border-bottom: 1px solid #eef3f0; }
    .charges { margin-top: 18px; }
    .charges th { padding: 8px 0; text-align: left; font-size: 11px; color: #5b6d66; border-bottom: 1px solid #d7e3dc; }
    .charges td { padding: 8px 0; font-size: 13px; border-bottom: 1px solid #eef3f0; }
    .amt, .charges th:last-child, .charges td:last-child { text-align: right; }
    .total td { font-weight: 700; border-bottom: 0; }
    .thanks { margin: 18px 28px 8px; padding: 12px 14px; background: #f4faf7; border: 1px solid #d7e3dc; font-size: 12px; }
    .foot { padding: 8px 28px 22px; font-size: 11px; color: #5b6d66; }
  </style>
</head>
<body>
  <article class="sheet">
    <header class="masthead">
      <p class="kicker">Co-operative housing society</p>
      <h1>${htmlEscape(society.name)}</h1>
      <p>${htmlEscape(society.legalName)}<br />${htmlEscape(society.address)}<br />${htmlEscape(society.email)} · ${htmlEscape(society.phone)} · ${htmlEscape(society.registration)}</p>
      <span class="badge">Payment receipt</span>
    </header>
    <div class="body">
      <table class="meta">${rows}</table>
      ${charges ? `<table class="charges"><thead><tr><th>Charge head</th><th>Amount</th></tr></thead><tbody>${charges}<tr class="total"><td>Total received</td><td class="amt">${htmlEscape(inrText(payment.amount))}</td></tr></tbody></table>` : ""}
    </div>
    <p class="thanks">Received with thanks. This receipt is generated on completion of the payment and is valid for society records.</p>
    <p class="foot">PAN ${htmlEscape(society.pan)} · Deep-Kiran Society accounts desk</p>
  </article>
</body>
</html>`;
}

function makeHtmlReceiptPdf(payment, member, inv, society) {
  const rows = receiptRows(payment, member, inv, society);
  const wrap = (text, width = 78) => {
    const words = String(text || "").split(/\s+/);
    const out = [];
    let line = "";
    words.forEach((word) => {
      const next = line ? `${line} ${word}` : word;
      if (next.length > width) {
        if (line) out.push(line);
        line = word;
      } else line = next;
    });
    if (line) out.push(line);
    return out.length ? out : [""];
  };
  const ops = [
    "0.06 0.42 0.34 rg",
    "0 722 612 70 re f",
    "1 1 1 rg",
    "BT",
    "/F2 9 Tf",
    "36 768 Td",
    "(CO-OPERATIVE HOUSING SOCIETY) Tj",
    "/F2 20 Tf",
    "0 -22 Td",
    `(${pdfSafe(society.name)}) Tj`,
    "/F1 9 Tf",
    "0 -14 Td",
    `(${pdfSafe(society.legalName)}) Tj`,
    "0 -12 Td",
    `(${pdfSafe(society.address)}) Tj`,
    "0 -12 Td",
    `(${pdfSafe(`${society.email}  |  ${society.phone}  |  ${society.registration}`)}) Tj`,
    "ET",
    "0.06 0.42 0.34 rg",
    "36 698 110 16 re f",
    "1 1 1 rg",
    "BT",
    "/F2 8 Tf",
    "44 703 Td",
    "(PAYMENT RECEIPT) Tj",
    "ET",
    "0.09 0.19 0.16 rg",
  ];
  let y = 668;
  rows.forEach(([label, value], index) => {
    const values = wrap(value, 62);
    if (index % 2 === 0) {
      ops.push("0.96 0.98 0.97 rg", `36 ${y - 6} 540 22 re f`, "0.09 0.19 0.16 rg");
    }
    ops.push("BT", "/F1 9 Tf", `36 ${y} Td`, `(${pdfSafe(label.toUpperCase())}) Tj`, "ET");
    values.forEach((line, i) => {
      ops.push("BT", "/F2 10 Tf", `180 ${y - i * 12} Td`, `(${pdfSafe(line)}) Tj`, "ET");
    });
    y -= Math.max(22, values.length * 12 + 10);
  });
  y -= 8;
  ops.push(
    "0.94 0.98 0.96 rg",
    `36 ${y - 36} 540 48 re f`,
    "0.06 0.42 0.34 rg",
    "BT",
    "/F2 11 Tf",
    `48 ${y} Td`,
    `(Amount received  ${pdfSafe(inrText(payment.amount))}) Tj`,
    "/F1 9 Tf",
    "0 -14 Td",
    "(Received with thanks. Generated on completion of the payment.) Tj",
    "ET",
    "0.36 0.43 0.40 rg",
    "BT",
    "/F1 8 Tf",
    `36 ${y - 56} Td`,
    `(PAN ${pdfSafe(society.pan)}  |  ${pdfSafe(society.name)} accounts desk) Tj`,
    "ET"
  );
  const content = ops.join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R /F2 6 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objs.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((off) => {
    pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return Buffer.from(pdf);
}

function issuePaymentReceipt(payment, extraFile) {
  const member = memberById(payment.memberId) || {};
  const inv = invoiceById(payment.invoiceId) || {};
  const society = societyProfile();

  fs.mkdirSync(DOC_DIR, { recursive: true });

  if (extraFile?.dataUrl) {
    try {
      const slip = saveReceipt(extraFile, "payments");
      payment.slipUrl = slip.url;
      payment.slipName = slip.name;
      payment.slipMime = slip.type;
    } catch { /* official PDF still issued */ }
  }

  const html = receiptHtml(payment, member, inv, society);
  const htmlName = `${payment.id}-receipt.html`;
  fs.writeFileSync(path.join(DOC_DIR, htmlName), html, "utf8");
  const buffer = makeHtmlReceiptPdf(payment, member, inv, society);
  const fileName = `${payment.id}-receipt.pdf`;
  fs.writeFileSync(path.join(DOC_DIR, fileName), buffer);
  const stored = {
    fileName: `${payment.reference || payment.id}-receipt.pdf`,
    type: "pdf",
    mime: "application/pdf",
    size: formatBytes(buffer.length),
    bytes: buffer.length,
    url: `/uploads/${fileName}`,
    htmlUrl: `/uploads/${htmlName}`,
  };

  const doc = {
    id: payment.receiptId || `DOC-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    name: `Payment receipt ${payment.reference || payment.id} — ${member.name || member.unit || "resident"}`,
    category: "Receipts",
    size: stored.size,
    bytes: stored.bytes,
    updatedAt: payment.date || today(),
    access: "All members",
    uploadedBy: "Billing desk",
    type: stored.type,
    mime: stored.mime,
    fileName: stored.fileName,
    url: stored.url,
    paymentId: payment.id,
  };
  db.documents = db.documents || [];
  const existing = db.documents.findIndex((d) => d.id === doc.id || d.paymentId === payment.id);
  if (existing >= 0) db.documents[existing] = { ...db.documents[existing], ...doc };
  else db.documents.unshift(doc);
  payment.receiptUrl = stored.url;
  payment.receiptName = stored.fileName;
  payment.receiptId = doc.id;
  payment.receiptMime = stored.mime;
  payment.receiptHtmlUrl = stored.htmlUrl;
  payment.receiptIssuedAt = new Date().toISOString();
  return { payment, document: doc };
}

function ensurePaymentReceipt(payment) {
  issuePaymentReceipt(payment);
  save();
  return payment;
}

function enrichRecon(r) {
  const member = memberById(r.memberId) || {};
  const inv = invoiceById(r.invoiceId) || {};
  return {
    ...r,
    memberName: member.name,
    unit: member.unit,
    periodLabel: inv.periodLabel,
  };
}

const sum = (arr, key) => arr.reduce((s, x) => s + x[key], 0);

app.get("/api/health", (req, res) => res.json({ ok: true }));

const DEMO_USERS = [
  { key: "admin", label: "Admin", email: "admin@deepkiran.in", password: "Admin@123", home: "/" },
  { key: "chairman", label: "Chairman", email: "chairman@deepkiran.in", password: "Chair@123", home: "/" },
  { key: "accountant", label: "Accounts", email: "accounts@deepkiran.in", password: "Books@123", home: "/" },
  { key: "resident", label: "Resident", email: "resident@deepkiran.in", password: "Home@123", home: "/portal" },
  { key: "tenant", label: "Tenant", email: "tenant@deepkiran.in", password: "Stay@123", home: "/portal" },
  { key: "security", label: "Security", email: "security@deepkiran.in", password: "Gate@123", home: "/visitors" },
  { key: "maintenance", label: "Maintenance", email: "maintenance@deepkiran.in", password: "Work@123", home: "/tasks" },
  { key: "super_admin", label: "Super Admin", email: "ops@societify.app", password: "Platform@123", home: "/licenses" },
];

app.get("/api/auth/branding", (req, res) => {
  const society = db.settings?.society || {};
  res.json({
    name: society.name || "Deep-Kiran Society",
    logo: society.logoUrl || society.logo || "",
  });
});

app.get("/api/auth/demo", (req, res) => {
  res.json({
    users: DEMO_USERS.map(({ key, label, email, password }) => ({ key, label, email, password })),
  });
});

app.post("/api/auth/login", (req, res) => {
  const email = String(req.body?.email || "").trim().toLowerCase();
  const password = String(req.body?.password || "");
  const user = DEMO_USERS.find((u) => u.email.toLowerCase() === email && u.password === password);
  if (!user) return res.status(401).json({ error: "Invalid email or password" });
  res.json({ roleKey: user.key, home: user.home, label: user.label, email: user.email });
});

app.get("/api/dashboard", (req, res) => {
  const period = db.meta.currentPeriod;
  const periodInvoices = db.invoices.filter((i) => i.period === period);
  const paid = periodInvoices.filter((i) => i.status === "Paid");

  const trend = db.meta.periods.map((p) => {
    const invs = db.invoices.filter((i) => i.period === p);
    const collected = sum(invs.filter((i) => i.status === "Paid"), "amount");
    return {
      period: p,
      label: periodLabel(p).split(" ")[0],
      billed: sum(invs, "amount"),
      collected,
      pending: sum(invs, "amount") - collected,
      rate: invs.length ? Math.round((collected / sum(invs, "amount")) * 100) : 0,
    };
  });

  const mixMap = {};
  periodInvoices.forEach((i) => {
    i.lineItems.forEach((l) => {
      mixMap[l.label] = (mixMap[l.label] || 0) + l.amount;
    });
  });

  const blockStats = ["A", "B", "C", "D"].map((block) => {
    const invs = periodInvoices.filter((i) => memberById(i.memberId)?.block === block);
    const billed = sum(invs, "amount");
    const collected = sum(invs.filter((i) => i.status === "Paid"), "amount");
    return { block, billed, collected, rate: billed ? Math.round((collected / billed) * 100) : 0 };
  });

  const recentPayments = [...db.payments]
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0))
    .slice(0, 6)
    .map(enrichPayment);

  const overdue = db.invoices
    .filter((i) => i.status === "Overdue" && i.period === period)
    .map(enrichInvoice)
    .sort((a, b) => (a.dueDate > b.dueDate ? 1 : -1));

  const allOutstanding = sum(
    db.invoices.filter((i) => i.status !== "Paid"),
    "amount"
  );

  const unmatched = db.reconciliations.filter((r) => r.status === "Unmatched");

  res.json({
    society: db.society,
    meta: db.meta,
    kpis: {
      totalMembers: db.members.length,
      activeMembers: db.members.filter((m) => m.status === "Active").length,
      owners: db.members.filter((m) => m.type === "Owner").length,
      tenants: db.members.filter((m) => m.type === "Tenant").length,
      billed: sum(periodInvoices, "amount"),
      collected: sum(paid, "amount"),
      outstanding: allOutstanding,
      collectionRate: periodInvoices.length
        ? Math.round((sum(paid, "amount") / sum(periodInvoices, "amount")) * 100)
        : 0,
      pendingCount: periodInvoices.filter((i) => i.status !== "Paid").length,
      settledCount: paid.length,
      invoiceCount: periodInvoices.length,
      overdueCount: periodInvoices.filter((i) => i.status === "Overdue").length,
      unmatchedCount: unmatched.length,
      unmatchedValue: sum(unmatched, "amount"),
      collectedThisMonth: sum(paid, "amount"),
    },
    trend,
    revenueMix: Object.entries(mixMap).map(([label, value]) => ({ label, value })),
    blockStats,
    recentPayments,
    overdue: overdue.slice(0, 6),
    overdueTotal: overdue.length,
    expenses: db.expenses,
  });
});

app.get("/api/members", (req, res) => {
  const { search = "", status = "All", type = "All" } = req.query;
  const q = search.toLowerCase();
  const period = db.meta.currentPeriod;

  let list = db.members.filter((m) => {
    const matchesSearch =
      !q ||
      m.name.toLowerCase().includes(q) ||
      m.unit.toLowerCase().includes(q) ||
      m.email.toLowerCase().includes(q) ||
      m.phone.includes(q);
    const matchesStatus = status === "All" || m.status === status;
    const matchesType = type === "All" || m.type === type;
    return matchesSearch && matchesStatus && matchesType;
  });

  list = list.map((m) => {
    const invs = db.invoices.filter((i) => i.memberId === m.id);
    const due = invs.filter((i) => i.status !== "Paid");
    return {
      ...m,
      outstanding: sum(due, "amount"),
      duesCount: due.length,
      paidCount: invs.filter((i) => i.status === "Paid").length,
      lastPayment:
        db.payments
          .filter((p) => p.memberId === m.id)
          .sort((a, b) => (a.date < b.date ? 1 : -1))[0]?.date || null,
      currentInvoice: invs.find((i) => i.period === period) || null,
    };
  });

  res.json({ members: list, total: list.length });
});

app.get("/api/members/import-template", (req, res) => {
  const sample = [
    "Name,Unit,Unit type,Occupancy,Email,Phone,Family members,Parking,Status",
    '"Ananya Deshpande","B-402","2BHK","Owner","ananya@example.com","+91 98765 43210","3","Yes","Active"',
    '"Rahul Mehta","C-1103","3BHK","Tenant","rahul@example.com","+91 91234 56789","2","No","Active"',
  ].join("\n");
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="deep-kiran-members-template.csv"');
  res.send(sample);
});

app.post("/api/members/import", (req, res) => importMembers(req, res));

app.get("/api/members/:id", (req, res) => {
  const member = memberById(req.params.id);
  if (!member) return res.status(404).json({ error: "Member not found" });
  const invoices = db.invoices.filter((i) => i.memberId === member.id).map(enrichInvoice);
  const payments = db.payments.filter((p) => p.memberId === member.id).map(enrichPayment);
  res.json({
    member,
    invoices,
    payments,
    outstanding: sum(invoices.filter((i) => i.status !== "Paid"), "amount"),
    totalPaid: sum(payments, "amount"),
  });
});

app.post("/api/members", (req, res) => {
  const { name, unit, unitType, type, email, phone, familyMembers, parking, photo } = req.body;
  if (!name || !unit) return res.status(400).json({ error: "Name and unit are required" });
  if (db.members.some((m) => m.unit.toLowerCase() === String(unit).toLowerCase())) {
    return res.status(409).json({ error: `Unit ${unit} is already registered` });
  }
  let savedPhoto = null;
  if (photo) {
    try {
      savedPhoto = storage.saveUpload({
        file: photo,
        category: "residents",
        allowed: storage.IMAGE_MIMES,
        maxBytes: 2 * 1024 * 1024,
        label: "Photo",
      });
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  }
  const nextId = nextSequentialId(db.members, "M", 1001);
  const member = {
    id: nextId,
    name,
    unit,
    block: String(unit).charAt(0).toUpperCase() || "A",
    unitType: unitType || "2BHK",
    area: unitType === "4BHK" ? 2300 : unitType === "3BHK" ? 1650 : 1150,
    type: type || "Owner",
    email: email || "",
    phone: phone || "",
    since: 2026,
    status: "Active",
    familyMembers: Number(familyMembers) || 1,
    parking: Boolean(parking),
    pets: false,
    photoUrl: savedPhoto ? savedPhoto.url : null,
    photoName: savedPhoto ? savedPhoto.name : null,
    photoType: savedPhoto ? savedPhoto.mime : null,
    photoSize: savedPhoto ? savedPhoto.bytes : 0,
  };
  db.members.push(member);
  save();
  res.status(201).json(member);
});

const MEMBER_IMPORT_HEADERS = ["Name", "Unit", "Unit type", "Occupancy", "Email", "Phone", "Family members", "Parking", "Status"];

function decodeUploadedFile(file) {
  const { name = "members.xlsx", type = "", dataUrl = "" } = file || {};
  const match = /^data:([^;]+);base64,(.+)$/.exec(String(dataUrl));
  if (!match) {
    const error = new Error("File could not be read");
    error.status = 400;
    throw error;
  }
  const buffer = Buffer.from(match[2], "base64");
  if (!buffer.length) {
    const error = new Error("File is empty");
    error.status = 400;
    throw error;
  }
  if (buffer.length > 5 * 1024 * 1024) {
    const error = new Error("Excel file must be 5 MB or smaller");
    error.status = 400;
    throw error;
  }
  return { name: String(name), type: String(type), buffer };
}

function parseCsvText(text) {
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  const pushCell = () => {
    row.push(cell);
    cell = "";
  };
  const pushRow = () => {
    if (row.some((value) => String(value).trim())) rows.push(row);
    row = [];
  };
  const source = String(text || "").replace(/^\uFEFF/, "");
  for (let i = 0; i < source.length; i++) {
    const ch = source[i];
    const next = source[i + 1];
    if (quoted) {
      if (ch === '"' && next === '"') {
        cell += '"';
        i += 1;
      } else if (ch === '"') quoted = false;
      else cell += ch;
      continue;
    }
    if (ch === '"') quoted = true;
    else if (ch === ",") pushCell();
    else if (ch === "\n") {
      pushCell();
      pushRow();
    } else if (ch !== "\r") cell += ch;
  }
  if (cell.length || row.length) {
    pushCell();
    pushRow();
  }
  return rows;
}

function xlsxToCsv(buffer) {
  const tmp = path.join(require("os").tmpdir(), `members-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.xlsx`);
  fs.writeFileSync(tmp, buffer);
  try {
    const { execFileSync } = require("child_process");
    return execFileSync("python3", [path.join(__dirname, "xlsx_to_csv.py"), tmp], { encoding: "utf8", maxBuffer: 8 * 1024 * 1024 });
  } finally {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
  }
}

function normalizeHeader(value) {
  return String(value || "").trim().toLowerCase().replace(/[^a-z0-9]+/g, "");
}

function memberImportKey(header) {
  const key = normalizeHeader(header);
  if (["name", "fullname", "member", "membername"].includes(key)) return "name";
  if (["unit", "unitno", "unitnumber", "flat", "flatno", "flatnumber"].includes(key)) return "unit";
  if (["unittype", "typeofflat", "flattype", "configuration"].includes(key)) return "unitType";
  if (["occupancy", "membertype", "ownertenant", "role", "occupant"].includes(key)) return "type";
  if (["email", "emailid", "mail"].includes(key)) return "email";
  if (["phone", "mobile", "mobileno", "contact", "whatsapp"].includes(key)) return "phone";
  if (["familymembers", "family", "residents", "occupants"].includes(key)) return "familyMembers";
  if (["parking", "parkingslot", "coveredparking"].includes(key)) return "parking";
  if (["status"].includes(key)) return "status";
  return "";
}

function parseBool(value) {
  const v = String(value || "").trim().toLowerCase();
  return ["yes", "y", "true", "1", "allotted", "alloted"].includes(v);
}

function makeMemberRecord(row, index) {
  const unitType = /4\s*bhk/i.test(row.unitType) ? "4BHK" : /3\s*bhk/i.test(row.unitType) ? "3BHK" : "2BHK";
  const type = /tenant/i.test(row.type) ? "Tenant" : "Owner";
  return {
    id: `M-${1001 + db.members.length + index}`,
    name: String(row.name || "").trim(),
    unit: String(row.unit || "").trim(),
    block: String(row.unit || "A").charAt(0).toUpperCase() || "A",
    unitType,
    area: unitType === "4BHK" ? 2300 : unitType === "3BHK" ? 1650 : 1150,
    type,
    email: String(row.email || "").trim(),
    phone: String(row.phone || "").trim(),
    since: 2026,
    status: /inactive/i.test(row.status) ? "Inactive" : "Active",
    familyMembers: Math.max(1, Number(row.familyMembers) || 1),
    parking: parseBool(row.parking),
    pets: false,
  };
}

function importMembers(req, res) {
  const file = req.body?.file;
  if (!file?.dataUrl) return res.status(400).json({ error: "Choose an Excel or CSV file to upload" });
  let decoded;
  try {
    decoded = decodeUploadedFile(file);
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message });
  }
  const name = decoded.name.toLowerCase();
  const mime = decoded.type.toLowerCase();
  const isCsv = name.endsWith(".csv") || mime.includes("csv");
  const isXlsx = name.endsWith(".xlsx") || name.endsWith(".xls") || mime.includes("spreadsheet") || mime.includes("excel");
  if (!isCsv && !isXlsx) return res.status(400).json({ error: "Upload an Excel (.xlsx) or CSV file" });

  let csvText = "";
  try {
    csvText = isCsv ? decoded.buffer.toString("utf8") : xlsxToCsv(decoded.buffer);
  } catch {
    return res.status(400).json({ error: "Could not read that Excel file" });
  }

  const table = parseCsvText(csvText);
  if (table.length < 2) return res.status(400).json({ error: "The file has no member rows" });
  const map = table[0].map(memberImportKey);
  if (!map.includes("name") || !map.includes("unit")) {
    return res.status(400).json({ error: "The first row must include Name and Unit columns" });
  }

  const created = [];
  const errors = [];
  const seenUnits = new Set(db.members.map((m) => m.unit.toLowerCase()));
  table.slice(1).forEach((cells, idx) => {
    const row = {};
    map.forEach((key, i) => {
      if (key) row[key] = cells[i];
    });
    const line = idx + 2;
    if (!String(row.name || "").trim() || !String(row.unit || "").trim()) {
      errors.push({ line, error: "Name and unit are required" });
      return;
    }
    const unitKey = String(row.unit).trim().toLowerCase();
    if (seenUnits.has(unitKey)) {
      errors.push({ line, error: `Unit ${String(row.unit).trim()} is already registered` });
      return;
    }
    seenUnits.add(unitKey);
    created.push(makeMemberRecord(row, created.length));
  });

  if (!created.length) {
    return res.status(400).json({ error: "No new members could be imported", errors });
  }
  db.members.push(...created);
  save();
  res.json({ imported: created.length, skipped: errors.length, members: created, errors });
}

app.get("/api/invoices", (req, res) => {
  const { status = "All", period = "All", search = "" } = req.query;
  const memberId = scopedMemberId(req) || req.query.memberId || "";
  const q = search.toLowerCase();

  let list = db.invoices.map(enrichInvoice).filter((i) => {
    const matchesStatus = status === "All" || i.status === status;
    const matchesPeriod = period === "All" || i.period === period;
    const matchesMember = !memberId || i.memberId === memberId;
    const matchesSearch =
      !q ||
      i.id.toLowerCase().includes(q) ||
      i.memberName.toLowerCase().includes(q) ||
      i.unit.toLowerCase().includes(q);
    return matchesStatus && matchesPeriod && matchesMember && matchesSearch;
  });

  list.sort((a, b) => (a.period < b.period ? 1 : a.period > b.period ? -1 : a.unit.localeCompare(b.unit)));
  res.json({
    invoices: list,
    total: list.length,
    periods: db.meta.periods,
    meta: db.meta,
    summary: {
      count: list.length,
      billed: sum(list, "amount"),
      collected: sum(list.filter((i) => i.status === "Paid"), "amount"),
      outstanding: sum(list.filter((i) => i.status !== "Paid"), "amount"),
    },
  });
});

function invoiceImportKey(header) {
  const key = normalizeHeader(header);
  if (["unit", "unitno", "unitnumber", "flat", "flatno", "flatnumber"].includes(key)) return "unit";
  if (["name", "member", "membername", "fullname"].includes(key)) return "name";
  if (["amount", "total", "invoiceamount"].includes(key)) return "amount";
  if (["maintenance"].includes(key)) return "maintenance";
  if (["water", "watersewage"].includes(key)) return "water";
  if (["parking"].includes(key)) return "parking";
  if (["sinkingfund"].includes(key)) return "sinking";
  if (["security"].includes(key)) return "security";
  if (["other", "othercharges"].includes(key)) return "other";
  return "";
}

function money(value) {
  const n = Number(String(value || "").replace(/[,₹]/g, "").trim());
  return Number.isFinite(n) && n > 0 ? Math.round(n) : 0;
}

function parseInvoiceUpload(file) {
  const decoded = decodeUploadedFile(file);
  const name = decoded.name.toLowerCase();
  const mime = decoded.type.toLowerCase();
  const isCsv = name.endsWith(".csv") || mime.includes("csv");
  const isXlsx = name.endsWith(".xlsx") || name.endsWith(".xls") || mime.includes("spreadsheet") || mime.includes("excel");
  if (!isCsv && !isXlsx) {
    const error = new Error("Upload an Excel (.xlsx) or CSV file");
    error.status = 400;
    throw error;
  }
  const csvText = isCsv ? decoded.buffer.toString("utf8") : xlsxToCsv(decoded.buffer);
  const table = parseCsvText(csvText);
  if (table.length < 2) {
    const error = new Error("The file has no invoice rows");
    error.status = 400;
    throw error;
  }
  const map = table[0].map(invoiceImportKey);
  if (!map.includes("unit")) {
    const error = new Error("The first row must include a Unit column");
    error.status = 400;
    throw error;
  }
  const rows = [];
  const errors = [];
  table.slice(1).forEach((cells, idx) => {
    const row = {};
    map.forEach((key, i) => {
      if (key) row[key] = cells[i];
    });
    const line = idx + 2;
    const unit = String(row.unit || "").trim();
    if (!unit) {
      errors.push({ line, error: "Unit is required" });
      return;
    }
    const lineItems = [
      { label: "Maintenance", amount: money(row.maintenance) },
      { label: "Water & Sewage", amount: money(row.water) },
      { label: "Parking", amount: money(row.parking) },
      { label: "Sinking Fund", amount: money(row.sinking) },
      { label: "Security", amount: money(row.security) },
      { label: "Other", amount: money(row.other) },
    ].filter((item) => item.amount > 0);
    if (!lineItems.length && money(row.amount)) {
      lineItems.push({ label: "Maintenance", amount: money(row.amount) });
    }
    if (!lineItems.length) {
      errors.push({ line, error: `Unit ${unit} has no charge amounts` });
      return;
    }
    rows.push({ unit, name: String(row.name || "").trim(), lineItems, amount: sum(lineItems, "amount") });
  });
  return { rows, errors };
}

function defaultInvoiceLines(member) {
  const base = member.unitType === "4BHK" ? 6200 : member.unitType === "3BHK" ? 4800 : 3600;
  const components = (db.settings?.billing?.components || []).filter((c) => c.active !== false && Number(c.amount) > 0);
  return [
    { label: "Maintenance", amount: base },
    { label: "Water & Sewage", amount: member.unitType === "2BHK" ? 340 : 460 },
    { label: "Parking", amount: member.parking ? 400 : 0 },
    { label: "Sinking Fund", amount: Math.round(base * 0.1) },
    { label: "Security", amount: 250 },
    ...components.map((c) => ({ label: c.name, amount: Number(c.amount) || 0 })),
  ].filter((l) => l.amount > 0);
}

app.get("/api/invoices/import-template", (req, res) => {
  const amountOf = (items, label) => items.find((item) => item.label === label)?.amount || 0;
  const lines = ["Unit,Member,Maintenance,Water & Sewage,Parking,Sinking Fund,Security,Other"];
  db.members.filter((m) => m.status === "Active").slice(0, 3).forEach((member) => {
    const items = defaultInvoiceLines(member);
    lines.push(
      [
        member.unit,
        member.name,
        amountOf(items, "Maintenance"),
        amountOf(items, "Water & Sewage"),
        amountOf(items, "Parking"),
        amountOf(items, "Sinking Fund"),
        amountOf(items, "Security"),
        0,
      ].map((value) => `"${String(value).replace(/"/g, '""')}"`).join(",")
    );
  });
  res.setHeader("Content-Type", "text/csv; charset=utf-8");
  res.setHeader("Content-Disposition", 'attachment; filename="deep-kiran-bill-cycle-template.csv"');
  res.send(lines.join("\n"));
});

app.post("/api/invoices/generate", (req, res) => {
  const cycleName = String(req.body.cycleName || "").trim();
  const year = String(req.body.year || "").trim();
  const billDate = req.body.billDate || "";
  const periodStart = req.body.periodStart || "";
  const periodEnd = req.body.periodEnd || "";
  const dueDate = req.body.dueDate || "";
  if (!cycleName) return res.status(400).json({ error: "Cycle name is required" });
  if (!periodStart || !dueDate) return res.status(400).json({ error: "Period start and payment due date are required" });

  const period = String(periodStart).slice(0, 7) || db.meta.currentPeriod;
  const issuedDate = billDate || new Date().toISOString().slice(0, 10);
  const todayIso = new Date().toISOString().slice(0, 10);
  const existing = new Set(db.invoices.filter((i) => i.period === period).map((i) => i.memberId));
  let created = 0;
  let seq = db.invoices.length + 1;
  const errors = [];

  const pushInvoice = (member, lineItems) => {
    if (!member || existing.has(member.id)) return false;
    const items = (lineItems || []).filter((l) => l.amount > 0);
    if (!items.length) return false;
    db.invoices.push({
      id: `INV-${String(seq++).padStart(4, "0")}`,
      memberId: member.id,
      period,
      periodLabel: cycleName || periodLabel(period),
      type: "Maintenance",
      lineItems: items,
      amount: sum(items, "amount"),
      issuedDate,
      dueDate,
      status: dueDate < todayIso ? "Overdue" : "Pending",
      reminders: 0,
      cycleName,
      year: year || period.slice(0, 4),
      billDate: issuedDate,
      periodStart,
      periodEnd,
    });
    existing.add(member.id);
    created++;
    return true;
  };

  if (req.body.file?.dataUrl) {
    let parsed;
    try {
      parsed = parseInvoiceUpload(req.body.file);
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
    parsed.rows.forEach((row) => {
      const member = db.members.find((m) => m.unit.toLowerCase() === row.unit.toLowerCase());
      if (!member) {
        errors.push({ unit: row.unit, error: `Unit ${row.unit} is not on the member register` });
        return;
      }
      if (existing.has(member.id)) {
        errors.push({ unit: row.unit, error: `Unit ${row.unit} already has an invoice for this cycle` });
        return;
      }
      pushInvoice(member, row.lineItems);
    });
    errors.push(...parsed.errors);
    if (!created) return res.status(400).json({ error: "No invoices could be created from the file", errors });
  } else {
    db.members.filter((m) => m.status === "Active").forEach((member) => {
      pushInvoice(member, defaultInvoiceLines(member));
    });
  }

  if (!db.meta.periods.includes(period)) db.meta.periods.push(period);
  db.meta.currentPeriod = period;
  save();
  res.json({ created, period, periodLabel: cycleName || periodLabel(period), skipped: errors.length, errors });
});

app.post("/api/invoices/:id/remind", (req, res) => {
  const inv = invoiceById(req.params.id);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });
  inv.reminders = (inv.reminders || 0) + 1;
  inv.lastReminder = new Date().toISOString();
  save();
  res.json({ ok: true, reminders: inv.reminders });
});

app.post("/api/invoices/:id/pay", (req, res) => {
  const inv = invoiceById(req.params.id);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });
  if (inv.status === "Paid") return res.status(400).json({ error: "Invoice already settled" });
  const ownerId = scopedMemberId(req);
  if (ownerId && inv.memberId !== ownerId) {
    return res.status(403).json({ error: "You can only pay your own invoices" });
  }

  const method = req.body.method || "UPI";
  const date = req.body.date || new Date().toISOString().slice(0, 10);
  if (method === "Cash" && !req.body.receipt?.dataUrl) {
    return res.status(400).json({ error: "Upload the cash receipt to file against the bank" });
  }
  const payment = {
    id: `PAY-${String(db.payments.length + 1).padStart(4, "0")}`,
    invoiceId: inv.id,
    memberId: inv.memberId,
    amount: inv.amount,
    method,
    date,
    reference: `${method === "UPI" ? "UPI" : method === "Cash" ? "RCPT" : "TXN"}${Math.floor(100000 + Math.random() * 900000)}`,
    status: "Success",
  };
  db.payments.push(payment);
  inv.status = "Paid";
  inv.paidOn = date;
  db.reconciliations.push({
    id: `REC-${String(db.reconciliations.length + 1).padStart(4, "0")}`,
    paymentId: payment.id,
    invoiceId: inv.id,
    memberId: inv.memberId,
    amount: inv.amount,
    method,
    date,
    bankReference: `HDFC/${date.replace(/-/g, "").slice(0, 6)}/${Math.floor(10000 + Math.random() * 90000)}`,
    settledOn: date,
    status: method === "Cash" ? "Unmatched" : "Matched",
    variance: 0,
  });
  issuePaymentReceipt(payment, req.body.receipt);
  save();
  res.json({ ok: true, payment: enrichPayment(payment) });
});

app.get("/api/payments", (req, res) => {
  const { method = "All", search = "" } = req.query;
  const memberId = scopedMemberId(req) || req.query.memberId || "";
  const q = search.toLowerCase();
  let list = db.payments
    .map(enrichPayment)
    .filter((p) => {
      const matchesMember = !memberId || p.memberId === memberId;
      const matchesMethod = method === "All" || p.method === method;
      const matchesSearch =
        !q ||
        p.id.toLowerCase().includes(q) ||
        p.memberName.toLowerCase().includes(q) ||
        p.unit.toLowerCase().includes(q) ||
        p.reference.toLowerCase().includes(q);
      return matchesMember && matchesMethod && matchesSearch;
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  const byMethod = ["UPI", "Net Banking", "Credit Card", "Cash"].map((m) => {
    const subset = list.filter((p) => p.method === m);
    return { method: m, count: subset.length, amount: sum(subset, "amount") };
  });

  res.json({
    payments: list,
    total: list.length,
    totalAmount: sum(list, "amount"),
    byMethod,
  });
});

app.post("/api/payments", (req, res) => {
  const { invoiceId, method, date, reference } = req.body;
  const inv = invoiceById(invoiceId);
  if (!inv) return res.status(404).json({ error: "Invoice not found" });
  if (inv.status === "Paid") return res.status(400).json({ error: "Invoice already settled" });
  const ownerId = scopedMemberId(req);
  if (ownerId && inv.memberId !== ownerId) {
    return res.status(403).json({ error: "You can only pay your own invoices" });
  }
  if ((method || "UPI") === "Cash" && !req.body.receipt?.dataUrl) {
    return res.status(400).json({ error: "Upload the cash receipt to file against the bank" });
  }

  const payment = {
    id: `PAY-${String(db.payments.length + 1).padStart(4, "0")}`,
    invoiceId,
    memberId: inv.memberId,
    amount: inv.amount,
    method: method || "UPI",
    date: date || new Date().toISOString().slice(0, 10),
    reference: reference || `TXN${Math.floor(100000 + Math.random() * 900000)}`,
    status: "Success",
  };
  db.payments.push(payment);
  inv.status = "Paid";
  inv.paidOn = payment.date;
  db.reconciliations.push({
    id: `REC-${String(db.reconciliations.length + 1).padStart(4, "0")}`,
    paymentId: payment.id,
    invoiceId,
    memberId: inv.memberId,
    amount: inv.amount,
    method: payment.method,
    date: payment.date,
    bankReference: `HDFC/${payment.date.replace(/-/g, "").slice(0, 6)}/${Math.floor(10000 + Math.random() * 90000)}`,
    settledOn: payment.date,
    status: payment.method === "Cash" ? "Unmatched" : "Matched",
    variance: 0,
  });
  issuePaymentReceipt(payment, req.body.receipt);
  save();
  res.json({ ok: true, payment: enrichPayment(payment) });
});

app.get("/api/payments/:id/receipt", (req, res) => {
  const payment = db.payments.find((p) => p.id === req.params.id);
  if (!payment) return res.status(404).json({ error: "Payment not found" });
  const ownerId = scopedMemberId(req);
  if (ownerId && payment.memberId !== ownerId) {
    return res.status(403).json({ error: "You can only download your own receipts" });
  }
  ensurePaymentReceipt(payment);
  if (!payment.receiptUrl) return res.status(404).json({ error: "No receipt issued" });
  const filePath = path.join(__dirname, "uploads", path.basename(payment.receiptUrl));
  if (!fs.existsSync(filePath)) return res.status(404).json({ error: "Receipt file missing" });
  res.setHeader("Content-Type", "application/pdf");
  res.setHeader(
    "Content-Disposition",
    `attachment; filename="${safeHeaderFilename(payment.receiptName || `${payment.id}-cash-receipt.pdf`, `${payment.id}-cash-receipt.pdf`)}"`
  );
  res.sendFile(filePath);
});

app.get("/api/reconciliation", (req, res) => {
  const { status = "All", search = "" } = req.query;
  const q = search.toLowerCase();
  const list = db.reconciliations
    .map(enrichRecon)
    .filter((r) => {
      const matchesStatus = status === "All" || r.status === status;
      const matchesSearch =
        !q ||
        r.memberName.toLowerCase().includes(q) ||
        r.unit.toLowerCase().includes(q) ||
        r.bankReference.toLowerCase().includes(q) ||
        r.id.toLowerCase().includes(q);
      return matchesStatus && matchesSearch;
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));

  res.json({
    entries: list,
    summary: {
      total: list.length,
      matched: list.filter((r) => r.status === "Matched").length,
      unmatched: list.filter((r) => r.status === "Unmatched").length,
      matchedValue: sum(list.filter((r) => r.status === "Matched"), "amount"),
      unmatchedValue: sum(list.filter((r) => r.status === "Unmatched"), "amount"),
      variance: sum(list, "variance"),
    },
  });
});

app.post("/api/reconciliation/auto-match", (req, res) => {
  const pending = db.reconciliations.filter(
    (r) => r.status === "Unmatched" && r.method !== "Cash" && !r.variance
  );
  pending.forEach((r) => {
    r.status = "Matched";
    r.matchedAt = new Date().toISOString();
  });
  save();
  res.json({ matched: pending.length });
});

app.post("/api/reconciliation/:id/toggle", (req, res) => {
  const entry = db.reconciliations.find((r) => r.id === req.params.id);
  if (!entry) return res.status(404).json({ error: "Entry not found" });
  entry.status = entry.status === "Matched" ? "Unmatched" : "Matched";
  entry.matchedAt = entry.status === "Matched" ? new Date().toISOString() : null;
  save();
  res.json(entry);
});

app.get("/api/reports", (req, res) => {
  const months = db.meta.periods.map((p) => {
    const invs = db.invoices.filter((i) => i.period === p);
    const billed = sum(invs, "amount");
    const collected = sum(invs.filter((i) => i.status === "Paid"), "amount");
    return {
      period: p,
      label: periodLabel(p),
      billed,
      collected,
      outstanding: billed - collected,
      rate: billed ? Math.round((collected / billed) * 100) : 0,
      invoices: invs.length,
      paidInvoices: invs.filter((i) => i.status === "Paid").length,
    };
  });

  const expenses = db.expenses;
  const totalExpenses = sum(expenses, "amount");
  const totalCollected = sum(db.payments, "amount");
  const totalBilled = sum(db.invoices, "amount");
  const totalOutstanding = totalBilled - totalCollected;

  const blockStats = ["A", "B", "C", "D"].map((block) => {
    const invs = db.invoices.filter((i) => memberById(i.memberId)?.block === block);
    const billed = sum(invs, "amount");
    const collected = sum(invs.filter((i) => i.status === "Paid"), "amount");
    return {
      block,
      units: db.members.filter((m) => m.block === block).length,
      billed,
      collected,
      outstanding: billed - collected,
      rate: billed ? Math.round((collected / billed) * 100) : 0,
    };
  });

  res.json({
    society: db.society,
    months,
    expenses,
    totalExpenses,
    totalCollected,
    totalBilled,
    totalOutstanding,
    surplus: totalCollected - totalExpenses,
    blockStats,
    generatedAt: new Date().toISOString(),
  });
});


const today = () => new Date().toISOString().slice(0, 10);
const nowTime = () => new Date().toTimeString().slice(0, 5);

function complaintSummary(list) {
  const resolved = list.filter((c) => c.status === "Resolved");
  const rated = resolved.filter((c) => c.rating);
  return {
    total: list.length,
    open: list.filter((c) => c.status === "Open").length,
    inProgress: list.filter((c) => c.status === "In Progress").length,
    escalated: list.filter((c) => c.status === "Escalated").length,
    resolved: resolved.length,
    urgent: list.filter((c) => c.priority === "Urgent" && c.status !== "Resolved").length,
    avgRating: rated.length ? Number((rated.reduce((s, c) => s + c.rating, 0) / rated.length).toFixed(1)) : null,
  };
}

app.get("/api/meta", (req, res) => {
  res.json({
    society: db.society,
    userRoles: db.userRoles,
    periods: db.meta.periods,
    currentPeriod: db.meta.currentPeriod,
  });
});

app.get("/api/complaints", (req, res) => {
  const { status = "All", priority = "All", search = "", memberId = "", assignedTo = "" } = req.query;
  const q = search.toLowerCase();
  const list = db.complaints
    .filter((c) => {
      const matchStatus =
        status === "All" ||
        (status === "Open" ? c.status !== "Resolved" : c.status === status);
      const matchPriority = priority === "All" || c.priority === priority;
      const matchMember = !memberId || c.memberId === memberId;
      const matchAssignee = !assignedTo || c.assignedTo === assignedTo;
      const matchSearch =
        !q ||
        c.title.toLowerCase().includes(q) ||
        c.id.toLowerCase().includes(q) ||
        c.memberName.toLowerCase().includes(q) ||
        c.unit.toLowerCase().includes(q);
      return matchStatus && matchPriority && matchMember && matchAssignee && matchSearch;
    })
    .sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0));

  res.json({ complaints: list, summary: complaintSummary(list) });
});

app.post("/api/complaints", (req, res) => {
  const { memberId, category, title, description, priority, photos } = req.body;
  const member = memberById(memberId);
  if (!member) return res.status(400).json({ error: "A valid member is required" });
  if (!title) return res.status(400).json({ error: "Complaint title is required" });
  let savedPhotos = [];
  try {
    savedPhotos = storage.saveUploads({
      files: photos,
      category: "complaints",
      allowed: storage.IMAGE_MIMES,
      maxBytes: 5 * 1024 * 1024,
      label: "Photo",
      limit: 4,
    });
  } catch (err) {
    return res.status(err.status || 400).json({ error: err.message });
  }
  const due = new Date();
  due.setDate(due.getDate() + (priority === "Urgent" ? 1 : priority === "High" ? 3 : 5));
  const complaint = {
    id: nextSequentialId(db.complaints, "CMP", 2001),
    memberId,
    unit: member.unit,
    memberName: member.name,
    category: category || "Other",
    title,
    description: description || "",
    priority: priority || "Medium",
    status: "Open",
    assignedTo: null,
    createdAt: today(),
    dueDate: due.toISOString().slice(0, 10),
    resolvedAt: null,
    rating: null,
    updatedAt: today(),
    comments: 0,
    photos: savedPhotos.map((p) => ({ name: p.name, url: p.url, type: p.mime, size: p.bytes })),
  };
  db.complaints.push(complaint);
  save();
  res.status(201).json(complaint);
});

app.patch("/api/complaints/:id", (req, res) => {
  const complaint = db.complaints.find((c) => c.id === req.params.id);
  if (!complaint) return res.status(404).json({ error: "Complaint not found" });
  const { status, assignedTo, rating } = req.body;
  if (status) {
    complaint.status = status;
    complaint.updatedAt = today();
    if (status === "Resolved") complaint.resolvedAt = today();
    if (status !== "Resolved") complaint.resolvedAt = null;
    if (status === "In Progress" && !complaint.assignedTo) complaint.assignedTo = "Ramesh Pawar";
  }
  if (assignedTo !== undefined) complaint.assignedTo = assignedTo || null;
  if (rating !== undefined) complaint.rating = Number(rating);
  save();
  res.json(complaint);
});

app.delete("/api/complaints/:id", (req, res) => {
  const idx = db.complaints.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Complaint not found" });
  const [removed] = db.complaints.splice(idx, 1);
  if (Array.isArray(removed.photos)) storage.deleteUploads(removed.photos);
  save();
  res.json({ ok: true, removed });
});

app.get("/api/notices", (req, res) => {
  const { category = "All", search = "" } = req.query;
  const q = search.toLowerCase();
  const notices = db.notices
    .filter((n) => {
      const matchCategory = category === "All" || n.category === category;
      const matchSearch = !q || n.title.toLowerCase().includes(q) || n.body.toLowerCase().includes(q);
      return matchCategory && matchSearch;
    })
    .sort((a, b) => (Number(b.pinned) - Number(a.pinned)) || (a.date < b.date ? 1 : -1));
  res.json({ notices, categories: ["All", "Maintenance", "Meeting", "Event", "Emergency", "General"] });
});

app.post("/api/notices", (req, res) => {
  const { title, body, category, audience, pinned, attachment, attachmentFile } = req.body;
  if (!title || !body) return res.status(400).json({ error: "Title and message are required" });
  let savedAttachment = null;
  if (attachmentFile) {
    try {
      savedAttachment = storage.saveUpload({
        file: attachmentFile,
        category: "notices",
        allowed: storage.DEFAULT_ALLOWED,
        maxBytes: 10 * 1024 * 1024,
        label: "Attachment",
      });
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message });
    }
  }
  const notice = {
    id: nextSequentialId(db.notices, "NTC", 1001),
    title,
    body,
    category: category || "General",
    audience: audience || "All residents",
    publishedBy: "Aarav Sharma",
    date: today(),
    pinned: Boolean(pinned),
    readCount: 0,
    totalMembers: db.members.length,
    attachment: savedAttachment ? savedAttachment.name : (attachment || null),
    attachmentUrl: savedAttachment ? savedAttachment.url : null,
    attachmentType: savedAttachment ? savedAttachment.mime : null,
    attachmentSize: savedAttachment ? savedAttachment.bytes : 0,
  };
  db.notices.unshift(notice);
  save();
  res.status(201).json(notice);
});

app.delete("/api/notices/:id", (req, res) => {
  const index = db.notices.findIndex((n) => n.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Notice not found" });
  const [removed] = db.notices.splice(index, 1);
  if (removed.attachmentUrl) storage.deleteUpload(removed.attachmentUrl);
  save();
  res.json({ ok: true, id: removed.id });
});

app.get("/api/visitors", (req, res) => {
  const { status = "All", search = "" } = req.query;
  const q = search.toLowerCase();
  const visitors = db.visitors
    .filter((v) => {
      const matchStatus = status === "All" || v.status === status;
      const matchSearch =
        !q ||
        v.name.toLowerCase().includes(q) ||
        v.unit.toLowerCase().includes(q) ||
        v.id.toLowerCase().includes(q) ||
        (v.vehicle || "").toLowerCase().includes(q);
      return matchStatus && matchSearch;
    })
    .sort((a, b) => ((a.entryAt || "") < (b.entryAt || "") ? 1 : -1));
  res.json({
    visitors,
    summary: {
      today: visitors.length,
      inside: db.visitors.filter((v) => v.status === "Inside").length,
      expected: db.visitors.filter((v) => v.status === "Expected").length,
      exited: db.visitors.filter((v) => v.status === "Exited").length,
      vehicles: db.visitors.filter((v) => v.vehicle).length,
      deliveries: db.visitors.filter((v) => v.purpose === "Delivery").length,
    },
  });
});

app.post("/api/visitors", (req, res) => {
  const { name, unit, purpose, phone, vehicle, expected } = req.body;
  if (!name || !unit) return res.status(400).json({ error: "Visitor name and unit are required" });
  const visitor = {
    id: nextSequentialId(db.visitors, "VIS", 3001),
    name,
    unit,
    purpose: purpose || "Guest",
    phone: phone || "",
    vehicle: vehicle || null,
    entryAt: expected ? null : nowTime(),
    exitAt: null,
    status: expected ? "Expected" : "Inside",
    approvedBy: "Aarav Sharma",
    date: today(),
    gate: "Main gate",
  };
  db.visitors.push(visitor);
  save();
  res.status(201).json(visitor);
});

app.patch("/api/visitors/:id", (req, res) => {
  const visitor = db.visitors.find((v) => v.id === req.params.id);
  if (!visitor) return res.status(404).json({ error: "Visitor not found" });
  const { action } = req.body;
  if (action === "entry" || action === "exit") {
    if (action === "entry") {
      visitor.status = "Inside";
      visitor.entryAt = nowTime();
      visitor.exitAt = null;
    } else {
      visitor.status = "Exited";
      visitor.exitAt = nowTime();
    }
  }
  if (req.body.status) visitor.status = req.body.status;
  save();
  res.json(visitor);
});

function bookingSummary(bookings) {
  return {
    total: bookings.length,
    confirmed: bookings.filter((b) => b.status === "Confirmed").length,
    pending: bookings.filter((b) => b.status === "Pending").length,
    revenue: bookings.filter((b) => b.status !== "Cancelled").reduce((s, b) => s + b.amount, 0),
  };
}

app.get("/api/amenities", (req, res) => {
  const bookings = [...db.bookings].sort((a, b) => (a.date < b.date ? -1 : 1));
  res.json({
    amenities: db.amenities.map((a) => ({
      ...a,
      bookings: bookings.filter((b) => b.amenityId === a.id && b.status !== "Cancelled").length,
      upcoming: bookings.filter((b) => b.amenityId === a.id && b.status === "Confirmed" && b.date >= today()).length,
    })),
    bookings,
    summary: bookingSummary(bookings),
  });
});

app.post("/api/bookings", (req, res) => {
  const { amenityId, memberId, date, slot, guests } = req.body;
  const amenity = db.amenities.find((a) => a.id === amenityId);
  const member = memberById(memberId);
  if (!amenity) return res.status(400).json({ error: "Select an amenity" });
  if (!member) return res.status(400).json({ error: "Select a resident" });
  if (!date || !slot) return res.status(400).json({ error: "Choose a date and time slot" });
  if (amenity.status !== "Available") return res.status(400).json({ error: `${amenity.name} is not available for booking` });
  const clash = db.bookings.find(
    (b) => b.amenityId === amenityId && b.date === date && b.slot === slot && b.status !== "Cancelled"
  );
  if (clash) return res.status(409).json({ error: "That slot is already booked. Pick another time." });
  const booking = {
    id: `BKG-${4001 + db.bookings.length}`,
    amenityId,
    amenityName: amenity.name,
    memberId,
    memberName: member.name,
    unit: member.unit,
    date,
    slot,
    guests: Number(guests) || 1,
    amount: amenity.charge,
    status: amenity.charge > 0 ? "Pending" : "Confirmed",
    bookedOn: today(),
  };
  db.bookings.push(booking);
  save();
  res.status(201).json(booking);
});

app.patch("/api/bookings/:id", (req, res) => {
  const booking = db.bookings.find((b) => b.id === req.params.id);
  if (!booking) return res.status(404).json({ error: "Booking not found" });
  if (req.body.status) booking.status = req.body.status;
  save();
  res.json(booking);
});

app.get("/api/staff", (req, res) => {
  const avgAttendance = db.staff.length
    ? Math.round(db.staff.reduce((s, x) => s + x.attendance, 0) / db.staff.length)
    : 0;
  res.json({
    staff: db.staff,
    vendors: db.vendors,
    summary: {
      total: db.staff.length,
      onDuty: db.staff.filter((s) => s.status === "On duty").length,
      attendance: avgAttendance,
      payroll: db.staff.reduce((s, x) => s + x.salary, 0),
      vendors: db.vendors.length,
      pendingBills: db.vendors.filter((v) => v.pendingBills > 0).length,
      vendorDues: db.vendors.reduce((s, v) => s + v.amount, 0),
    },
  });
});

const DOC_DIR = path.join(__dirname, "uploads");
const MAX_DOC_BYTES = 10 * 1024 * 1024;
const DOC_TYPES = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
  "application/vnd.ms-excel": "xls",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": "xlsx",
  "image/jpeg": "jpg",
  "image/png": "png",
};
const COMMITTEE_ROLES = ["admin", "chairman", "accountant", "superadmin"];

function formatBytes(bytes) {
  const n = Number(bytes) || 0;
  if (n >= 1024 * 1024) return `${(n / (1024 * 1024)).toFixed(1)} MB`;
  if (n >= 1024) return `${Math.max(1, Math.round(n / 1024))} KB`;
  return `${n} B`;
}

function pdfSafe(text) {
  return String(text || "")
    .replace(/[^\x20-\x7E]/g, " ")
    .replace(/\\/g, "\\\\")
    .replace(/\(/g, "\\(")
    .replace(/\)/g, "\\)");
}

function makePdfBuffer(lines) {
  const content = [
    "BT",
    "/F1 16 Tf",
    "72 720 Td",
    "16 TL",
    ...lines.map((line, i) => (i === 0 ? `(${pdfSafe(line)}) Tj` : `T* (${pdfSafe(line)}) Tj`)),
    "ET",
  ].join("\n");
  const objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    `<< /Length ${Buffer.byteLength(content)} >>\nstream\n${content}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
  ];
  let pdf = "%PDF-1.4\n";
  const offsets = [0];
  objs.forEach((body, i) => {
    offsets.push(Buffer.byteLength(pdf));
    pdf += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(pdf);
  pdf += `xref\n0 ${objs.length + 1}\n0000000000 65535 f \n`;
  offsets.slice(1).forEach((off) => {
    pdf += `${String(off).padStart(10, "0")} 00000 n \n`;
  });
  pdf += `trailer<< /Size ${objs.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return Buffer.from(pdf);
}

function docFilePath(doc) {
  if (!doc?.url) return null;
  try {
    return storage.resolveUpload(doc.url);
  } catch {
    return null;
  }
}

function downloadName(doc) {
  const raw = doc.fileName || `${doc.name}.${doc.type || "pdf"}`;
  return safeHeaderFilename(raw, `${doc.id || "document"}.${doc.type || "pdf"}`);
}

function canAccessDocument(req, doc) {
  const roleKey = String(req.get("X-Role") || "admin").toLowerCase();
  if (doc.access === "All members") return true;
  if (doc.access === "Admin only") return roleKey === "admin" || roleKey === "superadmin";
  return COMMITTEE_ROLES.includes(roleKey);
}

function saveDocumentFile(file) {
  if (!file) {
    const error = new Error("Choose a file to upload");
    error.status = 400;
    throw error;
  }
  const stored = storage.saveUpload({
    file,
    category: "documents",
    allowed: Object.keys(DOC_TYPES),
    maxBytes: MAX_DOC_BYTES,
    label: "File",
  });
  return {
    fileName: stored.name,
    type: stored.type,
    mime: stored.mime,
    size: stored.size,
    bytes: stored.bytes,
    url: stored.url,
  };
}

function ensureSeedDocumentFiles() {
  if (!Array.isArray(db.documents)) return;
  const seedDir = path.join(storage.UPLOAD_ROOT, "documents");
  fs.mkdirSync(seedDir, { recursive: true });
  let changed = false;
  db.documents = db.documents.map((doc) => {
    const existing = docFilePath(doc);
    if (existing && fs.existsSync(existing)) return doc;
    const isSheet = doc.type === "xlsx" || doc.type === "xls";
    const buffer = isSheet
      ? Buffer.from(`Document,Category,Access\n"${String(doc.name).replace(/"/g, '""')}",${doc.category},${doc.access}\n`)
      : makePdfBuffer([
          doc.name,
          `Category: ${doc.category}`,
          `Access: ${doc.access}`,
          "Deep-Kiran Society, Kopari colony, Thane-E",
        ]);
    const ext = isSheet ? "xlsx" : "pdf";
    const fileName = `${doc.id}-${String(doc.name).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 40)}.${ext}`;
    fs.writeFileSync(path.join(seedDir, fileName), buffer);
    changed = true;
    return {
      ...doc,
      type: ext,
      mime: isSheet
        ? "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        : "application/pdf",
      fileName: `${doc.name}.${ext}`,
      size: formatBytes(buffer.length),
      bytes: buffer.length,
      url: `/uploads/documents/${fileName}`,
    };
  });
  if (changed) save();
}

ensureSeedDocumentFiles();

app.get("/api/documents", (req, res) => {
  const { category = "All", search = "" } = req.query;
  const q = search.toLowerCase();
  const documents = db.documents.filter((d) => {
    const matchCategory = category === "All" || d.category === category;
    const matchSearch = !q || d.name.toLowerCase().includes(q) || d.uploadedBy.toLowerCase().includes(q);
    return matchCategory && matchSearch;
  });
  res.json({ documents, categories: ["All", ...new Set(db.documents.map((d) => d.category))] });
});

app.get("/api/documents/:id/download", (req, res) => {
  const doc = db.documents.find((d) => d.id === req.params.id);
  if (!doc) return res.status(404).json({ error: "Document not found" });
  if (!canAccessDocument(req, doc)) {
    return res.status(403).json({ error: "You do not have access to this document" });
  }
  const filePath = docFilePath(doc);
  if (!filePath || !fs.existsSync(filePath)) {
    return res.status(404).json({ error: "File is not available for download" });
  }
  if (Array.isArray(db.auditLogs)) {
    const [actor, roleLabel] = AUDIT_ACTORS[req.get("X-Role")] || ["Console user", "Signed-in user"];
    db.auditLogs.unshift({
      id: `AUD-${Date.now()}`,
      at: new Date().toISOString(),
      actor,
      role: roleLabel,
      action: "Document downloaded",
      entity: doc.id,
      detail: doc.name,
      ip: (req.ip || "127.0.0.1").replace("::ffff:", ""),
    });
    if (db.auditLogs.length > 300) db.auditLogs.length = 300;
    save();
  }
  if (req.query.preview === "1") {
    return res.sendFile(filePath, {
      headers: {
        "Content-Type": doc.mime || "application/octet-stream",
        "Content-Disposition": `inline; filename="${downloadName(doc)}"`,
      },
    });
  }
  return res.download(filePath, downloadName(doc));
});

app.post("/api/documents", (req, res) => {
  const { name, category, access, file } = req.body;
  if (!name) return res.status(400).json({ error: "Document name is required" });
  try {
    const stored = saveDocumentFile(file);
    const [actor] = AUDIT_ACTORS[req.get("X-Role")] || ["Aarav Sharma"];
    const doc = {
      id: `DOC-${Date.now()}`,
      name,
      category: category || "General",
      size: stored.size,
      bytes: stored.bytes,
      updatedAt: today(),
      access: access || "Committee",
      uploadedBy: actor,
      type: stored.type,
      mime: stored.mime,
      fileName: stored.fileName,
      url: stored.url,
    };
    db.documents.unshift(doc);
    save();
    res.status(201).json(doc);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Upload failed" });
  }
});

function removeStoredFile(doc) {
  if (doc?.url) storage.deleteUpload(doc.url);
}

app.patch("/api/documents/:id", (req, res) => {
  const doc = db.documents.find((d) => d.id === req.params.id);
  if (!doc) return res.status(404).json({ error: "Document not found" });
  const { name, category, access, file } = req.body;
  if (name !== undefined && !String(name).trim()) {
    return res.status(400).json({ error: "Document name is required" });
  }
  try {
    if (file) {
      const stored = saveDocumentFile(file);
      removeStoredFile(doc);
      doc.size = stored.size;
      doc.bytes = stored.bytes;
      doc.type = stored.type;
      doc.mime = stored.mime;
      doc.fileName = stored.fileName;
      doc.url = stored.url;
    }
    if (name !== undefined) doc.name = String(name).trim();
    if (category) doc.category = category;
    if (access) doc.access = access;
    doc.updatedAt = today();
    save();
    res.json(doc);
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Update failed" });
  }
});

app.delete("/api/documents/:id", (req, res) => {
  const index = db.documents.findIndex((d) => d.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Document not found" });
  const [removed] = db.documents.splice(index, 1);
  removeStoredFile(removed);
  save();
  res.json({ ok: true, id: removed.id });
});

app.get("/api/meetings", (req, res) => {
  res.json({
    meetings: db.meetings,
    events: db.meetings.filter((m) => m.type === "Event"),
    upcoming: db.meetings.filter((m) => m.status === "Scheduled").length,
  });
});

app.post("/api/meetings", (req, res) => {
  const { title, type, date, time, venue, agenda } = req.body;
  if (!title || !date) return res.status(400).json({ error: "Meeting title and date are required" });
  const meeting = {
    id: `MTG-${db.meetings.length + 1}`,
    title,
    type: type || "Committee",
    date,
    time: time || "10:00 am",
    venue: venue || "Community Hall",
    status: "Scheduled",
    attendance: 0,
    totalMembers: db.members.length,
    agenda: agenda || "Agenda to be circulated by the secretary.",
    minutes: null,
  };
  db.meetings.push(meeting);
  save();
  res.status(201).json(meeting);
});

app.patch("/api/meetings/:id", (req, res) => {
  const meeting = db.meetings.find((m) => m.id === req.params.id);
  if (!meeting) return res.status(404).json({ error: "Meeting not found" });
  const { title, type, date, time, venue, agenda, status, attendance, minutes } = req.body;
  if (title !== undefined && !String(title).trim()) {
    return res.status(400).json({ error: "Meeting title is required" });
  }
  if (date !== undefined && !date) {
    return res.status(400).json({ error: "Meeting date is required" });
  }
  if (title !== undefined) meeting.title = String(title).trim();
  if (type) meeting.type = type;
  if (date) meeting.date = date;
  if (time) meeting.time = time;
  if (venue) meeting.venue = venue;
  if (agenda !== undefined) meeting.agenda = agenda || "Agenda to be circulated by the secretary.";
  if (status === "Scheduled" || status === "Completed") meeting.status = status;
  if (attendance !== undefined) {
    const n = Number(attendance);
    if (Number.isFinite(n) && n >= 0) meeting.attendance = Math.min(n, meeting.totalMembers || n);
  }
  if (minutes !== undefined) meeting.minutes = minutes || null;
  save();
  res.json(meeting);
});

app.delete("/api/meetings/:id", (req, res) => {
  const index = db.meetings.findIndex((m) => m.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Meeting not found" });
  const [removed] = db.meetings.splice(index, 1);
  save();
  res.json({ ok: true, id: removed.id });
});

app.get("/api/settings", (req, res) => {
  res.json({
    ...db.settings,
    society: {
      ...db.settings.society,
      units: db.society?.units || db.members?.length || 56,
    },
  });
});

app.put("/api/settings", (req, res) => {
  const { society, billing, payments, notifications } = req.body;
  db.settings = {
    society: { ...db.settings.society, ...(society || {}) },
    billing: { ...db.settings.billing, ...(billing || {}) },
    payments: { ...db.settings.payments, ...(payments || {}) },
    notifications: { ...db.settings.notifications, ...(notifications || {}) },
  };
  if (society?.name) db.society.name = society.name;
  if (society?.address) db.society.address = society.address;
  save();
  res.json(db.settings);
});

const CHARGE_TYPES = ["Fixed amount", "Per unit", "Per member", "Percentage"];
const BILLING_FORMULAS = [
  "Standard calculate (none)",
  "Round to nearest ₹10",
  "Round to nearest ₹50",
  "Round up to whole rupee",
  "Apply GST 18%",
];

const billingComponents = () => {
  if (!Array.isArray(db.settings.billing.components)) db.settings.billing.components = [];
  return db.settings.billing.components;
};

const componentSummary = (list) => ({
  total: list.length,
  active: list.filter((c) => c.active !== false).length,
  fixedTotal: list.filter((c) => c.active !== false).reduce((sum, c) => sum + (Number(c.amount) || 0), 0),
  types: [...new Set(list.map((c) => c.chargeType))],
});

app.get("/api/billing-components", (req, res) => {
  const list = billingComponents();
  res.json({ components: list, summary: componentSummary(list), chargeTypes: CHARGE_TYPES, formulas: BILLING_FORMULAS });
});

app.post("/api/billing-components", (req, res) => {
  const { name, chargeType, formula, amount } = req.body || {};
  const cleanName = String(name || "").trim();
  if (cleanName.length < 2) return res.status(400).json({ error: "Component name must be at least 2 characters" });
  const list = billingComponents();
  if (list.some((c) => c.name.toLowerCase() === cleanName.toLowerCase())) {
    return res.status(400).json({ error: "A component with this name already exists" });
  }
  if (!CHARGE_TYPES.includes(chargeType)) return res.status(400).json({ error: "Invalid charge type" });
  const value = Number(amount);
  if (!Number.isFinite(value) || value < 0) return res.status(400).json({ error: "Amount must be zero or more" });
  const next = list.reduce((max, c) => Math.max(max, Number(String(c.id).replace("BC-", "")) || 0), 0) + 1;
  const component = {
    id: `BC-${next}`,
    name: cleanName,
    chargeType,
    formula: BILLING_FORMULAS.includes(formula) ? formula : BILLING_FORMULAS[0],
    amount: value,
    active: true,
  };
  list.push(component);
  save();
  res.status(201).json({ component, summary: componentSummary(list) });
});

app.patch("/api/billing-components/:id", (req, res) => {
  const list = billingComponents();
  const component = list.find((c) => c.id === req.params.id);
  if (!component) return res.status(404).json({ error: "Component not found" });
  const { name, chargeType, formula, amount, active } = req.body || {};
  if (name !== undefined) {
    const cleanName = String(name).trim();
    if (cleanName.length < 2) return res.status(400).json({ error: "Component name must be at least 2 characters" });
    if (list.some((c) => c.id !== component.id && c.name.toLowerCase() === cleanName.toLowerCase())) {
      return res.status(400).json({ error: "A component with this name already exists" });
    }
    component.name = cleanName;
  }
  if (chargeType !== undefined) {
    if (!CHARGE_TYPES.includes(chargeType)) return res.status(400).json({ error: "Invalid charge type" });
    component.chargeType = chargeType;
  }
  if (formula !== undefined && BILLING_FORMULAS.includes(formula)) component.formula = formula;
  if (amount !== undefined) {
    const value = Number(amount);
    if (!Number.isFinite(value) || value < 0) return res.status(400).json({ error: "Amount must be zero or more" });
    component.amount = value;
  }
  if (active !== undefined) component.active = Boolean(active);
  save();
  res.json({ component, summary: componentSummary(list) });
});

app.delete("/api/billing-components/:id", (req, res) => {
  const list = billingComponents();
  const idx = list.findIndex((c) => c.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Component not found" });
  const [removed] = list.splice(idx, 1);
  save();
  res.json({ removed, summary: componentSummary(list) });
});

app.get("/api/portal/:memberId", (req, res) => {
  const member = memberById(req.params.memberId);
  if (!member) return res.status(404).json({ error: "Member not found" });
  const invoices = db.invoices
    .filter((i) => i.memberId === member.id)
    .map(enrichInvoice)
    .sort((a, b) => (a.period < b.period ? 1 : -1));
  const payments = db.payments.filter((p) => p.memberId === member.id).map(enrichPayment);
  const complaints = db.complaints.filter((c) => c.memberId === member.id);
  const bookings = db.bookings.filter((b) => b.memberId === member.id);
  res.json({
    member,
    invoices,
    payments,
    complaints,
    bookings,
    outstanding: sum(invoices.filter((i) => i.status !== "Paid"), "amount"),
    currentInvoice: invoices.find((i) => i.period === db.meta.currentPeriod) || null,
    notices: db.notices.slice(0, 4),
    amenities: db.amenities,
  });
});

app.get("/api/platform", (req, res) => {
  const societies = db.societies;
  res.json({
    societies,
    summary: {
      societies: societies.length,
      active: societies.filter((s) => s.status === "Active").length,
      units: societies.reduce((s, x) => s + x.units, 0),
      residents: societies.reduce((s, x) => s + x.residents, 0),
      mrr: societies.reduce((s, x) => s + x.mrr, 0),
      avgCollection: Math.round(societies.reduce((s, x) => s + x.collectionRate, 0) / societies.length),
    },
  });
});

function ensureLicenses() {
  if (!db.licenses) {
    db.licenses = {
      domain: "deepkiran.in",
      core: { connected: false, type: "Unknown", purchaseCode: "", adminEmail: "", status: "Disconnected" },
      addons: [],
    };
  }
  return db.licenses;
}

function maskCode(code) {
  const value = String(code || "");
  if (!value) return "";
  if (value.length <= 8) return "•".repeat(value.length);
  return `${"•".repeat(Math.max(8, value.length - 4))}${value.slice(-4)}`;
}

function licenseView() {
  const licenses = ensureLicenses();
  return {
    domain: licenses.domain,
    core: {
      ...licenses.core,
      purchaseCodeMasked: licenses.core.purchaseCode ? maskCode(licenses.core.purchaseCode) : "••••••••••",
      hasCode: Boolean(licenses.core.purchaseCode),
    },
    addons: licenses.addons.map((addon) => ({
      ...addon,
      keyMasked: addon.key ? maskCode(addon.key) : "",
      hasKey: Boolean(addon.key),
    })),
  };
}

function looksLikeCode(value) {
  return /^[A-Za-z0-9-]{8,}$/.test(String(value || "").trim());
}

app.get("/api/licenses", (req, res) => {
  res.json(licenseView());
});

app.post("/api/licenses/connect", (req, res) => {
  const licenses = ensureLicenses();
  const { purchaseCode, adminEmail } = req.body || {};
  const code = String(purchaseCode || "").trim();
  const email = String(adminEmail || "").trim().toLowerCase();
  if (!looksLikeCode(code)) return res.status(400).json({ error: "Enter a valid purchase code" });
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return res.status(400).json({ error: "Enter a valid admin email" });
  licenses.core = {
    connected: true,
    type: code.toLowerCase().includes("multi") ? "Multi-domain" : "Regular",
    purchaseCode: code,
    adminEmail: email,
    status: "Connected",
  };
  save();
  res.json(licenseView());
});

app.post("/api/licenses/disconnect", (req, res) => {
  const licenses = ensureLicenses();
  licenses.core = {
    connected: false,
    type: "Unknown",
    purchaseCode: "",
    adminEmail: licenses.core.adminEmail || "",
    status: "Disconnected",
  };
  save();
  res.json(licenseView());
});

app.post("/api/licenses/activate", (req, res) => {
  const licenses = ensureLicenses();
  const { purchaseCode, addonId } = req.body || {};
  const code = String(purchaseCode || "").trim();
  if (!looksLikeCode(code)) return res.status(400).json({ error: "Enter a valid purchase code" });
  const targets = addonId
    ? licenses.addons.filter((addon) => addon.id === addonId)
    : licenses.addons;
  if (!targets.length) return res.status(404).json({ error: "Addon not found" });
  const multi = /multi/i.test(code);
  targets.forEach((addon) => {
    addon.key = code;
    addon.status = "Active";
    addon.type = multi ? "Multi-domain" : addon.type || "Licensed";
    addon.domain = licenses.domain;
  });
  save();
  res.json(licenseView());
});

app.post("/api/licenses/addons/:id", (req, res) => {
  const licenses = ensureLicenses();
  const addon = licenses.addons.find((item) => item.id === req.params.id);
  if (!addon) return res.status(404).json({ error: "Addon not found" });
  const { purchaseCode } = req.body || {};
  const code = String(purchaseCode || "").trim();
  if (!looksLikeCode(code)) return res.status(400).json({ error: "Enter a valid purchase code" });
  addon.key = code;
  addon.status = "Active";
  addon.type = /multi/i.test(code) ? "Multi-domain" : addon.type || "Licensed";
  addon.domain = licenses.domain;
  save();
  res.json(licenseView());
});

app.post("/api/licenses/addons/:id/deactivate", (req, res) => {
  const licenses = ensureLicenses();
  const addon = licenses.addons.find((item) => item.id === req.params.id);
  if (!addon) return res.status(404).json({ error: "Addon not found" });
  addon.status = "Inactive";
  save();
  res.json(licenseView());
});

const SOCIETY_PLANS = {
  Trial: { price: 0, users: "100 Users", storage: "5 GB Storage" },
  "White Label Plan": { price: 4500, users: "3 Users", storage: "5 GB Storage" },
  "Delygo smart": { price: 999, users: "100 Users", storage: "2 GB Storage" },
  "Basic Plan": { price: 0, users: "100 Users", storage: "5 GB Storage" },
  "Premium Plan": { price: 5000, users: "500 Users", storage: "50 GB Storage" },
  "Enterprise Plan": { price: 15000, users: "Unlimited Users", storage: "200 GB Storage" },
  Essential: { price: 4900, users: "Core billing", storage: "Notices" },
  Growth: { price: 14900, users: "Full finance", storage: "Resident app" },
  Enterprise: { price: 32900, users: "Multi-society", storage: "SSO" },
};

function addMonths(iso, months) {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  date.setMonth(date.getMonth() + months);
  return date.toISOString().slice(0, 10);
}

app.post("/api/societies", (req, res) => {
  const {
    name, registration, country = "India (IN)", city, state, pincode, address,
    status = "Pending", admin, adminPhone, adminPassword, gst, pan,
    supportPhone, supportEmail, plan, billingCycle = "Monthly", startDate, endDate,
    subscriptionStatus, units,
  } = req.body || {};
  if (!name || !city) return res.status(400).json({ error: "Society name and city are required" });
  if (!registration) return res.status(400).json({ error: "Registration number is required" });
  if (!state) return res.status(400).json({ error: "State is required" });
  if (!pincode) return res.status(400).json({ error: "Pincode is required" });
  if (!address) return res.status(400).json({ error: "Address is required" });
  if (!adminPhone) return res.status(400).json({ error: "Admin phone is required" });
  if (!adminPassword || String(adminPassword).length < 8) {
    return res.status(400).json({ error: "Admin password must be at least 8 characters" });
  }
  const planName = SOCIETY_PLANS[plan] ? plan : "Trial";
  const start = startDate || today();
  const months = billingCycle === "Yearly" ? 12 : billingCycle === "Quarterly" ? 3 : 1;
  const society = {
    id: `SOC-${Date.now()}`,
    name: String(name).trim(),
    registration: String(registration).trim(),
    country,
    city: String(city).trim(),
    state: String(state).trim(),
    pincode: String(pincode).trim(),
    address: String(address).trim(),
    units: Number(units) || 40,
    residents: 0,
    plan: planName,
    admin: admin || String(adminPhone).trim(),
    adminPhone: String(adminPhone).trim(),
    gst: String(gst || "").trim(),
    pan: String(pan || "").trim(),
    supportPhone: String(supportPhone || "").trim(),
    supportEmail: String(supportEmail || "").trim(),
    billingCycle,
    startDate: start,
    endDate: endDate || addMonths(start, months),
    status: subscriptionStatus || status || "Trial",
    mrr: SOCIETY_PLANS[planName]?.price || 0,
    collectionRate: 0,
    joined: today(),
  };
  db.societies.unshift(society);
  save();
  res.status(201).json(society);
});

const PLATFORM_ROLES = {
  admin: "Society Admin",
  chairman: "Chairman",
  accountant: "Accountant",
  manager: "Society Manager",
  security: "Security Staff",
  maintenance: "Maintenance Staff",
  super_admin: "Super Admin",
  resident: "Resident / Owner",
};

function ensurePlatformUsers() {
  if (!Array.isArray(db.platformUsers)) {
    const homeSociety = db.societies.find((s) => s.name === "Deep-Kiran Society") || db.societies[0];
    const societyId = homeSociety?.id || "SOC-1";
    const societyName = homeSociety?.name || "Deep-Kiran Society";
    db.platformUsers = [
      {
        id: "PU-ASSIU-1",
        name: "1111",
        email: "assiusystems@gmail.com",
        phone: "+91 01111111111",
        roleKey: "admin",
        role: "Society Admin",
        status: "Active",
        societyId: "SOC-ASSIU",
        societyName: "Assiu",
        directoryVisible: false,
        createdAt: "2026-11-01",
      },
      ...(db.users || []).map((user, index) => ({
        id: `PU-${index + 1}`,
        name: user.name,
        email: user.email,
        phone: user.phone,
        roleKey: user.roleKey,
        role: user.role,
        status: user.status,
        societyId: user.roleKey === "super_admin" ? "" : societyId,
        societyName: user.roleKey === "super_admin" ? "" : societyName,
        directoryVisible: user.roleKey !== "super_admin",
        createdAt: user.createdAt,
      })),
    ];
    save();
  }
  if (!db.societies.some((s) => s.id === "SOC-ASSIU")) {
    db.societies.push({
      id: "SOC-ASSIU",
      name: "Assiu",
      city: "Pune",
      units: 12,
      residents: 1,
      plan: "Trial",
      admin: "1111",
      status: "Active",
      mrr: 0,
      collectionRate: 0,
      joined: "2026-11-01",
    });
    save();
  }
  return db.platformUsers;
}

function platformUserView(user) {
  const { password, ...safe } = user;
  return { ...safe, passwordSet: Boolean(user.password) };
}

function societyOptions() {
  const names = new Map();
  (db.societies || []).forEach((s) => names.set(s.id, s.name));
  (db.platformUsers || []).forEach((u) => {
    if (u.societyId && u.societyName && !names.has(u.societyId)) names.set(u.societyId, u.societyName);
  });
  return [...names.entries()].map(([id, name]) => ({ id, name }));
}

app.get("/api/platform-users", (req, res) => {
  const users = ensurePlatformUsers();
  res.json({
    users: users.map(platformUserView),
    societies: societyOptions(),
    roles: Object.entries(PLATFORM_ROLES).map(([key, label]) => ({ key, label })),
  });
});

app.get("/api/platform-users/:id", (req, res) => {
  const users = ensurePlatformUsers();
  const user = users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: "User not found" });
  res.json(platformUserView(user));
});

app.post("/api/platform-users", (req, res) => {
  const users = ensurePlatformUsers();
  const {
    name, email = "", phone, roleKey, societyId = "",
    status = "Active", directoryVisible = true, password, confirmPassword,
  } = req.body || {};
  if (!name || !String(name).trim()) return res.status(400).json({ error: "Full name is required" });
  if (!phone || !String(phone).trim()) return res.status(400).json({ error: "Phone number is required" });
  if (!roleKey || !PLATFORM_ROLES[roleKey]) return res.status(400).json({ error: "Role is required" });
  if (!password || String(password).length < 8) {
    return res.status(400).json({ error: "Password must be at least 8 characters" });
  }
  if (password !== confirmPassword) return res.status(400).json({ error: "Passwords do not match" });
  const cleanEmail = String(email || "").trim();
  if (cleanEmail && users.some((u) => u.email && u.email.toLowerCase() === cleanEmail.toLowerCase())) {
    return res.status(409).json({ error: "A user with this email already exists" });
  }
  const society = (db.societies || []).find((s) => s.id === societyId);
  const user = {
    id: `PU-${Date.now()}`,
    name: String(name).trim(),
    email: cleanEmail,
    phone: String(phone).trim(),
    roleKey,
    role: PLATFORM_ROLES[roleKey],
    status: ["Active", "Inactive", "Suspended", "Invited"].includes(status) ? status : "Active",
    societyId: society ? society.id : "",
    societyName: society ? society.name : "",
    directoryVisible: Boolean(directoryVisible),
    password: String(password),
    createdAt: today(),
  };
  users.unshift(user);
  save();
  res.status(201).json(platformUserView(user));
});

app.patch("/api/platform-users/:id", (req, res) => {
  const users = ensurePlatformUsers();
  const user = users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: "User not found" });
  const {
    name, email, phone, roleKey, societyId, status, directoryVisible, password, confirmPassword,
  } = req.body || {};
  if (name !== undefined) {
    if (!String(name).trim()) return res.status(400).json({ error: "Full name is required" });
    user.name = String(name).trim();
  }
  if (email !== undefined) {
    const cleanEmail = String(email || "").trim();
    if (cleanEmail && users.some((u) => u.id !== user.id && u.email && u.email.toLowerCase() === cleanEmail.toLowerCase())) {
      return res.status(409).json({ error: "A user with this email already exists" });
    }
    user.email = cleanEmail;
  }
  if (phone !== undefined) {
    if (!String(phone).trim()) return res.status(400).json({ error: "Phone number is required" });
    user.phone = String(phone).trim();
  }
  if (roleKey !== undefined) {
    if (!PLATFORM_ROLES[roleKey]) return res.status(400).json({ error: "Role is required" });
    user.roleKey = roleKey;
    user.role = PLATFORM_ROLES[roleKey];
  }
  if (societyId !== undefined) {
    const society = (db.societies || []).find((s) => s.id === societyId);
    user.societyId = society ? society.id : "";
    user.societyName = society ? society.name : "";
  }
  if (status !== undefined && ["Active", "Inactive", "Suspended", "Invited"].includes(status)) {
    user.status = status;
  }
  if (directoryVisible !== undefined) user.directoryVisible = Boolean(directoryVisible);
  if (password) {
    if (String(password).length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });
    if (password !== confirmPassword) return res.status(400).json({ error: "Passwords do not match" });
    user.password = String(password);
  }
  save();
  res.json(platformUserView(user));
});

app.delete("/api/platform-users/:id", (req, res) => {
  const users = ensurePlatformUsers();
  const index = users.findIndex((u) => u.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: "User not found" });
  const [removed] = users.splice(index, 1);
  save();
  res.json({ removed: platformUserView(removed) });
});

const LOGO_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/svg+xml": "svg",
  "image/gif": "gif",
};
const MAX_LOGO_BYTES = 2 * 1024 * 1024;

function saveLogo(file, category = "misc") {
  if (!file) return null;
  const stored = storage.saveUpload({
    file,
    category,
    allowed: Object.keys(LOGO_TYPES),
    maxBytes: MAX_LOGO_BYTES,
    label: "Logo",
  });
  return { name: stored.name, type: stored.mime, size: stored.bytes, url: stored.url };
}

function initialsFrom(name = "") {
  return String(name)
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase()
    .slice(0, 2) || "?";
}

function ensureDeliveryCompanies() {
  if (!Array.isArray(db.deliveryCompanies)) {
    db.deliveryCompanies = [
      { id: "DC-1", name: "Swiggy", sortOrder: 0, active: true, logoUrl: "/uploads/swiggy.svg", createdAt: today() },
      { id: "DC-2", name: "Zomato", sortOrder: 1, active: true, logoUrl: "/uploads/zomato.svg", createdAt: today() },
      { id: "DC-3", name: "kjl", sortOrder: 1, active: false, logoUrl: "", createdAt: today() },
      { id: "DC-4", name: "Zepto", sortOrder: 2, active: true, logoUrl: "", createdAt: today() },
    ];
    save();
  }
  return db.deliveryCompanies;
}

function companyView(company) {
  return {
    ...company,
    initials: initialsFrom(company.name),
    logoUrl: company.logo?.url || company.logoUrl || "",
  };
}

app.get("/api/delivery-companies", (req, res) => {
  const companies = ensureDeliveryCompanies()
    .slice()
    .sort((a, b) => (a.sortOrder - b.sortOrder) || String(a.id).localeCompare(String(b.id)))
    .map(companyView);
  res.json({ companies });
});

app.post("/api/delivery-companies", (req, res) => {
  try {
    const companies = ensureDeliveryCompanies();
    const { name, sortOrder = 0, active = true, file } = req.body || {};
    if (!name || !String(name).trim()) return res.status(400).json({ error: "Company name is required" });
    const company = {
      id: `DC-${Date.now()}`,
      name: String(name).trim(),
      sortOrder: Number(sortOrder) || 0,
      active: Boolean(active),
      logo: file ? saveLogo(file) : null,
      createdAt: today(),
    };
    companies.push(company);
    save();
    res.status(201).json(companyView(company));
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
});

app.patch("/api/delivery-companies/:id", (req, res) => {
  try {
    const companies = ensureDeliveryCompanies();
    const company = companies.find((c) => c.id === req.params.id);
    if (!company) return res.status(404).json({ error: "Company not found" });
    const { name, sortOrder, active, file } = req.body || {};
    if (name !== undefined) {
      if (!String(name).trim()) return res.status(400).json({ error: "Company name is required" });
      company.name = String(name).trim();
    }
    if (sortOrder !== undefined) company.sortOrder = Number(sortOrder) || 0;
    if (active !== undefined) company.active = Boolean(active);
    if (file) company.logo = saveLogo(file);
    save();
    res.json(companyView(company));
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
});

app.delete("/api/delivery-companies/:id", (req, res) => {
  const companies = ensureDeliveryCompanies();
  const index = companies.findIndex((c) => c.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: "Company not found" });
  const [removed] = companies.splice(index, 1);
  save();
  res.json({ removed: companyView(removed) });
});

const ROLE_PERMISSION_ROLES = [
  { key: "manager", label: "Manager" },
  { key: "resident", label: "Owner" },
  { key: "tenant", label: "Tenant" },
  { key: "security", label: "Guard" },
];

const ROLE_PERMISSION_GROUPS = [
  {
    key: "tower",
    label: "Tower",
    permissions: [
      { key: "tower.create", label: "Create Tower" },
      { key: "tower.show", label: "Show Tower" },
      { key: "tower.update", label: "Update Tower" },
      { key: "tower.delete", label: "Delete Tower" },
    ],
  },
  {
    key: "flat",
    label: "Flat",
    permissions: [
      { key: "flat.create", label: "Create Flat" },
      { key: "flat.show", label: "Show Flat" },
      { key: "flat.update", label: "Update Flat" },
      { key: "flat.delete", label: "Delete Flat" },
    ],
  },
  {
    key: "resident",
    label: "Resident",
    permissions: [
      { key: "resident.create", label: "Create Resident" },
      { key: "resident.show", label: "Show Resident" },
      { key: "resident.update", label: "Update Resident" },
      { key: "resident.delete", label: "Delete Resident" },
    ],
  },
  {
    key: "billing",
    label: "Billing",
    permissions: [
      { key: "billing.create", label: "Create Invoice" },
      { key: "billing.show", label: "Show Invoice" },
      { key: "billing.update", label: "Update Invoice" },
      { key: "billing.delete", label: "Delete Invoice" },
    ],
  },
  {
    key: "payment",
    label: "Payment",
    permissions: [
      { key: "payment.create", label: "Create Payment" },
      { key: "payment.show", label: "Show Payment" },
      { key: "payment.update", label: "Update Payment" },
      { key: "payment.delete", label: "Delete Payment" },
    ],
  },
  {
    key: "complaint",
    label: "Complaint",
    permissions: [
      { key: "complaint.create", label: "Create Complaint" },
      { key: "complaint.show", label: "Show Complaint" },
      { key: "complaint.update", label: "Update Complaint" },
      { key: "complaint.delete", label: "Delete Complaint" },
    ],
  },
  {
    key: "notice",
    label: "Notice",
    permissions: [
      { key: "notice.create", label: "Create Notice" },
      { key: "notice.show", label: "Show Notice" },
      { key: "notice.update", label: "Update Notice" },
      { key: "notice.delete", label: "Delete Notice" },
    ],
  },
  {
    key: "visitor",
    label: "Visitor",
    permissions: [
      { key: "visitor.create", label: "Create Visitor" },
      { key: "visitor.show", label: "Show Visitor" },
      { key: "visitor.update", label: "Update Visitor" },
      { key: "visitor.delete", label: "Delete Visitor" },
    ],
  },
  {
    key: "amenity",
    label: "Amenity",
    permissions: [
      { key: "amenity.create", label: "Create Amenity" },
      { key: "amenity.show", label: "Show Amenity" },
      { key: "amenity.update", label: "Update Amenity" },
      { key: "amenity.delete", label: "Delete Amenity" },
    ],
  },
  {
    key: "parking",
    label: "Parking",
    permissions: [
      { key: "parking.create", label: "Create Parking" },
      { key: "parking.show", label: "Show Parking" },
      { key: "parking.update", label: "Update Parking" },
      { key: "parking.delete", label: "Delete Parking" },
    ],
  },
  {
    key: "document",
    label: "Document",
    permissions: [
      { key: "document.create", label: "Create Document" },
      { key: "document.show", label: "Show Document" },
      { key: "document.update", label: "Update Document" },
      { key: "document.delete", label: "Delete Document" },
    ],
  },
  {
    key: "meeting",
    label: "Meeting",
    permissions: [
      { key: "meeting.create", label: "Create Meeting" },
      { key: "meeting.show", label: "Show Meeting" },
      { key: "meeting.update", label: "Update Meeting" },
      { key: "meeting.delete", label: "Delete Meeting" },
    ],
  },
];

const ALL_PERMISSION_KEYS = ROLE_PERMISSION_GROUPS.flatMap((g) => g.permissions.map((p) => p.key));
const PERMISSION_KEY_SET = new Set(ALL_PERMISSION_KEYS);
const ROLE_PERMISSION_ROLE_SET = new Set(ROLE_PERMISSION_ROLES.map((r) => r.key));

function defaultRoleGrants() {
  const show = (prefix) => [`${prefix}.show`];
  const crud = (prefix) => [`${prefix}.create`, `${prefix}.show`, `${prefix}.update`, `${prefix}.delete`];
  return {
    manager: [...ALL_PERMISSION_KEYS],
    resident: [
      ...show("tower"), ...show("flat"), ...show("resident"),
      ...show("billing"), ...show("payment"),
      "complaint.create", "complaint.show",
      ...show("notice"),
      "visitor.create", "visitor.show",
      "amenity.create", "amenity.show",
      ...show("parking"),
      ...show("document"),
      ...show("meeting"),
    ],
    tenant: [
      ...show("tower"), ...show("flat"),
      ...show("billing"), ...show("payment"),
      "complaint.create", "complaint.show",
      ...show("notice"),
      "visitor.create", "visitor.show",
      "amenity.create", "amenity.show",
      ...show("parking"),
      ...show("document"),
      ...show("meeting"),
    ],
    security: [
      ...show("tower"), ...show("flat"), ...show("resident"),
      ...show("notice"),
      "complaint.show", "complaint.update",
      ...crud("visitor"),
      ...show("parking"), "parking.update",
    ],
  };
}

function ensureRolePermissions() {
  if (!db.rolePermissions || typeof db.rolePermissions !== "object") {
    db.rolePermissions = { grants: defaultRoleGrants() };
    save();
  }
  if (!db.rolePermissions.grants || typeof db.rolePermissions.grants !== "object") {
    db.rolePermissions.grants = defaultRoleGrants();
    save();
  }
  ROLE_PERMISSION_ROLES.forEach((role) => {
    if (!Array.isArray(db.rolePermissions.grants[role.key])) {
      db.rolePermissions.grants[role.key] = defaultRoleGrants()[role.key] || [];
    }
  });
  return db.rolePermissions;
}

app.get("/api/role-permissions", (req, res) => {
  const store = ensureRolePermissions();
  res.json({
    roles: ROLE_PERMISSION_ROLES,
    groups: ROLE_PERMISSION_GROUPS,
    grants: store.grants,
  });
});

app.patch("/api/role-permissions", (req, res) => {
  const store = ensureRolePermissions();
  const { roleKey, permission, granted } = req.body || {};
  if (!ROLE_PERMISSION_ROLE_SET.has(roleKey)) return res.status(400).json({ error: "Role is required" });
  if (!PERMISSION_KEY_SET.has(permission)) return res.status(400).json({ error: "Permission is required" });
  const current = new Set(store.grants[roleKey] || []);
  if (granted) current.add(permission);
  else current.delete(permission);
  store.grants[roleKey] = [...current];
  save();
  res.json({ roles: ROLE_PERMISSION_ROLES, groups: ROLE_PERMISSION_GROUPS, grants: store.grants });
});

const LANGUAGE_FLAGS = {
  en: "🇬🇧", ar: "🇸🇦", de: "🇩🇪", es: "🇪🇸", et: "🇪🇪", fa: "🇮🇷", fr: "🇫🇷",
  hi: "🇮🇳", mr: "🇮🇳", bn: "🇧🇩", ta: "🇮🇳", te: "🇮🇳", kn: "🇮🇳", ml: "🇮🇳",
  gu: "🇮🇳", pa: "🇮🇳", ur: "🇵🇰", zh: "🇨🇳", ja: "🇯🇵", ko: "🇰🇷", pt: "🇵🇹",
  it: "🇮🇹", ru: "🇷🇺", tr: "🇹🇷", nl: "🇳🇱", pl: "🇵🇱", sv: "🇸🇪",
};

function flagFor(code) {
  return LANGUAGE_FLAGS[String(code || "").toLowerCase()] || "🏳️";
}

function defaultLanguages() {
  return [
    { id: "LANG-en", code: "en", name: "English", active: true, rtl: false, default: true },
    { id: "LANG-ar", code: "ar", name: "Arabic", active: false, rtl: true, default: false },
    { id: "LANG-de", code: "de", name: "German", active: false, rtl: false, default: false },
    { id: "LANG-es", code: "es", name: "Spanish", active: false, rtl: false, default: false },
    { id: "LANG-et", code: "et", name: "Estonian", active: false, rtl: false, default: false },
    { id: "LANG-fa", code: "fa", name: "Farsi", active: false, rtl: true, default: false },
    { id: "LANG-fr", code: "fr", name: "French", active: false, rtl: false, default: false },
  ];
}

function ensureLanguages() {
  if (!Array.isArray(db.languages) || !db.languages.length) {
    db.languages = defaultLanguages();
    save();
  }
  return db.languages;
}

function languageView(language) {
  return { ...language, flag: flagFor(language.code) };
}

app.get("/api/languages", (req, res) => {
  res.json({ languages: ensureLanguages().map(languageView) });
});

app.post("/api/languages", (req, res) => {
  const languages = ensureLanguages();
  const { code, name, active = false, rtl = false } = req.body || {};
  const cleanCode = String(code || "").trim().toLowerCase();
  const cleanName = String(name || "").trim();
  if (!cleanCode) return res.status(400).json({ error: "Language code is required" });
  if (!/^[a-z]{2,8}$/.test(cleanCode)) return res.status(400).json({ error: "Use a short language code such as en or hi" });
  if (!cleanName) return res.status(400).json({ error: "Language name is required" });
  if (languages.some((l) => l.code === cleanCode)) return res.status(409).json({ error: "That language code already exists" });
  const language = {
    id: `LANG-${Date.now()}`,
    code: cleanCode,
    name: cleanName,
    active: Boolean(active),
    rtl: Boolean(rtl),
    default: false,
  };
  languages.push(language);
  save();
  res.status(201).json(languageView(language));
});

app.patch("/api/languages/:id", (req, res) => {
  const languages = ensureLanguages();
  const language = languages.find((l) => l.id === req.params.id);
  if (!language) return res.status(404).json({ error: "Language not found" });
  const { code, name, active, rtl } = req.body || {};
  if (language.default && (active === false || rtl === true || (code && String(code).toLowerCase() !== language.code))) {
    return res.status(400).json({ error: "The default language cannot be changed" });
  }
  if (code !== undefined && !language.default) {
    const cleanCode = String(code).trim().toLowerCase();
    if (!cleanCode) return res.status(400).json({ error: "Language code is required" });
    if (!/^[a-z]{2,8}$/.test(cleanCode)) return res.status(400).json({ error: "Use a short language code such as en or hi" });
    if (languages.some((l) => l.id !== language.id && l.code === cleanCode)) {
      return res.status(409).json({ error: "That language code already exists" });
    }
    language.code = cleanCode;
  }
  if (name !== undefined) {
    if (!String(name).trim()) return res.status(400).json({ error: "Language name is required" });
    language.name = String(name).trim();
  }
  if (active !== undefined && !language.default) language.active = Boolean(active);
  if (rtl !== undefined && !language.default) language.rtl = Boolean(rtl);
  save();
  res.json(languageView(language));
});

app.delete("/api/languages/:id", (req, res) => {
  const languages = ensureLanguages();
  const index = languages.findIndex((l) => l.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: "Language not found" });
  if (languages[index].default) return res.status(400).json({ error: "The default language cannot be removed" });
  const [removed] = languages.splice(index, 1);
  save();
  res.json({ removed: languageView(removed) });
});

function defaultSubscriptionPlans() {
  return [
    {
      id: "PLAN-delygo",
      name: "Delygo smart",
      slug: "Delygo",
      tagline: "",
      monthly: 999,
      quarterly: 2500,
      yearly: 7499,
      validityDays: 30,
      users: 100,
      units: 120,
      buildings: 3,
      storageGb: 2,
      features: [],
      gateways: ["Razorpay", "Stripe", "Manual Payment"],
      active: true,
    },
    {
      id: "PLAN-trail",
      name: "Trail",
      slug: "Trail",
      tagline: "Smart living Starts with us.",
      monthly: 0,
      quarterly: 0,
      yearly: 0,
      validityDays: 30,
      users: 100,
      units: 500,
      buildings: 10,
      storageGb: 5,
      features: [],
      gateways: ["Manual Payment"],
      active: true,
    },
    {
      id: "PLAN-whitelabel",
      name: "White Label Plan",
      slug: "whitelabel",
      tagline: "",
      monthly: 4500,
      quarterly: 10500,
      yearly: 45000,
      validityDays: 365,
      users: 3,
      units: 5,
      buildings: 1,
      storageGb: 5,
      features: [],
      gateways: ["Razorpay", "Stripe", "PayU", "Cashfree", "Manual Payment"],
      active: true,
    },
  ];
}

function defaultPaymentRequests() {
  return [
    {
      id: "PAYREQ-1",
      societyName: "Meridian Enclave",
      city: "Mumbai",
      planName: "Delygo smart",
      amount: 999,
      requestedAt: "12 Nov 2026",
      status: "Pending",
    },
    {
      id: "PAYREQ-2",
      societyName: "Sunriver Apartments",
      city: "Hyderabad",
      planName: "White Label Plan",
      amount: 4500,
      requestedAt: "10 Nov 2026",
      status: "Pending",
    },
  ];
}

function ensureSubscriptions() {
  if (!Array.isArray(db.subscriptionPlans) || !db.subscriptionPlans.length) {
    db.subscriptionPlans = defaultSubscriptionPlans();
    save();
  }
  if (!Array.isArray(db.paymentRequests)) {
    db.paymentRequests = defaultPaymentRequests();
    save();
  }
  return db.subscriptionPlans;
}

function planSocietyCount(plan) {
  const names = new Set([plan.name, plan.slug, plan.name === "Trail" ? "Trial" : "", plan.name === "Trial" ? "Trail" : ""].filter(Boolean));
  return (db.societies || []).filter((s) => names.has(s.plan)).length;
}

function planView(plan) {
  return { ...plan, societies: planSocietyCount(plan) };
}

function parsePlanBody(body, existing = {}) {
  const name = String(body.name ?? existing.name ?? "").trim();
  if (!name) {
    const err = new Error("Plan name is required");
    err.status = 400;
    throw err;
  }
  const features = Array.isArray(body.features)
    ? body.features.map((f) => String(f).trim()).filter(Boolean)
    : existing.features || [];
  const gateways = Array.isArray(body.gateways) && body.gateways.length
    ? body.gateways.map((g) => String(g).trim()).filter(Boolean)
    : existing.gateways || ["Manual Payment"];
  return {
    name,
    slug: String(body.slug ?? existing.slug ?? name).trim() || name,
    tagline: String(body.tagline ?? existing.tagline ?? "").trim(),
    monthly: Number(body.monthly ?? existing.monthly) || 0,
    quarterly: Number(body.quarterly ?? existing.quarterly) || 0,
    yearly: Number(body.yearly ?? existing.yearly) || 0,
    validityDays: Number(body.validityDays ?? existing.validityDays) || 30,
    users: Number(body.users ?? existing.users) || 0,
    units: Number(body.units ?? existing.units) || 0,
    buildings: Number(body.buildings ?? existing.buildings) || 0,
    storageGb: Number(body.storageGb ?? existing.storageGb) || 0,
    features,
    gateways,
    active: body.active !== undefined ? Boolean(body.active) : existing.active !== false,
  };
}

app.get("/api/subscriptions", (req, res) => {
  const plans = ensureSubscriptions().map(planView);
  res.json({ plans, requests: db.paymentRequests || [] });
});

app.post("/api/subscriptions", (req, res) => {
  try {
    const plans = ensureSubscriptions();
    const plan = { id: `PLAN-${Date.now()}`, ...parsePlanBody(req.body || {}) };
    plans.push(plan);
    save();
    res.status(201).json(planView(plan));
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
});

app.patch("/api/subscriptions/:id", (req, res) => {
  try {
    const plans = ensureSubscriptions();
    const plan = plans.find((p) => p.id === req.params.id);
    if (!plan) return res.status(404).json({ error: "Plan not found" });
    Object.assign(plan, parsePlanBody(req.body || {}, plan));
    save();
    res.json(planView(plan));
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
});

app.delete("/api/subscriptions/:id", (req, res) => {
  const plans = ensureSubscriptions();
  const index = plans.findIndex((p) => p.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: "Plan not found" });
  const [removed] = plans.splice(index, 1);
  save();
  res.json({ removed: planView(removed) });
});

app.patch("/api/subscriptions/requests/:id", (req, res) => {
  ensureSubscriptions();
  const request = (db.paymentRequests || []).find((r) => r.id === req.params.id);
  if (!request) return res.status(404).json({ error: "Request not found" });
  const status = req.body?.status;
  if (!["Approved", "Declined"].includes(status)) return res.status(400).json({ error: "Status is required" });
  request.status = status;
  save();
  res.json(request);
});

function defaultNotificationTemplates() {
  return [
    {
      id: "NT-chat",
      name: "New Chat Message",
      keyLabel: "NEW CHAT MESSAGE",
      enabled: true,
      recipients: ["Owner", "Tenant", "Family Member"],
      channels: ["inapp", "push"],
      subject: "New chat message",
      body: "Hello {name},\n\nYou have a new chat message.\n\nThank you.",
    },
    {
      id: "NT-bill",
      name: "Bill Generated",
      keyLabel: "BILL GENERATED",
      enabled: true,
      recipients: ["Resident"],
      channels: ["email", "inapp", "push"],
      subject: "Your maintenance bill is ready - #{bill_no}",
      body: "Hello {name},\n\nA new invoice has been generated for Bill #{bill_no}. Amount due: {amount}.\n\nThank you.",
    },
    {
      id: "NT-payment",
      name: "Payment Received",
      keyLabel: "PAYMENT RECEIVED",
      enabled: true,
      recipients: ["Resident"],
      channels: ["inapp", "email", "push"],
      subject: "Payment Receipt - #{transaction_id}",
      body: "Hello {name},\n\nWe have received your payment of {amount} for Bill #{bill_no}.\nTransaction ID: {transaction_id}\n\nThank you.",
    },
  ];
}

function ensureNotificationTemplates() {
  if (!Array.isArray(db.notificationTemplates) || !db.notificationTemplates.length) {
    db.notificationTemplates = defaultNotificationTemplates();
    save();
    return db.notificationTemplates;
  }
  let changed = false;
  db.notificationTemplates = db.notificationTemplates.map((template) => {
    const channels = [...new Set((template.channels || []).map((c) => (c === "whatsapp" ? "sms" : c)))];
    if ((channels.includes("push") || channels.includes("email")) && !channels.includes("inapp")) {
      channels.unshift("inapp");
      changed = true;
    }
    if ((template.channels || []).includes("whatsapp")) changed = true;
    if (template.id === "NT-payment" && template.subject === "Payment received") {
      changed = true;
      return {
        ...template,
        channels,
        subject: "Payment Receipt - #{transaction_id}",
        body: "Hello {name},\n\nWe have received your payment of {amount} for Bill #{bill_no}.\nTransaction ID: {transaction_id}\n\nThank you.",
      };
    }
    return channels === template.channels ? template : { ...template, channels };
  });
  if (changed) save();
  return db.notificationTemplates;
}

app.get("/api/notification-templates", (req, res) => {
  res.json({ templates: ensureNotificationTemplates() });
});

app.get("/api/notification-templates/:id", (req, res) => {
  const template = ensureNotificationTemplates().find((t) => t.id === req.params.id);
  if (!template) return res.status(404).json({ error: "Template not found" });
  res.json(template);
});

app.patch("/api/notification-templates/:id", (req, res) => {
  const templates = ensureNotificationTemplates();
  const template = templates.find((t) => t.id === req.params.id);
  if (!template) return res.status(404).json({ error: "Template not found" });
  const { enabled, recipients, channels, subject, body } = req.body || {};
  if (enabled !== undefined) template.enabled = Boolean(enabled);
  if (Array.isArray(recipients)) template.recipients = recipients.map((r) => String(r).trim()).filter(Boolean);
  if (Array.isArray(channels)) template.channels = channels.map((c) => String(c).trim()).filter(Boolean);
  if (subject !== undefined) template.subject = String(subject);
  if (body !== undefined) template.body = String(body);
  save();
  res.json(template);
});

function defaultSystemUpdate() {
  return {
    info: {
      version: "v1.7.0",
      installed: "7/16/2026",
      php: "8.4.27",
      database: "sqlite",
      diskPct: 36,
      diskFree: "123 GB",
      diskTotal: "192.7 GB",
      uploadLimit: "50M",
      maxPost: "50M",
      changelog: "Societify v1.7.0 update release with system enhancements, stability improvements, and bug fixes.",
      upToDate: true,
      packageName: "",
    },
    backups: [
      {
        id: "BK-1001",
        fromVersion: "v1.6.4",
        toVersion: "v1.7.0",
        stamp: "16 Jul 2026, 09:42",
        displayAt: "16 Jul 2026, 09:42 AM",
        size: "48.2 MB",
        createdAt: "2026-07-16T09:42:00.000Z",
      },
    ],
  };
}

function ensureSystemUpdate() {
  if (!db.systemUpdate || !db.systemUpdate.info) {
    db.systemUpdate = defaultSystemUpdate();
    save();
  }
  if (!Array.isArray(db.systemUpdate.backups)) db.systemUpdate.backups = [];
  return db.systemUpdate;
}

function systemUpdateView() {
  const store = ensureSystemUpdate();
  const backups = [...store.backups].sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  return { info: store.info, backups };
}

function formatBackupStamp(date) {
  return date.toLocaleString("en-GB", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    hour12: true,
  }).replace(",", ",");
}

function nextBackupId() {
  const store = ensureSystemUpdate();
  const max = store.backups.reduce((n, b) => Math.max(n, Number(String(b.id).replace(/\D/g, "")) || 1000), 1000);
  return `BK-${max + 1}`;
}

function createSystemBackup(note) {
  const store = ensureSystemUpdate();
  const now = new Date();
  const backup = {
    id: nextBackupId(),
    fromVersion: store.info.version,
    toVersion: store.info.version,
    stamp: formatBackupStamp(now),
    displayAt: formatBackupStamp(now),
    size: `${(42 + Math.round(Math.random() * 12)).toFixed(1)} MB`,
    createdAt: now.toISOString(),
    note: note || "",
  };
  store.backups.unshift(backup);
  save();
  return backup;
}

app.get("/api/system-update", (req, res) => {
  res.json(systemUpdateView());
});

app.post("/api/system-update/check", (req, res) => {
  const store = ensureSystemUpdate();
  store.info.upToDate = true;
  save();
  res.json(systemUpdateView());
});

app.post("/api/system-update/update", (req, res) => {
  const store = ensureSystemUpdate();
  if (store.info.upToDate && !store.info.packageName) {
    return res.json({ ...systemUpdateView(), message: "Installation is already up to date" });
  }
  createSystemBackup("pre-update");
  store.info.upToDate = true;
  store.info.packageName = "";
  save();
  res.json(systemUpdateView());
});

app.post("/api/system-update/backup", (req, res) => {
  const backup = createSystemBackup("manual");
  res.status(201).json({ backup, ...systemUpdateView() });
});

app.post("/api/system-update/upload", (req, res) => {
  const store = ensureSystemUpdate();
  const name = String(req.body?.name || "").trim();
  if (!name.toLowerCase().endsWith(".zip")) return res.status(400).json({ error: "Upload a .zip update package" });
  store.info.packageName = name;
  store.info.upToDate = false;
  save();
  res.json(systemUpdateView());
});

app.post("/api/system-update/post-ftp", (req, res) => {
  createSystemBackup("post-ftp");
  const store = ensureSystemUpdate();
  store.info.upToDate = true;
  save();
  res.json(systemUpdateView());
});

app.post("/api/system-update/backups/:id/restore", (req, res) => {
  const store = ensureSystemUpdate();
  const backup = store.backups.find((b) => b.id === req.params.id);
  if (!backup) return res.status(404).json({ error: "Backup not found" });
  store.info.version = backup.toVersion;
  store.info.upToDate = true;
  save();
  res.json(systemUpdateView());
});

app.delete("/api/system-update/backups/:id", (req, res) => {
  const store = ensureSystemUpdate();
  const before = store.backups.length;
  store.backups = store.backups.filter((b) => b.id !== req.params.id);
  if (store.backups.length === before) return res.status(404).json({ error: "Backup not found" });
  save();
  res.json(systemUpdateView());
});

function defaultSystemSettings() {
  return {
    demo: true,
    cms: {
      hero: {
        enabled: true,
        title: "Smart Society Management Platform",
        titleSecond: "",
        subtitle: "Streamline billing, visitor management, and community engagement. The #1 SaaS-based operating system for modern housing societies.",
        badge: "Trusted by 500+ societies across India",
        imageName: "",
        stats: [
          { value: "500+", label: "Societies" },
          { value: "50K+", label: "Residents" },
          { value: "₹100M+", label: "Transactions" },
          { value: "4.9/5", label: "Rating" },
        ],
      },
      visibility: {
        features: true,
        pricing: true,
        testimonials: true,
        faq: true,
        blog: false,
        contact: true,
      },
      cta: {
        title: "Run your society from one place",
        subtitle: "Billing, visitors, complaints and community — on web and mobile.",
        button: "Start free trial",
        playStore: "https://play.google.com/store",
        appStore: "https://apps.apple.com",
      },
      legal: {
        privacy: "We collect only the data needed to operate your society workspace.",
        terms: "Use of the platform is subject to the society subscription agreement.",
        cookies: "Essential cookies keep you signed in. Analytics cookies are optional.",
      },
      privacy: {
        cookieBanner: true,
        gdprPopup: true,
        message: "We use cookies to keep you signed in and improve the product.",
      },
      social: {
        facebook: "https://facebook.com/societify",
        instagram: "https://instagram.com/societify",
        twitter: "https://x.com/societify",
        linkedin: "https://linkedin.com/company/societify",
        youtube: "",
      },
      shortcuts: [
        { key: "features", label: "Features", icon: "sparkles", count: 12 },
        { key: "faqs", label: "FAQs", icon: "message", count: 18 },
        { key: "testimonials", label: "Testimonials", icon: "users", count: 9 },
      ],
    },
  };
}

function ensureSystemSettings() {
  if (!db.systemSettings || !db.systemSettings.cms) {
    db.systemSettings = defaultSystemSettings();
    save();
  }
  if (db.systemSettings.demo === undefined) db.systemSettings.demo = true;
  return db.systemSettings;
}

app.get("/api/system-settings", (req, res) => {
  res.json(ensureSystemSettings());
});

app.put("/api/system-settings", (req, res) => {
  const store = ensureSystemSettings();
  if (store.demo) return res.status(403).json({ error: "Settings are read-only in demo mode" });
  if (req.body?.cms) store.cms = { ...store.cms, ...req.body.cms };
  save();
  res.json(store);
});

const AD_SLOTS = [
  { id: "SLOT-1", name: "Homepage Top Banner", kind: "Top Banner", ratio: "16:9", size: "1200 x 675 px", rate: 100, durations: "7,15,30 days options", icon: "image" },
  { id: "SLOT-2", name: "Homepage Footer Banner", kind: "Footer Banner", ratio: "4:1", size: "1200 x 300 px", rate: 100, durations: "7,15,30 days options", icon: "layers" },
  { id: "SLOT-3", name: "App Open Popup", kind: "Modal Popup", ratio: "4:5", size: "1080 x 1350 px", rate: 100, durations: "7,15,30 days options", icon: "sparkles" },
  { id: "SLOT-4", name: "Community Feed — Top", kind: "Feed Header", ratio: "16:9", size: "1200 x 675 px", rate: 100, durations: "7,15,30 days options", icon: "megaphone" },
  { id: "SLOT-5", name: "Community Feed — In-Between (Native)", kind: "Native In-Feed", ratio: "16:9", size: "1200 x 675 px", rate: 100, durations: "7,15,30 days options", icon: "sparkles" },
  { id: "SLOT-6", name: "Community Feed — Bottom", kind: "Feed Footer", ratio: "4:1", size: "1200 x 300 px", rate: 100, durations: "7,15,30 days options", icon: "layers" },
  { id: "SLOT-7", name: "Homepage — Bottom", kind: "Homepage", ratio: "4:1", size: "1200 x 300 px", rate: 100, durations: "7,15,30 days options", icon: "image" },
];

const AD_STATES = ["Maharashtra", "delhi", "Kerala", "FL", "fads", "Gujarat", "london", "العيزة"];
const AD_IMAGE_TYPES = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp", "image/gif": "gif" };
const MAX_AD_BYTES = 20 * 1024 * 1024;

function addDays(iso, days) {
  const date = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(date.getTime())) return iso;
  date.setDate(date.getDate() + Number(days));
  return date.toISOString().slice(0, 10);
}

function campaignStatus(campaign, now = today()) {
  if (campaign.status === "Paused" || campaign.status === "Pending" || campaign.status === "Expired") return campaign.status;
  if (campaign.endDate && campaign.endDate < now && campaign.status !== "Active") return "Expired";
  return campaign.status || "Active";
}

function saveCreative(file) {
  if (!file) return null;
  const stored = storage.saveUpload({
    file,
    category: "misc",
    allowed: Object.keys(AD_IMAGE_TYPES),
    maxBytes: MAX_AD_BYTES,
    minBytes: 20 * 1024,
    label: "Creative",
  });
  return { name: stored.name, type: stored.mime, size: stored.bytes, url: stored.url };
}

function adsSocieties() {
  const extras = [
    "Unique Residency", "Shaba Housing Society", "Marlena V", "Sun avenue", "Soniaara Heights",
    "paridhi", "Vaman Co-Op Housing Society Ltd.", "fasd", "Princes", "Assiu",
  ];
  const list = (db.societies || []).map((s) => ({ id: s.id, name: s.name }));
  extras.forEach((name, i) => {
    if (!list.some((s) => s.name.toLowerCase() === name.toLowerCase())) {
      list.push({ id: `ADS-${i + 1}`, name });
    }
  });
  return list;
}

function ensureAds() {
  if (!db.adSlots) {
    db.adSlots = AD_SLOTS.map((slot) => ({ ...slot, active: true }));
  }
  if (!db.adCampaigns) {
    const sun = adsSocieties().find((s) => s.name === "Sun avenue") || { id: "ADS-4", name: "Sun avenue" };
    db.adCampaigns = [
      {
        id: "AD-1", title: "parecel delivery", advertiser: "Ayush", global: false,
        slotId: "SLOT-3", placement: "App Open Popup", startDate: "2026-08-25", endDate: "2026-08-31",
        duration: 7, destinationUrl: "https://example.com/parcel", description: "",
        gender: "All Genders", ageMin: "", ageMax: "", states: [], societyIds: [sun.id], societyNames: [sun.name],
        paymentMethod: "Not Collected / Free", amount: 700, advertiserNotes: "",
        views: 6, clicks: 9, model: "Fixed Price", status: "Active", createdAt: "2026-08-20",
      },
      {
        id: "AD-2", title: "Delygo same dayparcel", advertiser: "Platform Admin", global: true,
        slotId: "SLOT-7", placement: "Homepage — Bottom", startDate: "2026-08-25", endDate: "2026-08-31",
        duration: 7, destinationUrl: "https://delygo.example.com", description: "",
        gender: "All Genders", ageMin: "", ageMax: "", states: [], societyIds: [], societyNames: [],
        paymentMethod: "Not Collected / Free", amount: 700, advertiserNotes: "",
        views: 0, clicks: 0, model: "Fixed Price", status: "Active", createdAt: "2026-08-21",
      },
    ];
    const titles = [
      ["Festival grocery drop", "Meera Iyer", "SLOT-1", "Homepage Top Banner", "Paused", 420, 38],
      ["Clubhouse weekend brunch", "Palm Grove", "SLOT-4", "Community Feed — Top", "Expired", 980, 71],
      ["EV charging offer", "Nikhil Desai", "SLOT-5", "Community Feed — In-Between (Native)", "Active", 210, 19],
      ["Society insurance renewal", "Platform Admin", "SLOT-2", "Homepage Footer Banner", "Pending", 0, 0],
      ["Kids summer camp", "Shalini Rao", "SLOT-6", "Community Feed — Bottom", "Expired", 1540, 88],
      ["Interior makeover week", "Faisal Khan", "SLOT-1", "Homepage Top Banner", "Paused", 310, 22],
      ["Water tank cleaning", "Ramesh Pawar", "SLOT-4", "Community Feed — Top", "Active", 640, 41],
      ["Diwali lighting packs", "Platform Admin", "SLOT-3", "App Open Popup", "Pending", 0, 0],
      ["Yoga at sunrise", "Neha Kulkarni", "SLOT-5", "Community Feed — In-Between (Native)", "Expired", 870, 54],
      ["Smart lock upgrade", "Karthik Subramanian", "SLOT-2", "Homepage Footer Banner", "Paused", 190, 11],
      ["Milk subscription", "Ayush", "SLOT-7", "Homepage — Bottom", "Active", 430, 27],
      ["Pest control drive", "Sunita More", "SLOT-6", "Community Feed — Bottom", "Expired", 760, 49],
      ["Car wash Sunday", "Imran Shaikh", "SLOT-1", "Homepage Top Banner", "Pending", 0, 0],
      ["Broadband upgrade", "Platform Admin", "SLOT-4", "Community Feed — Top", "Active", 1120, 63],
      ["Housekeeping extras", "Priya Desai", "SLOT-5", "Community Feed — In-Between (Native)", "Paused", 280, 18],
      ["Ganesh visarjan safety", "Meera Iyer", "SLOT-3", "App Open Popup", "Expired", 2010, 90],
    ];
    titles.forEach((row, i) => {
      const [title, advertiser, slotId, placement, status, views, clicks] = row;
      const start = status === "Expired" ? "2026-06-01" : status === "Pending" ? "2026-11-20" : "2026-10-01";
      const end = status === "Expired" ? "2026-06-15" : addDays(start, 15);
      db.adCampaigns.push({
        id: `AD-${i + 3}`, title, advertiser, global: advertiser === "Platform Admin",
        slotId, placement, startDate: start, endDate: end, duration: 15,
        destinationUrl: "", description: "", gender: "All Genders", ageMin: "", ageMax: "",
        states: [], societyIds: [], societyNames: [],
        paymentMethod: "Not Collected / Free", amount: 1500, advertiserNotes: "",
        views, clicks, model: "Fixed Price", status, createdAt: start,
      });
    });
    save();
  }
  return db;
}

function campaignView(campaign) {
  const status = campaignStatus(campaign);
  const views = Number(campaign.views) || 0;
  const clicks = Number(campaign.clicks) || 0;
  return {
    ...campaign,
    status,
    views,
    clicks,
    ctr: views ? Number(((clicks / views) * 100).toFixed(2)) : 0,
    creativeUrl: campaign.creative?.url || null,
  };
}

function adsSummary(list) {
  const now = today();
  const live = list.filter((c) => campaignStatus(c) === "Active" && c.startDate <= now && c.endDate >= now);
  return {
    total: list.length,
    live: live.length,
    views: list.reduce((s, c) => s + (Number(c.views) || 0), 0),
    clicks: list.reduce((s, c) => s + (Number(c.clicks) || 0), 0),
    revenue: list.reduce((s, c) => s + (Number(c.amount) || 0), 0),
  };
}

app.get("/api/ads", (req, res) => {
  const store = ensureAds();
  const campaigns = (store.adCampaigns || []).map(campaignView);
  res.json({
    campaigns,
    slots: store.adSlots,
    societies: adsSocieties(),
    states: AD_STATES,
    summary: adsSummary(store.adCampaigns || []),
    pending: campaigns.filter((c) => c.status === "Pending").length,
  });
});

app.get("/api/ads/:id", (req, res) => {
  const store = ensureAds();
  const campaign = (store.adCampaigns || []).find((c) => c.id === req.params.id);
  if (!campaign) return res.status(404).json({ error: "Campaign not found" });
  res.json(campaignView(campaign));
});

app.post("/api/ads", (req, res) => {
  try {
    const store = ensureAds();
    const body = req.body || {};
    if (!body.title || !String(body.title).trim()) return res.status(400).json({ error: "Campaign title is required" });
    if (!body.slotId) return res.status(400).json({ error: "Ad slot is required" });
    if (!body.startDate) return res.status(400).json({ error: "Launch date is required" });
    if (!body.duration) return res.status(400).json({ error: "Duration is required" });
    const slot = (store.adSlots || []).find((s) => s.id === body.slotId && s.active);
    if (!slot) return res.status(400).json({ error: "Select an active ad slot" });
    const duration = Number(body.duration);
    const societies = adsSocieties();
    const societyIds = Array.isArray(body.societyIds) ? body.societyIds.filter(Boolean) : [];
    const campaign = {
      id: `AD-${Date.now()}`,
      title: String(body.title).trim(),
      advertiser: String(body.advertiser || "Platform Admin").trim(),
      global: societyIds.length === 0,
      slotId: slot.id,
      placement: slot.name,
      startDate: body.startDate,
      endDate: body.endDate || addDays(body.startDate, duration),
      duration,
      destinationUrl: String(body.destinationUrl || "").trim(),
      description: String(body.description || "").trim(),
      gender: body.gender || "All Genders",
      ageMin: body.ageMin || "",
      ageMax: body.ageMax || "",
      states: Array.isArray(body.states) ? body.states : [],
      societyIds,
      societyNames: societyIds.map((id) => societies.find((s) => s.id === id)?.name).filter(Boolean),
      paymentMethod: body.paymentMethod || "Not Collected / Free",
      amount: Number(body.amount) || slot.rate * duration,
      advertiserNotes: String(body.advertiserNotes || "").trim(),
      creative: body.file ? saveCreative(body.file) : null,
      views: 0,
      clicks: 0,
      model: "Fixed Price",
      status: body.status || "Active",
      createdAt: today(),
    };
    store.adCampaigns.unshift(campaign);
    save();
    res.status(201).json(campaignView(campaign));
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
});

app.patch("/api/ads/slots/:id", (req, res) => {
  const store = ensureAds();
  const slot = (store.adSlots || []).find((s) => s.id === req.params.id);
  if (!slot) return res.status(404).json({ error: "Slot not found" });
  if (req.body.active !== undefined) slot.active = Boolean(req.body.active);
  if (req.body.rate !== undefined) slot.rate = Number(req.body.rate) || slot.rate;
  save();
  res.json(slot);
});

app.patch("/api/ads/:id", (req, res) => {
  try {
    const store = ensureAds();
    const campaign = (store.adCampaigns || []).find((c) => c.id === req.params.id);
    if (!campaign) return res.status(404).json({ error: "Campaign not found" });
    const body = req.body || {};
    if (body.title !== undefined) {
      if (!String(body.title).trim()) return res.status(400).json({ error: "Campaign title is required" });
      campaign.title = String(body.title).trim();
    }
    if (body.advertiser !== undefined) campaign.advertiser = String(body.advertiser).trim();
    if (body.slotId) {
      const slot = (store.adSlots || []).find((s) => s.id === body.slotId);
      if (!slot) return res.status(400).json({ error: "Select a valid ad slot" });
      campaign.slotId = slot.id;
      campaign.placement = slot.name;
    }
    if (body.startDate) campaign.startDate = body.startDate;
    if (body.duration) campaign.duration = Number(body.duration);
    if (body.endDate) campaign.endDate = body.endDate;
    else if (body.startDate || body.duration) campaign.endDate = addDays(campaign.startDate, campaign.duration);
    if (body.destinationUrl !== undefined) campaign.destinationUrl = String(body.destinationUrl).trim();
    if (body.description !== undefined) campaign.description = String(body.description).trim();
    if (body.gender !== undefined) campaign.gender = body.gender;
    if (body.ageMin !== undefined) campaign.ageMin = body.ageMin;
    if (body.ageMax !== undefined) campaign.ageMax = body.ageMax;
    if (body.states !== undefined) campaign.states = Array.isArray(body.states) ? body.states : [];
    if (body.societyIds !== undefined) {
      const societies = adsSocieties();
      campaign.societyIds = Array.isArray(body.societyIds) ? body.societyIds.filter(Boolean) : [];
      campaign.societyNames = campaign.societyIds.map((id) => societies.find((s) => s.id === id)?.name).filter(Boolean);
      campaign.global = campaign.societyIds.length === 0;
    }
    if (body.paymentMethod !== undefined) campaign.paymentMethod = body.paymentMethod;
    if (body.amount !== undefined) campaign.amount = Number(body.amount) || 0;
    if (body.advertiserNotes !== undefined) campaign.advertiserNotes = String(body.advertiserNotes).trim();
    if (body.status && ["Active", "Paused", "Expired", "Pending"].includes(body.status)) campaign.status = body.status;
    if (body.file) campaign.creative = saveCreative(body.file);
    save();
    res.json(campaignView(campaign));
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message });
  }
});

app.delete("/api/ads/:id", (req, res) => {
  const store = ensureAds();
  const index = (store.adCampaigns || []).findIndex((c) => c.id === req.params.id);
  if (index < 0) return res.status(404).json({ error: "Campaign not found" });
  const [removed] = store.adCampaigns.splice(index, 1);
  save();
  res.json({ removed: campaignView(removed) });
});

app.get("/api/operations-summary", (req, res) => {
  const complaints = complaintSummary(db.complaints);
  const inside = db.visitors.filter((v) => v.status === "Inside").length;
  const upcomingBookings = db.bookings.filter((b) => b.status === "Confirmed" && b.date >= today());
  const nextMeeting = db.meetings
    .filter((m) => m.status === "Scheduled")
    .sort((a, b) => (a.date > b.date ? 1 : -1))[0];
  res.json({
    complaints,
    visitors: { inside, expected: db.visitors.filter((v) => v.status === "Expected").length },
    bookings: { upcoming: upcomingBookings.length, pending: db.bookings.filter((b) => b.status === "Pending").length },
    notices: { total: db.notices.length, latest: db.notices[0] },
    staff: { onDuty: db.staff.filter((s) => s.status === "On duty").length, total: db.staff.length },
    documents: db.documents.length,
    expenses: {
      pending: db.expenseClaims.filter((c) => c.status === "Pending").length,
      pendingAmount: db.expenseClaims.filter((c) => c.status === "Pending").reduce((total, c) => total + c.amount, 0),
    },
    resolutions: { open: db.resolutions.filter((r) => r.status === "Open").length },
    nextMeeting,
  });
});

app.get("/api/parking", (req, res) => {
  const slots = db.parking;
  const allotted = slots.filter((s) => s.status === "Allotted");
  const sellable = slots.filter((s) => s.status !== "Visitor");
  const monthly = allotted.reduce((total, s) => total + (s.monthlyCharge || 0), 0);
  res.json({
    slots,
    summary: {
      total: sellable.length,
      allotted: allotted.length,
      vacant: sellable.length - allotted.length,
      visitor: slots.length - sellable.length,
      occupancy: Math.round((allotted.length / sellable.length) * 100),
      monthly,
      residents: allotted.filter((s) => s.vehicle?.type === "Car").length,
    },
  });
});

app.post("/api/parking", (req, res) => {
  const { code, vehicleCategory = "Car", type, floor = "Ground", wing = "" } = req.body;
  const slotCode = String(code || "").toUpperCase().trim();
  if (!slotCode) return res.status(400).json({ error: "Slot number is required" });
  if (db.parking.some((s) => s.code.toUpperCase() === slotCode)) {
    return res.status(409).json({ error: `Slot ${slotCode} already exists` });
  }
  const slot = {
    id: `PK-${slotCode.replace(/[^A-Z0-9]/gi, "")}-${Date.now().toString().slice(-4)}`,
    code: slotCode,
    wing: wing || slotCode.split("-")[0] || "New",
    type: ["Covered", "Open"].includes(type) ? type : vehicleCategory === "Two-wheeler" ? "Open" : "Covered",
    floor: floor || "Ground",
    vehicleCategory,
    status: "Vacant",
    allotmentType: null,
    notes: "",
    memberId: null,
    memberName: null,
    unit: null,
    vehicle: null,
    monthlyCharge: 0,
    since: null,
  };
  db.parking.push(slot);
  save();
  res.status(201).json(slot);
});

app.post("/api/parking/:id/assign", (req, res) => {
  const slot = db.parking.find((s) => s.id === req.params.id);
  if (!slot) return res.status(404).json({ error: "Parking slot not found" });
  if (slot.status !== "Vacant") return res.status(409).json({ error: "This slot is not available" });
  const member = req.body.memberId
    ? memberById(req.body.memberId)
    : db.members.find((m) => m.unit === req.body.unit);
  if (!member) return res.status(400).json({ error: "Select a valid unit or resident" });
  const allotmentType = req.body.allotmentType || "permanent";
  const vehicleCategory = req.body.vehicleCategory || req.body.vehicleType || slot.vehicleCategory || "Car";
  const hasVehicle = Boolean(req.body.vehicleNumber || req.body.vehicleModel);
  slot.status = "Allotted";
  slot.memberId = member.id;
  slot.memberName = member.name;
  slot.unit = member.unit;
  slot.allotmentType = allotmentType;
  slot.notes = req.body.notes || "";
  slot.vehicleCategory = vehicleCategory;
  slot.vehicle = hasVehicle
    ? {
        type: vehicleCategory,
        number: (req.body.vehicleNumber || "").toUpperCase().trim() || "Pending registration",
        model: req.body.vehicleModel || "Not specified",
      }
    : null;
  slot.monthlyCharge = Number(req.body.monthlyCharge ?? (vehicleCategory === "Two-wheeler" ? 150 : 400));
  slot.since = today();
  save();
  res.json(slot);
});

app.patch("/api/parking/:id", (req, res) => {
  const slot = db.parking.find((s) => s.id === req.params.id);
  if (!slot) return res.status(404).json({ error: "Parking slot not found" });
  const { code, type, floor, vehicleCategory, allotmentType, monthlyCharge, notes, memberId, unit, vehicleNumber, vehicleModel } = req.body;

  if (code !== undefined) {
    const nextCode = String(code).toUpperCase().trim();
    if (!nextCode) return res.status(400).json({ error: "Slot number is required" });
    if (db.parking.some((s) => s.id !== slot.id && s.code.toUpperCase() === nextCode)) {
      return res.status(409).json({ error: `Slot ${nextCode} already exists` });
    }
    slot.code = nextCode;
    if (slot.wing !== "Visitor") slot.wing = nextCode.split("-")[0] || slot.wing;
  }
  if (type !== undefined && ["Covered", "Open"].includes(type)) slot.type = type;
  if (floor !== undefined) slot.floor = floor || slot.floor;
  if (vehicleCategory !== undefined) {
    slot.vehicleCategory = vehicleCategory;
    if (slot.vehicle) slot.vehicle.type = vehicleCategory;
  }
  if (allotmentType !== undefined) slot.allotmentType = slot.status === "Allotted" ? allotmentType : null;
  if (monthlyCharge !== undefined) slot.monthlyCharge = Number(monthlyCharge) || 0;
  if (notes !== undefined) slot.notes = notes;

  const nextMember = memberId ? memberById(memberId) : unit ? db.members.find((m) => m.unit === unit) : null;
  if (nextMember) {
    const taken = db.parking.find((s) => s.id !== slot.id && s.memberId === nextMember.id);
    if (taken) return res.status(409).json({ error: `${nextMember.name} already holds slot ${taken.code}` });
    slot.status = "Allotted";
    slot.memberId = nextMember.id;
    slot.memberName = nextMember.name;
    slot.unit = nextMember.unit;
    if (!slot.allotmentType) slot.allotmentType = "permanent";
    if (!slot.since) slot.since = today();
  }

  if (vehicleNumber !== undefined || vehicleModel !== undefined) {
    const number = (vehicleNumber || "").toUpperCase().trim();
    const model = (vehicleModel || "").trim();
    if (number || model) {
      slot.vehicle = {
        type: slot.vehicleCategory || "Car",
        number: number || slot.vehicle?.number || "Pending registration",
        model: model || slot.vehicle?.model || "Not specified",
      };
    } else {
      slot.vehicle = null;
    }
  }

  save();
  res.json(slot);
});

app.delete("/api/parking/:id", (req, res) => {
  const index = db.parking.findIndex((s) => s.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Parking slot not found" });
  if (db.parking[index].status === "Allotted") {
    return res.status(409).json({ error: "Release the slot before deleting it" });
  }
  db.parking.splice(index, 1);
  save();
  res.json({ ok: true });
});

app.post("/api/parking/:id/release", (req, res) => {
  const slot = db.parking.find((s) => s.id === req.params.id);
  if (!slot) return res.status(404).json({ error: "Parking slot not found" });
  slot.status = "Vacant";
  slot.memberId = null;
  slot.memberName = null;
  slot.unit = null;
  slot.vehicle = null;
  slot.allotmentType = null;
  slot.monthlyCharge = 0;
  slot.since = null;
  save();
  res.json(slot);
});

app.get("/api/assets", (req, res) => {
  const assets = db.assets;
  const value = assets.reduce((total, a) => total + a.value, 0);
  res.json({
    assets,
    summary: {
      total: assets.length,
      value,
      operational: assets.filter((a) => a.status === "Operational").length,
      serviceDue: assets.filter((a) => a.status === "Service due").length,
      repair: assets.filter((a) => a.status === "Under repair").length,
    },
  });
});

app.post("/api/assets/:id/service", (req, res) => {
  const asset = db.assets.find((a) => a.id === req.params.id);
  if (!asset) return res.status(404).json({ error: "Asset not found" });
  const next = new Date(today());
  next.setDate(next.getDate() + 90);
  asset.status = "Operational";
  asset.lastService = today();
  asset.nextService = req.body.nextService || next.toISOString().slice(0, 10);
  save();
  res.json(asset);
});

app.get("/api/inventory", (req, res) => {
  const items = db.inventory;
  res.json({
    items,
    summary: {
      total: items.length,
      lowStock: items.filter((i) => i.stock <= i.minStock).length,
      value: items.reduce((total, i) => total + i.stock * i.unitCost, 0),
      categories: [...new Set(items.map((i) => i.category))].length,
    },
  });
});

app.post("/api/inventory/:id/issue", (req, res) => {
  const item = db.inventory.find((i) => i.id === req.params.id);
  if (!item) return res.status(404).json({ error: "Item not found" });
  const quantity = Number(req.body.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) return res.status(400).json({ error: "Enter a quantity above zero" });
  if (quantity > item.stock) return res.status(400).json({ error: `Only ${item.stock} ${item.unit} available` });
  item.stock -= quantity;
  item.lastIssued = today();
  save();
  res.json(item);
});

app.post("/api/inventory/:id/restock", (req, res) => {
  const item = db.inventory.find((i) => i.id === req.params.id);
  if (!item) return res.status(404).json({ error: "Item not found" });
  const quantity = Number(req.body.quantity);
  if (!Number.isFinite(quantity) || quantity <= 0) return res.status(400).json({ error: "Enter a quantity above zero" });
  item.stock += quantity;
  save();
  res.json(item);
});

const expenseCategoryUsage = (name) =>
  db.expenseClaims.filter((c) => (c.category || "").toLowerCase() === name.toLowerCase()).length;

const expenseCategorySummary = (list) => ({
  total: list.length,
  active: list.filter((c) => c.status !== "Inactive").length,
  inactive: list.filter((c) => c.status === "Inactive").length,
  used: list.filter((c) => expenseCategoryUsage(c.name) > 0).length,
  expenses: list.reduce((total, c) => total + expenseCategoryUsage(c.name), 0),
});

app.get("/api/expense-categories", (req, res) => {
  const { q = "", status = "All" } = req.query;
  const search = q.toLowerCase();
  const list = (db.expenseCategories || [])
    .map((c) => ({ ...c, expenses: expenseCategoryUsage(c.name) }))
    .filter((c) => {
      const matchStatus = status === "All" || c.status === status;
      const matchSearch = !search || `${c.name} ${c.description}`.toLowerCase().includes(search);
      return matchStatus && matchSearch;
    })
    .sort((a, b) => a.name.localeCompare(b.name));
  res.json({ categories: list, summary: expenseCategorySummary(db.expenseCategories || []) });
});

app.post("/api/expense-categories", (req, res) => {
  const name = String(req.body?.name || "").trim();
  const description = String(req.body?.description || "").trim();
  if (name.length < 2) return res.status(400).json({ error: "Category name must be at least 2 characters" });
  if ((db.expenseCategories || []).some((c) => c.name.toLowerCase() === name.toLowerCase())) {
    return res.status(400).json({ error: "A category with this name already exists" });
  }
  const next = (db.expenseCategories || []).reduce(
    (max, c) => Math.max(max, Number(String(c.id).replace("EC-", "")) || 0),
    0
  ) + 1;
  const category = {
    id: `EC-${next}`,
    name,
    description,
    status: "Active",
    createdAt: today(),
  };
  db.expenseCategories = db.expenseCategories || [];
  db.expenseCategories.push(category);
  save();
  res.status(201).json({ category: { ...category, expenses: 0 }, summary: expenseCategorySummary(db.expenseCategories) });
});

app.patch("/api/expense-categories/:id", (req, res) => {
  const category = (db.expenseCategories || []).find((c) => c.id === req.params.id);
  if (!category) return res.status(404).json({ error: "Category not found" });
  const { name, description, status } = req.body || {};
  if (name !== undefined) {
    const clean = String(name).trim();
    if (clean.length < 2) return res.status(400).json({ error: "Category name must be at least 2 characters" });
    if ((db.expenseCategories || []).some((c) => c.id !== category.id && c.name.toLowerCase() === clean.toLowerCase())) {
      return res.status(400).json({ error: "A category with this name already exists" });
    }
    const previous = category.name;
    category.name = clean;
    db.expenseClaims.forEach((claim) => {
      if ((claim.category || "").toLowerCase() === previous.toLowerCase()) claim.category = clean;
    });
  }
  if (description !== undefined) category.description = String(description).trim();
  if (status !== undefined) {
    if (!["Active", "Inactive"].includes(status)) return res.status(400).json({ error: "Invalid status" });
    category.status = status;
  }
  save();
  res.json({ category: { ...category, expenses: expenseCategoryUsage(category.name) }, summary: expenseCategorySummary(db.expenseCategories) });
});

app.delete("/api/expense-categories/:id", (req, res) => {
  const list = db.expenseCategories || [];
  const index = list.findIndex((c) => c.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Category not found" });
  const used = expenseCategoryUsage(list[index].name);
  if (used > 0) {
    return res.status(409).json({
      error: `${used} expense${used === 1 ? " uses" : "s use"} this category — reassign before removing`,
    });
  }
  const [removed] = list.splice(index, 1);
  save();
  res.json({ removed, summary: expenseCategorySummary(list) });
});

const expenseSummary = () => {
  const claims = db.expenseClaims;
  const amount = (status) => claims.filter((c) => c.status === status).reduce((total, c) => total + c.amount, 0);
  const categories = {};
  claims.forEach((c) => {
    categories[c.category] = (categories[c.category] || 0) + c.amount;
  });
  return {
    total: claims.length,
    pending: claims.filter((c) => c.status === "Pending").length,
    pendingAmount: amount("Pending"),
    approved: claims.filter((c) => c.status === "Approved").length,
    approvedAmount: amount("Approved"),
    paid: claims.filter((c) => c.status === "Paid").length,
    paidAmount: amount("Paid"),
    rejected: claims.filter((c) => c.status === "Rejected").length,
    totalAmount: claims.reduce((total, c) => total + c.amount, 0),
    categories,
  };
};

const UPLOAD_DIR = path.join(__dirname, "uploads");
const RECEIPT_TYPES = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/gif": "gif",
  "application/pdf": "pdf",
};
const MAX_RECEIPT_BYTES = 5 * 1024 * 1024;

const saveReceipt = (receipt, category = "misc") => {
  if (!receipt) return null;
  const stored = storage.saveUpload({
    file: receipt,
    category,
    allowed: Object.keys(RECEIPT_TYPES),
    maxBytes: MAX_RECEIPT_BYTES,
    label: "Receipt",
  });
  return {
    name: stored.name,
    type: stored.mime,
    size: stored.bytes,
    url: stored.url,
    uploadedAt: today(),
  };
};

const receiptView = (claim) => ({
  ...claim,
  receiptUrl: claim.receipt?.url || null,
  receiptName: claim.receipt?.name || null,
  receiptType: claim.receipt?.type || null,
  receiptSize: claim.receipt?.size || 0,
});

const activeBankAccount = (id) => {
  const account = (db.bankAccounts || []).find((a) => a.id === id);
  if (!account) return { error: "Select a valid bank account", status: 400 };
  if (account.status !== "Active") return { error: "This bank account is not active", status: 400 };
  return { account };
};

const debitAccount = (account, amount) => {
  if ((Number(account.balance) || 0) < amount) {
    return `Insufficient balance in ${account.name} (${maskAccount(account.accountNumber)})`;
  }
  account.balance = (Number(account.balance) || 0) - amount;
  return null;
};

app.get("/api/expenses", (req, res) => {
  const { status = "All", q = "" } = req.query;
  const search = q.toLowerCase();
  const claims = db.expenseClaims
    .filter((c) => {
      const matchStatus = status === "All" || c.status === status;
      const matchSearch = !search || `${c.title} ${c.vendor} ${c.category} ${c.requestedBy} ${c.description || ""}`.toLowerCase().includes(search);
      return matchStatus && matchSearch;
    })
    .map(receiptView);
  const categories = (db.expenseCategories || [])
    .filter((c) => c.status === "Active")
    .map((c) => c.name)
    .sort((a, b) => a.localeCompare(b));
  const accounts = (db.bankAccounts || [])
    .filter((a) => a.status === "Active")
    .map((a) => ({
      id: a.id,
      name: a.name,
      bankName: a.bankName,
      maskedNumber: maskAccount(a.accountNumber),
      balance: Number(a.balance) || 0,
      primary: Boolean(a.primary),
    }));
  const vendors = (db.vendors || []).map((v) => v.name).sort((a, b) => a.localeCompare(b));
  res.json({ claims, summary: expenseSummary(), categories, accounts, vendors });
});

app.post("/api/expenses", (req, res) => {
  const {
    title, category, vendor, amount, requestedBy, notes, description,
    date, gstRate, baseAmount, bankAccountId, receipt,
  } = req.body;
  const label = String(title || description || "").trim();
  const total = Number(amount);
  if (!label) return res.status(400).json({ error: "Describe what the expense is for" });
  if (!Number.isFinite(total) || total <= 0) return res.status(400).json({ error: "Enter an amount above zero" });
  const chosenCategory = String(category || "General").trim();
  const known = (db.expenseCategories || []).find((c) => c.name.toLowerCase() === chosenCategory.toLowerCase());
  if (known && known.status === "Inactive") {
    return res.status(400).json({ error: "This category is inactive — pick an active category" });
  }
  const spendDate = String(date || today()).slice(0, 10);
  if (Number.isNaN(new Date(`${spendDate}T00:00:00`).getTime())) {
    return res.status(400).json({ error: "Enter a valid expense date" });
  }

  let account = null;
  if (bankAccountId) {
    const result = activeBankAccount(bankAccountId);
    if (result.error) return res.status(result.status).json({ error: result.error });
    account = result.account;
    const shortfall = debitAccount(account, total);
    if (shortfall) return res.status(400).json({ error: shortfall });
  }

  let savedReceipt = null;
  try {
    savedReceipt = saveReceipt(receipt, "expenses");
  } catch (err) {
    if (account) account.balance = (Number(account.balance) || 0) + total;
    return res.status(err.status || 400).json({ error: err.message });
  }

  const claim = {
    id: `EXP-${Math.max(...db.expenseClaims.map((c) => Number(String(c.id).split("-")[1]) || 1000)) + 1}`,
    title: label,
    category: known ? known.name : chosenCategory,
    vendor: String(vendor || "").trim() || "Not specified",
    amount: total,
    baseAmount: Number(baseAmount) || total,
    gstRate: Number(gstRate) || 0,
    gstAmount: Math.max(0, total - (Number(baseAmount) || total)),
    date: spendDate,
    requestedBy: requestedBy || "Society Admin",
    status: account ? "Paid" : "Pending",
    approvedBy: account ? (requestedBy || "Society Admin") : null,
    bankAccountId: account ? account.id : null,
    bankAccountName: account ? `${account.name} · ${account.bankName} ${maskAccount(account.accountNumber)}` : null,
    notes: notes || description || "",
    description: description || notes || "",
    receipt: savedReceipt,
    paidOn: account ? spendDate : null,
    createdAt: today(),
  };
  db.expenseClaims.unshift(claim);
  save();
  res.status(201).json(receiptView(claim));
});

const removeReceiptFile = (receipt) => {
  if (!receipt?.url) return;
  storage.deleteUpload(receipt.url);
};

const claimBody = (body, current) => {
  const label = String(body.title ?? body.description ?? current.title ?? "").trim();
  const total = body.amount === undefined || body.amount === "" ? Number(current.amount) : Number(body.amount);
  return { label, total };
};

app.patch("/api/expenses/:id", (req, res) => {
  const claim = db.expenseClaims.find((c) => c.id === req.params.id);
  if (!claim) return res.status(404).json({ error: "Expense not found" });
  const body = req.body || {};
  const isStatusChange = body.status !== undefined;

  if (body.status !== undefined && !["Approved", "Rejected", "Paid"].includes(body.status)) {
    return res.status(400).json({ error: "Invalid status" });
  }

  if (!isStatusChange) {
    const { label, total } = claimBody(body, claim);
    if (!label) return res.status(400).json({ error: "Describe what the expense is for" });
    if (!Number.isFinite(total) || total <= 0) return res.status(400).json({ error: "Enter an amount above zero" });

    let categoryName = claim.category;
    if (body.category !== undefined) {
      const chosen = String(body.category || "General").trim();
      const known = (db.expenseCategories || []).find((c) => c.name.toLowerCase() === chosen.toLowerCase());
      if (known && known.status === "Inactive") {
        return res.status(400).json({ error: "This category is inactive — pick an active category" });
      }
      categoryName = known ? known.name : chosen;
    }

    let spendDate = claim.date;
    if (body.date !== undefined) {
      spendDate = String(body.date || "").slice(0, 10);
      if (!spendDate || Number.isNaN(new Date(`${spendDate}T00:00:00`).getTime())) {
        return res.status(400).json({ error: "Enter a valid expense date" });
      }
    }

    const wasPaid = claim.status === "Paid";
    const previousAmount = Number(claim.amount) || 0;
    const previousAccountId = claim.bankAccountId;
    const previousAccount = previousAccountId
      ? (db.bankAccounts || []).find((a) => a.id === previousAccountId) || null
      : null;
    const accountChanged = body.bankAccountId !== undefined;
    let nextAccount = previousAccount;
    if (accountChanged) {
      if (body.bankAccountId) {
        const result = activeBankAccount(body.bankAccountId);
        if (result.error) return res.status(result.status).json({ error: result.error });
        nextAccount = result.account;
      } else {
        nextAccount = null;
      }
    }
    const nextPaid = accountChanged ? Boolean(nextAccount) : wasPaid;

    let refunded = null;
    const sameAccount = previousAccount && nextAccount && previousAccount.id === nextAccount.id;
    const sameAmount = previousAmount === total;
    if (wasPaid && previousAccount && (!nextPaid || !sameAccount || !sameAmount)) {
      previousAccount.balance = (Number(previousAccount.balance) || 0) + previousAmount;
      refunded = previousAccount;
    }
    if (nextPaid && nextAccount && (!wasPaid || !sameAccount || !sameAmount)) {
      const shortfall = debitAccount(nextAccount, total);
      if (shortfall) {
        if (refunded) refunded.balance = (Number(refunded.balance) || 0) - previousAmount;
        return res.status(400).json({ error: shortfall });
      }
    }

    claim.title = label;
    claim.description = body.description !== undefined ? String(body.description).trim() : claim.description;
    claim.notes = claim.description;
    claim.category = categoryName;
    if (body.vendor !== undefined) claim.vendor = String(body.vendor || "").trim() || "Not specified";
    claim.amount = total;
    if (body.baseAmount !== undefined) claim.baseAmount = Number(body.baseAmount) || total;
    if (body.gstRate !== undefined) claim.gstRate = Number(body.gstRate) || 0;
    claim.gstAmount = Math.max(0, Math.round((claim.amount - (Number(claim.baseAmount) || claim.amount)) * 100) / 100);
    claim.date = spendDate;
    if (body.requestedBy !== undefined && String(body.requestedBy).trim()) {
      claim.requestedBy = String(body.requestedBy).trim();
    }

    if (body.receipt) {
      let saved = null;
      try {
        saved = saveReceipt(body.receipt, "expenses");
      } catch (err) {
        return res.status(err.status || 400).json({ error: err.message });
      }
      removeReceiptFile(claim.receipt);
      claim.receipt = saved;
    } else if (body.removeReceipt) {
      removeReceiptFile(claim.receipt);
      claim.receipt = null;
    }

    if (accountChanged && !nextPaid) {
      claim.status = "Pending";
      claim.paidOn = null;
      claim.approvedBy = null;
      claim.bankAccountId = null;
      claim.bankAccountName = null;
    } else if (nextPaid && nextAccount) {
      claim.status = "Paid";
      claim.approvedBy = claim.approvedBy || claim.requestedBy || "Society Admin";
      claim.paidOn = claim.paidOn || today();
      claim.bankAccountId = nextAccount.id;
      claim.bankAccountName = `${nextAccount.name} · ${nextAccount.bankName} ${maskAccount(nextAccount.accountNumber)}`;
    }

    save();
    return res.json(receiptView(claim));
  }

  const status = body.status;
  const alreadyPaid = claim.status === "Paid";
  claim.status = status;
  if (status === "Paid") {
    claim.paidOn = body.paidOn || today();
    claim.approvedBy = claim.approvedBy || body.approvedBy || "Society Admin";
    if (body.bankAccountId && !alreadyPaid) {
      const result = activeBankAccount(body.bankAccountId);
      if (result.error) return res.status(result.status).json({ error: result.error });
      const shortfall = debitAccount(result.account, Number(claim.amount) || 0);
      if (shortfall) return res.status(400).json({ error: shortfall });
      claim.bankAccountId = result.account.id;
      claim.bankAccountName = `${result.account.name} · ${result.account.bankName} ${maskAccount(result.account.accountNumber)}`;
    }
    if (body.receipt) {
      try {
        claim.receipt = saveReceipt(body.receipt, "expenses") || claim.receipt;
      } catch (err) {
        return res.status(err.status || 400).json({ error: err.message });
      }
    }
  } else {
    claim.approvedBy = body.approvedBy || "Society Admin";
  }
  if (body.note) claim.notes = body.note;
  save();
  res.json(receiptView(claim));
});

app.delete("/api/expenses/:id", (req, res) => {
  const index = db.expenseClaims.findIndex((c) => c.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Expense not found" });
  const claim = db.expenseClaims[index];
  if (claim.status === "Paid" && claim.bankAccountId) {
    const account = (db.bankAccounts || []).find((a) => a.id === claim.bankAccountId);
    if (account) account.balance = (Number(account.balance) || 0) + (Number(claim.amount) || 0);
  }
  removeReceiptFile(claim.receipt);
  db.expenseClaims.splice(index, 1);
  save();
  res.json({ removed: claim.id });
});

const resolutionWithCounts = (resolution, memberId) => {
  const votes = resolution.votes || [];
  const count = (choice) => votes.filter((v) => v.choice === choice).length;
  const totalVotes = votes.length;
  return {
    ...resolution,
    votes: undefined,
    counts: { for: count("For"), against: count("Against"), abstain: count("Abstain") },
    totalVotes,
    turnout: resolution.eligible ? Math.round((totalVotes / resolution.eligible) * 100) : 0,
    userVote: memberId ? votes.find((v) => v.memberId === memberId)?.choice || null : null,
  };
};

app.get("/api/resolutions", (req, res) => {
  const memberId = req.query.memberId || "";
  const items = db.resolutions.map((r) => resolutionWithCounts(r, memberId));
  res.json({
    resolutions: items,
    summary: {
      open: items.filter((r) => r.status === "Open").length,
      passed: items.filter((r) => r.status === "Passed").length,
      rejected: items.filter((r) => r.status === "Rejected").length,
      averageTurnout: items.length ? Math.round(items.reduce((total, r) => total + r.turnout, 0) / items.length) : 0,
    },
  });
});

app.post("/api/resolutions", (req, res) => {
  const { title, description, type, closesAt } = req.body;
  if (!title) return res.status(400).json({ error: "Resolution title is required" });
  const resolution = {
    id: `RES-${Math.max(...db.resolutions.map((r) => Number(String(r.id).split("-")[1]) || 0)) + 1}`,
    title,
    description: description || "",
    type: type || "Committee",
    meetingId: null,
    openedAt: today(),
    closesAt: closesAt || today(),
    status: "Open",
    eligible: db.members.length,
    votes: [],
    closedAt: null,
  };
  db.resolutions.unshift(resolution);
  save();
  res.status(201).json(resolutionWithCounts(resolution, ""));
});

app.post("/api/resolutions/:id/vote", (req, res) => {
  const resolution = db.resolutions.find((r) => r.id === req.params.id);
  if (!resolution) return res.status(404).json({ error: "Resolution not found" });
  if (resolution.status !== "Open") return res.status(409).json({ error: "Voting has closed for this resolution" });
  const member = memberById(req.body.memberId);
  if (!member) return res.status(400).json({ error: "Select a valid member" });
  if (resolution.votes.some((v) => v.memberId === member.id)) return res.status(409).json({ error: "This member has already voted" });
  if (!["For", "Against", "Abstain"].includes(req.body.choice)) return res.status(400).json({ error: "Invalid vote" });
  resolution.votes.push({ memberId: member.id, choice: req.body.choice, at: new Date().toISOString() });
  save();
  res.json(resolutionWithCounts(resolution, member.id));
});

app.post("/api/resolutions/:id/close", (req, res) => {
  const resolution = db.resolutions.find((r) => r.id === req.params.id);
  if (!resolution) return res.status(404).json({ error: "Resolution not found" });
  if (resolution.status !== "Open") return res.status(409).json({ error: "Voting is already closed" });
  const counts = resolutionWithCounts(resolution, "").counts;
  resolution.status = counts.for > counts.against ? "Passed" : "Rejected";
  resolution.closedAt = today();
  save();
  res.json(resolutionWithCounts(resolution, ""));
});

app.get("/api/audit", (req, res) => {
  const { q = "", role = "All", limit = 150 } = req.query;
  const search = q.toLowerCase();
  const logs = (db.auditLogs || []).filter((log) => {
    const matchRole = role === "All" || log.role === role;
    const matchSearch = !search || `${log.actor} ${log.action} ${log.entity} ${log.detail}`.toLowerCase().includes(search);
    return matchRole && matchSearch;
  });
  const isFinancial = (log) => /Payment|Invoice|Expense|Reconcil/i.test(log.action);
  const isSecurity = (log) => /Visitor|Parking|Complaint/i.test(log.action);
  res.json({
    logs: logs.slice(0, Number(limit)),
    total: logs.length,
    summary: {
      financial: logs.filter(isFinancial).length,
      administrative: logs.filter((log) => !isFinancial(log) && !isSecurity(log)).length,
      security: logs.filter(isSecurity).length,
      actors: new Set(logs.map((log) => log.actor)).size,
    },
    roles: [...new Set((db.auditLogs || []).map((log) => log.role))],
  });
});

app.get("/api/buildings", (req, res) => {
  const currentPeriod = db.meta.currentPeriod;
  const flats = db.members.map((m) => {
    const invoices = db.invoices.filter((i) => i.memberId === m.id);
    const outstanding = invoices.filter((i) => i.status !== "Paid").reduce((total, i) => total + i.amount, 0);
    const invoice = invoices.find((i) => i.period === currentPeriod);
    const slot = db.parking.find((p) => p.memberId === m.id);
    const parts = m.unit.split("-");
    return {
      id: m.id,
      unit: m.unit,
      wing: m.block,
      floor: Number((parts[1] || "0").slice(0, 1)),
      unitType: m.unitType,
      area: m.area,
      name: m.name,
      type: m.type,
      phone: m.phone,
      email: m.email,
      familyMembers: m.familyMembers,
      status: m.status,
      parkingSlot: slot ? slot.code : null,
      outstanding,
      invoiceStatus: invoice ? invoice.status : "No invoice",
      since: m.since,
    };
  });

  const wings = ["A", "B", "C", "D"].map((block) => {
    const units = flats.filter((f) => f.wing === block);
    const members = db.members.filter((m) => m.block === block);
    const memberIds = new Set(members.map((m) => m.id));
    const invoices = db.invoices.filter((i) => memberIds.has(i.memberId));
    const billed = invoices.reduce((total, i) => total + i.amount, 0);
    const collected = invoices.filter((i) => i.status === "Paid").reduce((total, i) => total + i.amount, 0);
    const slots = db.parking.filter((p) => p.wing === block && p.status !== "Visitor");
    return {
      block,
      name: `${block} Wing`,
      floors: Math.max(...units.map((u) => u.floor), 0),
      units: units.length,
      residents: members.reduce((total, m) => total + m.familyMembers, 0),
      owners: members.filter((m) => m.type === "Owner").length,
      tenants: members.filter((m) => m.type === "Tenant").length,
      parkingSlots: slots.length,
      parkingAllotted: slots.filter((s) => s.status === "Allotted").length,
      billed,
      collected,
      collectionRate: billed ? Math.round((collected / billed) * 100) : 0,
      outstanding: units.reduce((total, u) => total + u.outstanding, 0),
    };
  });

  const commonAreas = [
    ...db.amenities.map((a) => ({
      id: a.id,
      name: a.name,
      description: a.description,
      capacity: a.capacity,
      hours: a.hours,
      status: a.status === "Available" ? "Open" : a.status,
      charge: a.charge,
      icon: a.icon || "sparkles",
    })),
    { id: "CA-6", name: "Children's Play Area", description: "Shaded play equipment and seating for families on the central lawn.", capacity: 30, hours: "6:00 am – 9:00 pm", status: "Open", charge: 0, icon: "sparkles" },
    { id: "CA-7", name: "Landscaped Garden", description: "Walking track, pergola seating and seasonal planting maintained by GreenScape.", capacity: 60, hours: "5:00 am – 10:00 pm", status: "Open", charge: 0, icon: "home" },
  ];

  const rules = [
    { id: "RULE-1", category: "Billing", title: "Maintenance dues", detail: "Monthly maintenance is payable by the 10th. A late fee of ₹250 applies after the due date and access to amenity bookings may be paused until dues are cleared." },
    { id: "RULE-2", category: "Noise", title: "Quiet hours", detail: "Please keep noise low between 10:00 pm and 7:00 am. Renovation work is permitted only from 9:00 am to 6:00 pm on weekdays." },
    { id: "RULE-3", category: "Pets", title: "Pets in common areas", detail: "Pets must be on a leash in all common areas. Owners are responsible for cleaning up after their pets." },
    { id: "RULE-4", category: "Parking", title: "Parking allocation", detail: "Vehicles must be parked only in allotted slots. Visitor bays are for short stays and must be recorded at the gate." },
    { id: "RULE-5", category: "Modifications", title: "Structural changes", detail: "No structural changes, grills or external paint are allowed without written committee approval. Submit plans through the society office." },
    { id: "RULE-6", category: "Guests", title: "Guest suite usage", detail: "The guest suite may be booked for a maximum of three consecutive nights. Check-in requires a valid ID and the applicable deposit." },
  ];

  const totalUnits = Math.max(db.society.units, flats.length);
  res.json({
    society: db.society,
    summary: {
      buildings: 1,
      wings: wings.length,
      floors: Math.max(...wings.map((w) => w.floors), 0),
      units: totalUnits,
      occupied: flats.length,
      vacant: Math.max(totalUnits - flats.length, 0),
      residents: flats.reduce((total, f) => total + f.familyMembers, 0),
      parkingSlots: db.parking.filter((p) => p.status !== "Visitor").length,
      commonAreas: commonAreas.length,
      collectionRate: Math.round((wings.reduce((total, w) => total + w.collected, 0) / Math.max(wings.reduce((total, w) => total + w.billed, 0), 1)) * 100),
    },
    wings,
    flats,
    commonAreas,
    rules,
  });
});

app.get("/api/access", (req, res) => {
  const users = db.users;
  const loginHistory = [...db.loginHistory].sort((a, b) => (a.at < b.at ? 1 : -1));
  res.json({
    users,
    loginHistory,
    summary: {
      total: users.length,
      active: users.filter((u) => u.status === "Active").length,
      suspended: users.filter((u) => u.status === "Suspended").length,
      invited: users.filter((u) => u.status === "Invited").length,
      mfa: users.filter((u) => u.mfa).length,
      failedLogins: loginHistory.filter((l) => l.result !== "Success").length,
    },
  });
});

app.patch("/api/access/:id", (req, res) => {
  const user = db.users.find((u) => u.id === req.params.id);
  if (!user) return res.status(404).json({ error: "User not found" });
  const action = req.body.action;
  if (action === "suspend") user.status = "Suspended";
  else if (action === "activate") user.status = "Active";
  else if (action === "reset") user.lastPasswordReset = today();
  else return res.status(400).json({ error: "Unsupported action" });
  save();
  res.json(user);
});

const ACCESS_ROLES = {
  admin: "Society Admin",
  chairman: "Chairman",
  accountant: "Accountant",
  resident: "Resident / Owner",
  tenant: "Tenant",
  security: "Security Staff",
  maintenance: "Maintenance Staff",
};

app.post("/api/access/invite", (req, res) => {
  const { name, email, phone = "", roleKey = "resident" } = req.body;
  if (!name || !email) return res.status(400).json({ error: "Name and email are required" });
  if (db.users.some((u) => u.email.toLowerCase() === String(email).toLowerCase())) {
    return res.status(409).json({ error: "A user with this email already exists" });
  }
  const nextId = Math.max(...db.users.map((u) => Number(String(u.id).split("-")[1]) || 0)) + 1;
  const user = {
    id: `USR-${nextId}`,
    name,
    email,
    phone,
    roleKey,
    role: ACCESS_ROLES[roleKey] || "Resident / Owner",
    status: "Invited",
    mfa: false,
    lastLogin: null,
    createdAt: today(),
  };
  db.users.push(user);
  save();
  res.status(201).json(user);
});

const TEAM_ROLES = {
  admin: { label: "Society Admin", access: "Full console access", group: "admin" },
  chairman: { label: "Chairman", access: "Operations & approvals", group: "admin" },
  accountant: { label: "Accountant", access: "Finance & billing", group: "admin" },
  manager: { label: "Society Manager", access: "Daily operations", group: "operations" },
  security: { label: "Security Staff", access: "Gate & visitors", group: "security" },
  maintenance: { label: "Maintenance Staff", access: "Assigned tasks", group: "operations" },
};

const teamSummary = (list) => {
  const active = list.filter((m) => m.status === "Active");
  const admins = list.filter((m) => m.roleKey === "admin").length;
  const accounts = list.filter((m) => m.roleKey === "accountant").length;
  return {
    total: list.length,
    active: active.length,
    activePct: list.length ? Math.round((active.length / list.length) * 100) : 0,
    admins,
    accounts,
    privileged: admins + accounts,
    privilegedPct: list.length ? Math.round(((admins + accounts) / list.length) * 100) : 0,
    guards: list.filter((m) => m.roleKey === "security").length,
    staff: list.filter((m) => TEAM_ROLES[m.roleKey]?.group === "operations").length,
  };
};

const ROLE_PROFILE_DEFAULTS = {
  admin: { name: "Aarav Sharma", email: "aarav.sharma@greenwood.in", phone: "+91 98201 44118", roleKey: "admin", roleLabel: "Society Admin", access: "Society admin access" },
  chairman: { name: "Meera Iyer", email: "meera.iyer@greenwood.in", phone: "+91 98765 12007", roleKey: "chairman", roleLabel: "Chairman", access: "Operations & approvals" },
  accountant: { name: "Nikhil Desai", email: "nikhil.desai@greenwood.in", phone: "+91 90040 55231", roleKey: "accountant", roleLabel: "Accountant", access: "Finance & billing" },
  resident: { name: "Arjun Chopra", email: "arjun.chopra@example.com", phone: "+91 82462 49346", roleKey: "resident", roleLabel: "Resident / Owner", access: "Personal portal" },
  tenant: { name: "Varun Reddy", email: "varun.reddy@example.com", phone: "+91 93456 70012", roleKey: "tenant", roleLabel: "Tenant", access: "Personal portal" },
  security: { name: "Ravi Kadam", email: "ravi.kadam@greenwood.in", phone: "+91 97654 22018", roleKey: "security", roleLabel: "Security Staff", access: "Gate & visitors" },
  maintenance: { name: "Ramesh Pawar", email: "ramesh.pawar@greenwood.in", phone: "+91 98901 33467", roleKey: "maintenance", roleLabel: "Maintenance Staff", access: "Assigned tasks" },
  super_admin: { name: "Platform Ops", email: "ops@monkeycode.ai", phone: "+91 90000 00001", roleKey: "super_admin", roleLabel: "Super Admin", access: "Platform access" },
};

function currentRoleKey(req) {
  const key = String(req.get("X-Role") || "admin").toLowerCase();
  return ROLE_PROFILE_DEFAULTS[key] ? key : "admin";
}

function profileView(record, roleKey) {
  const fallback = ROLE_PROFILE_DEFAULTS[roleKey] || ROLE_PROFILE_DEFAULTS.admin;
  const society = db.settings?.society?.name || "Deep-Kiran Society";
  const avatar = record?.avatarUrl || record?.photoUrl || "";
  return {
    id: record?.id || fallback.roleKey,
    name: record?.name || fallback.name,
    email: record?.email || fallback.email,
    phone: record?.phone || fallback.phone,
    roleKey,
    roleLabel: record?.roleLabel || record?.role || fallback.roleLabel,
    access: record?.access || fallback.access,
    society,
    passwordSet: Boolean(record?.passwordSet),
    avatar,
    avatarName: record?.avatarName || "",
  };
}

function findProfileRecord(roleKey) {
  const storedId = db.profiles?.[roleKey];
  if (storedId) {
    const team = (db.team || []).find((m) => m.id === storedId);
    if (team) return { record: team, source: "team" };
    const user = (db.users || []).find((u) => u.id === storedId);
    if (user) return { record: user, source: "users" };
  }
  const fallback = ROLE_PROFILE_DEFAULTS[roleKey] || ROLE_PROFILE_DEFAULTS.admin;
  const team = (db.team || []).find((m) => m.roleKey === roleKey && m.name === fallback.name)
    || (db.team || []).find((m) => m.roleKey === roleKey);
  if (team) return { record: team, source: "team" };
  const user = (db.users || []).find((u) => u.roleKey === roleKey && u.name === fallback.name)
    || (db.users || []).find((u) => u.roleKey === roleKey);
  if (user) return { record: user, source: "users" };
  const extra = db.profileExtras?.[roleKey];
  if (extra) return { record: extra, source: "extra" };
  return { record: null, source: null };
}

function rememberProfile(roleKey, record) {
  if (!record?.id) return;
  db.profiles = db.profiles || {};
  db.profiles[roleKey] = record.id;
}

function applyProfileFields(record, { name, email, phone, avatarUrl, avatarName, removePhoto }) {
  if (name !== undefined) record.name = name;
  if (email !== undefined) record.email = email;
  if (phone !== undefined) record.phone = phone;
  if (removePhoto) {
    record.avatarUrl = "";
    record.photoUrl = "";
    record.avatarName = "";
  }
  if (avatarUrl !== undefined) {
    record.avatarUrl = avatarUrl;
    record.photoUrl = avatarUrl;
    record.avatarName = avatarName || record.avatarName || "";
  }
}

app.get("/api/profile", (req, res) => {
  const roleKey = currentRoleKey(req);
  const { record } = findProfileRecord(roleKey);
  if (record) rememberProfile(roleKey, record);
  res.json(profileView(record, roleKey));
});

app.patch("/api/profile", (req, res) => {
  const roleKey = currentRoleKey(req);
  const { name, email, phone, password, confirmPassword, photo, removePhoto } = req.body || {};
  const cleanName = name !== undefined ? String(name).trim() : undefined;
  if (cleanName !== undefined && cleanName.length < 2) {
    return res.status(400).json({ error: "Full name must be at least 2 characters" });
  }
  const cleanEmail = email !== undefined ? String(email).trim().toLowerCase() : undefined;
  if (cleanEmail !== undefined && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: "Enter a valid email address" });
  }
  const cleanPhone = phone !== undefined ? String(phone).trim() : undefined;
  if (password || confirmPassword) {
    if (!password || !confirmPassword) {
      return res.status(400).json({ error: "Enter and confirm the new password" });
    }
    if (password !== confirmPassword) {
      return res.status(400).json({ error: "Passwords do not match" });
    }
    if (String(password).length < 8) {
      return res.status(400).json({ error: "Password must be at least 8 characters" });
    }
    if (!/[A-Za-z]/.test(password) || !/[0-9]/.test(password)) {
      return res.status(400).json({ error: "Password must include at least one letter and one number" });
    }
  }

  let avatarUrl;
  let avatarName;
  if (photo) {
    try {
      const saved = saveLogo(photo, "residents");
      avatarUrl = saved.url;
      avatarName = saved.name;
    } catch (err) {
      return res.status(err.status || 400).json({ error: err.message || "Could not save photo" });
    }
  }

  const photoFields = {
    name: cleanName,
    email: cleanEmail,
    phone: cleanPhone,
    avatarUrl,
    avatarName,
    removePhoto: Boolean(removePhoto) && !photo,
  };

  const found = findProfileRecord(roleKey);
  const originalName = found.record?.name;
  const originalEmail = found.record?.email;
  if (found.record) {
    applyProfileFields(found.record, photoFields);
    if (password) {
      found.record.passwordSet = true;
      found.record.mustChangePassword = false;
      found.record.passwordUpdatedAt = today();
    }
    rememberProfile(roleKey, found.record);
  } else {
    const fallback = ROLE_PROFILE_DEFAULTS[roleKey] || ROLE_PROFILE_DEFAULTS.admin;
    db.profileExtras = db.profileExtras || {};
    db.profileExtras[roleKey] = {
      id: `PRF-${roleKey}`,
      ...fallback,
      ...(db.profileExtras[roleKey] || {}),
    };
    applyProfileFields(db.profileExtras[roleKey], photoFields);
    if (password) db.profileExtras[roleKey].passwordSet = true;
  }

  if (found.source === "team") {
    const user = (db.users || []).find((u) => u.roleKey === roleKey && (u.name === originalName || u.email === originalEmail));
    if (user) applyProfileFields(user, photoFields);
  } else if (found.source === "users") {
    const team = (db.team || []).find((m) => m.roleKey === roleKey && (m.name === originalName || m.email === originalEmail));
    if (team) {
      applyProfileFields(team, photoFields);
      if (password) {
        team.passwordSet = true;
        team.mustChangePassword = false;
        team.passwordUpdatedAt = today();
      }
    }
  }

  save();
  const { record } = findProfileRecord(roleKey);
  res.json(profileView(record, roleKey));
});

app.get("/api/team", (req, res) => {
  const { search = "", role = "All", status = "All" } = req.query;
  const q = String(search).toLowerCase();
  const all = db.team || [];
  const list = all.filter((member) => {
    const matchesRole = role === "All" || member.roleKey === role;
    const matchesStatus = status === "All" || member.status === status;
    const matchesSearch =
      !q ||
      `${member.name} ${member.email} ${member.phone} ${member.roleLabel} ${member.station}`
        .toLowerCase()
        .includes(q);
    return matchesRole && matchesStatus && matchesSearch;
  });
  res.json({
    team: list,
    total: all.length,
    filtered: list.length,
    summary: teamSummary(all),
    roles: Object.entries(TEAM_ROLES).map(([key, value]) => ({ key, ...value })),
    stations: [...new Set(all.map((m) => m.station).filter(Boolean))].sort(),
  });
});

app.post("/api/team", (req, res) => {
  const {
    name, roleKey, email, phone = "", station = "Society-wide access",
    username, password, sendInvite = true,
  } = req.body || {};
  const cleanName = String(name || "").trim();
  if (cleanName.length < 2) return res.status(400).json({ error: "Member name must be at least 2 characters" });
  const role = TEAM_ROLES[roleKey];
  if (!role) return res.status(400).json({ error: "Invalid role" });
  const cleanEmail = String(email || "").trim().toLowerCase();
  if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
    return res.status(400).json({ error: "Enter a valid email address" });
  }
  const list = db.team || (db.team = []);
  if (cleanEmail && list.some((m) => m.email.toLowerCase() === cleanEmail)) {
    return res.status(400).json({ error: "A team member with this email already exists" });
  }

  const cleanUsername = String(username || "").trim().toLowerCase();
  if (!cleanUsername) return res.status(400).json({ error: "Login username is required" });
  if (!/^[a-z0-9._-]{4,32}$/.test(cleanUsername)) {
    return res.status(400).json({ error: "Username must be 4–32 characters: letters, numbers, dot, dash or underscore" });
  }
  if (list.some((m) => (m.username || "").toLowerCase() === cleanUsername)) {
    return res.status(400).json({ error: "This username is already taken" });
  }
  const cleanPassword = String(password || "");
  if (cleanPassword.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });
  if (!/[A-Za-z]/.test(cleanPassword) || !/[0-9]/.test(cleanPassword)) {
    return res.status(400).json({ error: "Password must include at least one letter and one number" });
  }

  const nextId = list.reduce((max, m) => Math.max(max, Number(String(m.id).replace("TM-", "")) || 0), 0) + 1;
  const credentials = {
    username: cleanUsername,
    passwordSet: true,
    temporaryPassword: Boolean(sendInvite),
    mustChangePassword: true,
    createdAt: today(),
  };
  const member = {
    id: `TM-${nextId}`,
    name: cleanName,
    roleKey,
    roleLabel: role.label,
    access: role.access,
    email: cleanEmail,
    phone: String(phone || "").trim(),
    station: String(station || "").trim() || "Society-wide access",
    status: sendInvite ? "Invited" : "Active",
    joined: today(),
    addedBy: "Aarav Sharma",
    ...credentials,
    inviteSentAt: sendInvite ? today() : null,
  };
  list.push(member);
  save();
  res.status(201).json({ member, summary: teamSummary(list) });
});

app.patch("/api/team/:id/credentials", (req, res) => {
  const list = db.team || [];
  const member = list.find((m) => m.id === req.params.id);
  if (!member) return res.status(404).json({ error: "Team member not found" });
  const { username, password } = req.body || {};
  if (username !== undefined) {
    const cleanUsername = String(username).trim().toLowerCase();
    if (!/^[a-z0-9._-]{4,32}$/.test(cleanUsername)) {
      return res.status(400).json({ error: "Username must be 4–32 characters: letters, numbers, dot, dash or underscore" });
    }
    if (list.some((m) => m.id !== member.id && (m.username || "").toLowerCase() === cleanUsername)) {
      return res.status(400).json({ error: "This username is already taken" });
    }
    member.username = cleanUsername;
  }
  if (password !== undefined && String(password) !== "") {
    const cleanPassword = String(password);
    if (cleanPassword.length < 8) return res.status(400).json({ error: "Password must be at least 8 characters" });
    if (!/[A-Za-z]/.test(cleanPassword) || !/[0-9]/.test(cleanPassword)) {
      return res.status(400).json({ error: "Password must include at least one letter and one number" });
    }
    member.passwordSet = true;
    member.mustChangePassword = true;
    member.passwordUpdatedAt = today();
  }
  save();
  res.json({ member, summary: teamSummary(list) });
});

app.patch("/api/team/:id", (req, res) => {
  const list = db.team || [];
  const member = list.find((m) => m.id === req.params.id);
  if (!member) return res.status(404).json({ error: "Team member not found" });
  const { name, roleKey, email, phone, station, status } = req.body || {};
  if (name !== undefined) {
    const cleanName = String(name).trim();
    if (cleanName.length < 2) return res.status(400).json({ error: "Member name must be at least 2 characters" });
    member.name = cleanName;
  }
  if (roleKey !== undefined) {
    const role = TEAM_ROLES[roleKey];
    if (!role) return res.status(400).json({ error: "Invalid role" });
    member.roleKey = roleKey;
    member.roleLabel = role.label;
    member.access = role.access;
  }
  if (email !== undefined) {
    const cleanEmail = String(email).trim().toLowerCase();
    if (cleanEmail && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: "Enter a valid email address" });
    }
    if (cleanEmail && list.some((m) => m.id !== member.id && m.email.toLowerCase() === cleanEmail)) {
      return res.status(400).json({ error: "A team member with this email already exists" });
    }
    member.email = cleanEmail;
  }
  if (phone !== undefined) member.phone = String(phone).trim();
  if (station !== undefined) member.station = String(station).trim() || "Society-wide access";
  if (status !== undefined) {
    if (!["Active", "Invited", "Suspended"].includes(status)) return res.status(400).json({ error: "Invalid status" });
    member.status = status;
  }
  save();
  res.json({ member, summary: teamSummary(list) });
});

app.delete("/api/team/:id", (req, res) => {
  const list = db.team || [];
  const idx = list.findIndex((m) => m.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: "Team member not found" });
  const [removed] = list.splice(idx, 1);
  save();
  res.json({ removed, summary: teamSummary(list) });
});

const serviceSummary = () => {
  const providers = db.serviceProviders || [];
  return {
    services: (db.services || []).length,
    providers: providers.length,
    available: providers.filter((p) => p.status === "Available").length,
    onLeave: providers.filter((p) => p.status === "On leave").length,
    dailyHelp: providers.filter((p) => p.dailyHelp === "Yes").length,
    verified: providers.filter((p) => p.verified).length,
  };
};

app.get("/api/services", (req, res) => {
  const { category = "All", q = "" } = req.query;
  const search = q.toLowerCase();
  const providers = (db.serviceProviders || []).filter((p) => {
    const matchCategory =
      category === "All" ||
      (db.services || []).find((s) => s.id === p.serviceId)?.category === category;
    const matchSearch =
      !search || `${p.name} ${p.service} ${p.phone} ${p.status}`.toLowerCase().includes(search);
    return matchCategory && matchSearch;
  });
  res.json({ services: db.services || [], providers, summary: serviceSummary() });
});

app.post("/api/services", (req, res) => {
  const { name, category = "Other", description = "", icon = "tool" } = req.body;
  if (!name) return res.status(400).json({ error: "Service name is required" });
  const nextId = Math.max(...(db.services || []).map((s) => Number(String(s.id).split("-")[1]) || 0)) + 1;
  const service = { id: `SRV-${nextId}`, name, icon, category, description, jobs: 0 };
  db.services.push(service);
  save();
  res.status(201).json(service);
});

app.post("/api/service-providers", (req, res) => {
  const { serviceId, name, phone, price = 0, priceUnit = "Per Visit", dailyHelp = "No", status = "Available" } = req.body;
  if (!serviceId || !name || !phone) return res.status(400).json({ error: "Service, name and phone are required" });
  const service = (db.services || []).find((s) => s.id === serviceId);
  if (!service) return res.status(404).json({ error: "Service not found" });
  const nextId = `SP-${String(Math.max(...db.serviceProviders.map((p) => Number(String(p.id).split("-")[1]) || 0)) + 1).padStart(3, "0")}`;
  const provider = {
    id: nextId,
    serviceId,
    service: service.name,
    name,
    phone,
    status,
    dailyHelp,
    price: Number(price) || 0,
    priceUnit,
    rating: 4.5,
    jobs: 0,
    joined: today(),
    verified: false,
  };
  db.serviceProviders.unshift(provider);
  save();
  res.status(201).json(provider);
});

app.patch("/api/service-providers/:id", (req, res) => {
  const provider = (db.serviceProviders || []).find((p) => p.id === req.params.id);
  if (!provider) return res.status(404).json({ error: "Provider not found" });
  const { serviceId, name, phone, status, dailyHelp, price, priceUnit, verified } = req.body;
  if (serviceId) {
    const service = db.services.find((s) => s.id === serviceId);
    if (!service) return res.status(404).json({ error: "Service not found" });
    provider.serviceId = serviceId;
    provider.service = service.name;
  }
  if (name) provider.name = name;
  if (phone) provider.phone = phone;
  if (status) provider.status = status;
  if (dailyHelp) provider.dailyHelp = dailyHelp;
  if (price !== undefined) provider.price = Number(price) || 0;
  if (priceUnit) provider.priceUnit = priceUnit;
  if (verified !== undefined) provider.verified = Boolean(verified);
  save();
  res.json(provider);
});

app.delete("/api/service-providers/:id", (req, res) => {
  const index = (db.serviceProviders || []).findIndex((p) => p.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Provider not found" });
  db.serviceProviders.splice(index, 1);
  save();
  res.json({ ok: true });
});

const pollWithCounts = (poll, memberId) => {
  const votes = poll.votes || [];
  const options = poll.options.map((option) => {
    const count = votes.filter((vote) => vote.optionIds.includes(option.id)).length;
    return {
      ...option,
      votes: count,
      share: votes.length ? Math.round((count / votes.length) * 100) : 0,
    };
  });
  const mine = memberId ? votes.find((vote) => vote.memberId === memberId) : null;
  return {
    ...poll,
    votes: undefined,
    options,
    totalVotes: votes.length,
    turnout: poll.eligible ? Math.round((votes.length / poll.eligible) * 100) : 0,
    userVote: mine ? mine.optionIds : null,
    leadingOption: options.length ? [...options].sort((a, b) => b.votes - a.votes)[0] : null,
  };
};

const pollIsClosed = (poll) => poll.status !== "Open";

app.get("/api/polls", (req, res) => {
  const memberId = req.query.memberId || "";
  const polls = (db.polls || []).map((poll) => pollWithCounts(poll, memberId));
  const open = polls.filter((poll) => poll.status === "Open");
  return res.json({
    polls,
    summary: {
      total: polls.length,
      open: open.length,
      closed: polls.filter((poll) => poll.status !== "Open").length,
      multipleChoice: polls.filter((poll) => poll.allowMultiple).length,
      anonymous: polls.filter((poll) => poll.anonymous).length,
      votesCast: polls.reduce((total, poll) => total + poll.totalVotes, 0),
    },
  });
});

app.post("/api/polls", (req, res) => {
  const { title, description = "", type = "Poll", startsAt, endsAt, allowMultiple = false, anonymous = false, options = [] } = req.body;
  if (!title || !String(title).trim()) return res.status(400).json({ error: "Poll title is required" });
  const labels = options.map((option) => String(option).trim()).filter(Boolean);
  if (labels.length < 2) return res.status(400).json({ error: "Add at least two options" });
  if (labels.length > 10) return res.status(400).json({ error: "A poll can have at most 10 options" });
  if (new Set(labels.map((label) => label.toLowerCase())).size !== labels.length) {
    return res.status(400).json({ error: "Options must be unique" });
  }
  const poll = {
    id: `POL-${Math.max(...(db.polls || []).map((item) => Number(String(item.id).split("-")[1]) || 0)) + 1}`,
    title: String(title).trim(),
    description,
    type: type === "Formal vote" ? "Formal vote" : "Poll",
    startsAt: startsAt || new Date().toISOString().slice(0, 16),
    endsAt: endsAt || "",
    allowMultiple: Boolean(allowMultiple),
    anonymous: Boolean(anonymous),
    status: "Open",
    createdBy: req.body.createdBy || "Society Admin",
    createdAt: today(),
    eligible: db.members.length,
    options: labels.map((label, index) => ({ id: `OPT-${index + 1}`, label })),
    votes: [],
  };
  db.polls.unshift(poll);
  save();
  res.status(201).json(pollWithCounts(poll, ""));
});

app.post("/api/polls/:id/vote", (req, res) => {
  const poll = (db.polls || []).find((item) => item.id === req.params.id);
  if (!poll) return res.status(404).json({ error: "Poll not found" });
  if (pollIsClosed(poll)) return res.status(409).json({ error: "Voting has closed for this poll" });
  const member = memberById(req.body.memberId);
  if (!member) return res.status(400).json({ error: "Select a valid member" });
  const picked = Array.isArray(req.body.optionIds) ? req.body.optionIds : [req.body.optionId].filter(Boolean);
  if (!picked.length) return res.status(400).json({ error: "Select at least one option" });
  if (!poll.allowMultiple && picked.length > 1) return res.status(400).json({ error: "This poll allows a single choice" });
  const valid = picked.every((id) => poll.options.some((option) => option.id === id));
  if (!valid) return res.status(400).json({ error: "Invalid option selected" });
  if (poll.votes.some((vote) => vote.memberId === member.id)) {
    return res.status(409).json({ error: "This member has already voted" });
  }
  poll.votes.push({ memberId: member.id, optionIds: [...new Set(picked)], at: new Date().toISOString() });
  save();
  res.json(pollWithCounts(poll, member.id));
});

app.post("/api/polls/:id/close", (req, res) => {
  const poll = (db.polls || []).find((item) => item.id === req.params.id);
  if (!poll) return res.status(404).json({ error: "Poll not found" });
  if (poll.status !== "Open") return res.status(409).json({ error: "This poll is already closed" });
  poll.status = "Closed";
  poll.closedAt = today();
  save();
  res.json(pollWithCounts(poll, ""));
});

app.delete("/api/polls/:id", (req, res) => {
  const index = (db.polls || []).findIndex((item) => item.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Poll not found" });
  db.polls.splice(index, 1);
  save();
  res.json({ ok: true });
});

const PET_SPECIES = ["Dog", "Cat", "Bird", "Other"];
const petStatus = (pet) => (pet.status === "Inactive" ? "Inactive" : "Active");

const vaccinationView = (vaccination) => {
  const due = vaccination.nextDue || "";
  const days = due ? Math.ceil((new Date(`${due}T00:00:00`) - new Date(`${today()}T00:00:00`)) / 86400000) : null;
  return {
    ...vaccination,
    daysUntilDue: days,
    state: days === null ? "None" : days < 0 ? "Overdue" : days <= 30 ? "Due soon" : "Up to date",
  };
};

const petWithVaccinations = (pet) => {
  const vaccinations = (pet.vaccinations || []).map(vaccinationView);
  const scheduled = vaccinations.filter((v) => v.nextDue).sort((a, b) => a.nextDue.localeCompare(b.nextDue));
  const upcoming = scheduled.filter((v) => (v.daysUntilDue ?? -1) >= 0);
  const next = upcoming[0] || [...scheduled].reverse()[0] || null;
  const overdue = vaccinations.filter((v) => v.state === "Overdue");
  const dueSoon = vaccinations.filter((v) => v.state === "Due soon");
  const last = [...vaccinations].filter((v) => v.date).sort((a, b) => b.date.localeCompare(a.date))[0] || null;
  const ageYears = pet.dob
    ? Math.max(0, Math.floor((new Date(`${today()}T00:00:00`) - new Date(`${pet.dob}T00:00:00`)) / (365.25 * 86400000)))
    : null;
  return {
    ...pet,
    status: petStatus(pet),
    ageYears,
    vaccinations,
    vaccinationCount: vaccinations.length,
    lastVaccination: last,
    nextVaccination: next,
    overdueCount: overdue.length,
    dueSoonCount: dueSoon.length,
    vaccineState: overdue.length ? "Overdue" : dueSoon.length ? "Due soon" : next ? "Up to date" : "None recorded",
  };
};

const petSummary = (pets) => {
  const view = pets.map(petWithVaccinations);
  return {
    total: view.length,
    active: view.filter((pet) => pet.status === "Active").length,
    dogs: view.filter((pet) => pet.species === "Dog").length,
    cats: view.filter((pet) => pet.species === "Cat").length,
    birds: view.filter((pet) => pet.species === "Bird").length,
    other: view.filter((pet) => !["Dog", "Cat", "Bird"].includes(pet.species)).length,
    dueSoon: view.filter((pet) => pet.dueSoonCount > 0 && !pet.overdueCount).length,
    overdue: view.filter((pet) => pet.overdueCount > 0).length,
    vaccinated: view.filter((pet) => pet.vaccinationCount > 0).length,
  };
};

app.get("/api/pets", (req, res) => {
  const { species = "All", q = "", status = "All" } = req.query;
  const search = q.toLowerCase();
  const pets = (db.pets || [])
    .map(petWithVaccinations)
    .filter((pet) => {
      const matchSpecies = species === "All" || pet.species === species;
      const matchStatus = status === "All" || pet.status === status;
      const matchSearch =
        !search ||
        `${pet.name} ${pet.ownerName} ${pet.unit} ${pet.breed} ${pet.colour} ${pet.species} ${pet.regNo} ${pet.microchip}`
          .toLowerCase()
          .includes(search);
      return matchSpecies && matchStatus && matchSearch;
    });
  return res.json({ pets, summary: petSummary(db.pets || []), owners: db.members.map((m) => ({ id: m.id, name: m.name, unit: m.unit })) });
});

app.post("/api/pets", (req, res) => {
  const { name, species, breed = "", colour = "", dob = "", ownerId, regNo = "", microchip = "", neutered = false, photoUrl = "", notes = "" } = req.body;
  if (!name || !String(name).trim()) return res.status(400).json({ error: "Pet name is required" });
  if (!PET_SPECIES.includes(species)) return res.status(400).json({ error: "Select a valid species" });
  const owner = memberById(ownerId);
  if (!owner) return res.status(400).json({ error: "Select a valid owner" });
  const nextId = Math.max(...(db.pets || []).map((pet) => Number(pet.id) || 0)) + 1;
  const pet = {
    id: nextId,
    name: String(name).trim(),
    species,
    breed,
    colour,
    dob,
    ownerId: owner.id,
    ownerName: owner.name,
    unit: owner.unit,
    regNo: regNo || `PET-${String(nextId).padStart(4, "0")}`,
    microchip,
    neutered: Boolean(neutered),
    photoUrl,
    status: "Active",
    notes,
    registeredAt: today(),
    vaccinations: [],
  };
  db.pets.push(pet);
  save();
  return res.status(201).json(petWithVaccinations(pet));
});

app.patch("/api/pets/:id", (req, res) => {
  const pet = (db.pets || []).find((item) => String(item.id) === req.params.id);
  if (!pet) return res.status(404).json({ error: "Pet not found" });
  const { name, species, breed, colour, dob, ownerId, regNo, microchip, neutered, photoUrl, notes, status } = req.body;
  if (species !== undefined && !PET_SPECIES.includes(species)) return res.status(400).json({ error: "Select a valid species" });
  if (ownerId !== undefined) {
    const owner = memberById(ownerId);
    if (!owner) return res.status(400).json({ error: "Select a valid owner" });
    pet.ownerId = owner.id;
    pet.ownerName = owner.name;
    pet.unit = owner.unit;
  }
  if (name !== undefined && String(name).trim()) pet.name = String(name).trim();
  if (species !== undefined) pet.species = species;
  if (breed !== undefined) pet.breed = breed;
  if (colour !== undefined) pet.colour = colour;
  if (dob !== undefined) pet.dob = dob;
  if (regNo !== undefined && String(regNo).trim()) pet.regNo = String(regNo).trim();
  if (microchip !== undefined) pet.microchip = microchip;
  if (neutered !== undefined) pet.neutered = Boolean(neutered);
  if (photoUrl !== undefined) pet.photoUrl = photoUrl;
  if (notes !== undefined) pet.notes = notes;
  if (status !== undefined && ["Active", "Inactive"].includes(status)) pet.status = status;
  save();
  return res.json(petWithVaccinations(pet));
});

app.delete("/api/pets/:id", (req, res) => {
  const index = (db.pets || []).findIndex((item) => String(item.id) === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Pet not found" });
  db.pets.splice(index, 1);
  save();
  return res.json({ ok: true });
});

app.post("/api/pets/:id/vaccinations", (req, res) => {
  const pet = (db.pets || []).find((item) => String(item.id) === req.params.id);
  if (!pet) return res.status(404).json({ error: "Pet not found" });
  const { name, date, nextDue = "", vet = "" } = req.body;
  if (!name || !String(name).trim()) return res.status(400).json({ error: "Vaccine name is required" });
  if (!date) return res.status(400).json({ error: "Vaccination date is required" });
  pet.vaccinations = pet.vaccinations || [];
  const nextNumber = Math.max(...(db.pets || []).flatMap((item) => (item.vaccinations || []).map((v) => Number(String(v.id).split("-")[1]) || 0)), 0) + 1;
  pet.vaccinations.push({ id: `VAC-${nextNumber}`, name: String(name).trim(), date, nextDue, vet });
  save();
  return res.status(201).json(petWithVaccinations(pet));
});

app.delete("/api/pets/:id/vaccinations/:vacId", (req, res) => {
  const pet = (db.pets || []).find((item) => String(item.id) === req.params.id);
  if (!pet) return res.status(404).json({ error: "Pet not found" });
  const before = (pet.vaccinations || []).length;
  pet.vaccinations = (pet.vaccinations || []).filter((v) => v.id !== req.params.vacId);
  if (pet.vaccinations.length === before) return res.status(404).json({ error: "Vaccination record not found" });
  save();
  return res.json(petWithVaccinations(pet));
});

const ACCOUNT_TYPES = ["Current", "Savings", "Cash credit", "Escrow"];
const maskAccount = (number) => {
  const digits = String(number || "");
  return digits.length > 4 ? `••••${digits.slice(-4)}` : digits;
};

const bankSummary = (accounts) => {
  const primary = accounts.find((a) => a.primary);
  return {
    total: accounts.length,
    active: accounts.filter((a) => a.status === "Active").length,
    balance: accounts.reduce((sum, a) => sum + (Number(a.balance) || 0), 0),
    openingBalance: accounts.reduce((sum, a) => sum + (Number(a.openingBalance) || 0), 0),
    banks: new Set(accounts.map((a) => a.bankName)).size,
    primary: primary
      ? { id: primary.id, name: primary.name, bankName: primary.bankName, type: primary.type, maskedNumber: maskAccount(primary.accountNumber) }
      : null,
  };
};

const bankAccountView = (account) => ({
  ...account,
  maskedNumber: maskAccount(account.accountNumber),
  balance: Number(account.balance) || 0,
  openingBalance: Number(account.openingBalance) || 0,
  upiId: account.upiId || "",
});

app.get("/api/bank-accounts", (req, res) => {
  const { q = "", bank = "All", status = "All" } = req.query;
  const search = q.toLowerCase();
  const accounts = (db.bankAccounts || [])
    .map(bankAccountView)
    .filter((a) => {
      const matchBank = bank === "All" || a.bankName === bank;
      const matchStatus = status === "All" || a.status === status;
      const matchSearch =
        !search ||
        `${a.name} ${a.bankName} ${a.branch} ${a.type} ${a.ifsc} ${a.accountNumber} ${a.description}`
          .toLowerCase()
          .includes(search);
      return matchBank && matchStatus && matchSearch;
    });
  return res.json({
    accounts,
    summary: bankSummary(db.bankAccounts || []),
    banks: [...new Set((db.bankAccounts || []).map((a) => a.bankName))].sort(),
  });
});

const validateAccount = (body, res) => {
  const required = [
    ["name", "Account name is required"],
    ["accountNumber", "Account number is required"],
    ["bankName", "Bank name is required"],
    ["ifsc", "IFSC code is required"],
  ];
  for (const [field, message] of required) {
    if (!String(body[field] || "").trim()) {
      res.status(400).json({ error: message });
      return false;
    }
  }
  if (!/^[A-Z]{4}0[A-Z0-9]{6}$/i.test(String(body.ifsc).trim())) {
    res.status(400).json({ error: "Enter a valid IFSC code (e.g. HDFC0000123)" });
    return false;
  }
  if (!/^\d{6,18}$/.test(String(body.accountNumber).replace(/\s/g, ""))) {
    res.status(400).json({ error: "Account number must be 6 to 18 digits" });
    return false;
  }
  return true;
};

app.post("/api/bank-accounts", (req, res) => {
  if (!validateAccount(req.body, res)) return;
  const {
    name, accountNumber, bankName, ifsc, branch = "", type = "Current",
    description = "", primary = false, openingBalance = 0, upiId = "",
  } = req.body;
  const number = String(accountNumber).replace(/\s/g, "");
  if ((db.bankAccounts || []).some((a) => a.accountNumber === number)) {
    return res.status(409).json({ error: "This account number already exists" });
  }
  const nextId = `BA-${Math.max(...(db.bankAccounts || []).map((a) => Number(String(a.id).split("-")[1]) || 0)) + 1}`;
  const opening = Number(openingBalance) || 0;
  const account = {
    id: nextId,
    name: String(name).trim(),
    accountNumber: number,
    bankName: String(bankName).trim(),
    ifsc: String(ifsc).trim().toUpperCase(),
    branch: String(branch).trim(),
    type: ACCOUNT_TYPES.includes(type) ? type : "Current",
    description: String(description).trim(),
    upiId: String(upiId || "").trim().toLowerCase(),
    primary: Boolean(primary),
    openingBalance: opening,
    balance: opening,
    status: "Active",
    openedOn: today(),
    createdAt: today(),
  };
  db.bankAccounts = db.bankAccounts || [];
  if (account.primary) db.bankAccounts = db.bankAccounts.map((a) => ({ ...a, primary: false }));
  db.bankAccounts.push(account);
  save();
  return res.status(201).json(bankAccountView(account));
});

app.patch("/api/bank-accounts/:id", (req, res) => {
  const account = (db.bankAccounts || []).find((a) => a.id === req.params.id);
  if (!account) return res.status(404).json({ error: "Bank account not found" });
  const { name, accountNumber, bankName, ifsc, branch, type, description, primary, status, upiId } = req.body;
  if (!validateAccount({ ...account, ...req.body }, res)) return;
  if (accountNumber !== undefined) {
    const number = String(accountNumber).replace(/\s/g, "");
    if ((db.bankAccounts || []).some((a) => a.id !== account.id && a.accountNumber === number)) {
      return res.status(409).json({ error: "This account number already exists" });
    }
    account.accountNumber = number;
  }
  if (name !== undefined) account.name = String(name).trim();
  if (bankName !== undefined) account.bankName = String(bankName).trim();
  if (ifsc !== undefined) account.ifsc = String(ifsc).trim().toUpperCase();
  if (branch !== undefined) account.branch = String(branch).trim();
  if (type !== undefined && ACCOUNT_TYPES.includes(type)) account.type = type;
  if (description !== undefined) account.description = String(description).trim();
  if (upiId !== undefined) account.upiId = String(upiId).trim().toLowerCase();
  if (status !== undefined && ["Active", "Dormant", "Closed"].includes(status)) account.status = status;
  if (primary !== undefined) {
    account.primary = Boolean(primary);
    if (account.primary) {
      db.bankAccounts = db.bankAccounts.map((a) => (a.id === account.id ? a : { ...a, primary: false }));
    }
  }
  save();
  return res.json(bankAccountView(account));
});

app.delete("/api/bank-accounts/:id", (req, res) => {
  const index = (db.bankAccounts || []).findIndex((a) => a.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: "Bank account not found" });
  if ((db.bankAccounts || []).length === 1) {
    return res.status(409).json({ error: "At least one bank account must remain" });
  }
  const [removed] = db.bankAccounts.splice(index, 1);
  if (removed.primary && db.bankAccounts.length) db.bankAccounts[0].primary = true;
  save();
  return res.json({ ok: true });
});

app.post("/api/bank-accounts/:id/primary", (req, res) => {
  const account = (db.bankAccounts || []).find((a) => a.id === req.params.id);
  if (!account) return res.status(404).json({ error: "Bank account not found" });
  db.bankAccounts = db.bankAccounts.map((a) => ({ ...a, primary: a.id === account.id }));
  save();
  return res.json(bankAccountView(db.bankAccounts.find((a) => a.id === account.id)));
});

function upiPayload({ payee, name, amount, note, accountNumber, ifsc }) {
  const params = new URLSearchParams();
  params.set("pa", payee);
  params.set("pn", name || "Deep-Kiran Society");
  params.set("cu", "INR");
  if (amount) params.set("am", Number(amount).toFixed(2));
  if (note) params.set("tn", String(note).slice(0, 50));
  if (accountNumber) params.set("tr", String(accountNumber).slice(-12));
  if (ifsc) params.set("mc", "0000");
  return `upi://pay?${params.toString()}`;
}

app.get("/api/payment-qr", (req, res) => {
  const amount = Number(req.query.amount) || 0;
  const note = String(req.query.note || "").trim();
  const accountId = String(req.query.accountId || "");
  const accounts = db.bankAccounts || [];
  const account = (accountId && accounts.find((a) => a.id === accountId))
    || accounts.find((a) => a.primary)
    || accounts.find((a) => a.status === "Active")
    || accounts[0]
    || null;
  const society = db.settings?.society || {};
  const payee = account?.upiId || db.settings?.payments?.upiId || "deepkiran@society";
  const name = society.name || "Deep-Kiran Society";
  const payload = upiPayload({
    payee,
    name,
    amount: amount > 0 ? amount : undefined,
    note: note || `${name} maintenance`,
    accountNumber: account?.accountNumber,
    ifsc: account?.ifsc,
  });
  res.json({
    payload,
    payee,
    name,
    amount: amount > 0 ? amount : null,
    note: note || `${name} maintenance`,
    account: account ? {
      id: account.id,
      name: account.name,
      bankName: account.bankName,
      ifsc: account.ifsc,
      maskedNumber: maskAccount(account.accountNumber),
      upiId: account.upiId || payee,
      branch: account.branch || "",
    } : null,
    accounts: accounts.filter((a) => a.status === "Active").map((a) => ({
      id: a.id,
      name: a.name,
      bankName: a.bankName,
      ifsc: a.ifsc,
      maskedNumber: maskAccount(a.accountNumber),
      upiId: a.upiId || "",
      primary: Boolean(a.primary),
    })),
  });
});

const UPLOAD_ROLES = new Set(["admin", "superadmin", "chairman", "accountant", "secretary", "maintenance", "security"]);
const BACKUP_ROLES = new Set(["admin", "superadmin", "chairman"]);

function roleKeyOf(req) {
  return String(req.get("X-Role") || "admin").toLowerCase();
}

function guardRoles(req, res, roles) {
  if (roles.has(roleKeyOf(req))) return true;
  res.status(403).json({ error: "You do not have permission for this action" });
  return false;
}

app.post("/api/uploads", (req, res) => {
  if (!guardRoles(req, res, UPLOAD_ROLES)) return;
  try {
    const category = req.body?.category;
    const files = Array.isArray(req.body?.files) ? req.body.files : req.body?.file ? [req.body.file] : [];
    const saved = storage.saveUploads({ files, category, label: "File", limit: 10 });
    if (!saved.length) return res.status(400).json({ error: "Choose at least one file to upload" });
    res.status(201).json({ files: saved });
  } catch (err) {
    res.status(err.status || 400).json({ error: err.message || "Upload failed" });
  }
});

app.delete("/api/uploads", (req, res) => {
  if (!guardRoles(req, res, UPLOAD_ROLES)) return;
  const url = req.body?.url || req.query.url;
  const removed = storage.deleteUpload(url);
  res.json({ ok: removed, url });
});

app.get("/api/backups", (req, res) => {
  if (!guardRoles(req, res, BACKUP_ROLES)) return;
  res.json({ backups: storage.listBackups() });
});

app.post("/api/backups", (req, res) => {
  if (!guardRoles(req, res, BACKUP_ROLES)) return;
  try {
    const backup = storage.createBackup(req.body?.note || "");
    res.status(201).json({ backup, backups: storage.listBackups() });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Backup failed" });
  }
});

app.get("/api/backups/:id/download", (req, res) => {
  if (!guardRoles(req, res, BACKUP_ROLES)) return;
  try {
    const archive = storage.backupArchivePath(req.params.id);
    res.download(archive, safeHeaderFilename(`deep-kiran-backup-${req.params.id}.tar.gz`, "deep-kiran-backup.tar.gz"));
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Backup is not available" });
  }
});

app.delete("/api/backups/:id", (req, res) => {
  if (!guardRoles(req, res, BACKUP_ROLES)) return;
  try {
    storage.deleteBackup(req.params.id);
    res.json({ ok: true, backups: storage.listBackups() });
  } catch (err) {
    res.status(err.status || 404).json({ error: err.message || "Backup not found" });
  }
});

const distPath = require("path").join(__dirname, "..", "dist");
app.use("/uploads", express.static(UPLOAD_DIR));
app.use(express.static(distPath));
app.use((req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  const indexFile = require("path").join(distPath, "index.html");
  if (require("fs").existsSync(indexFile)) return res.sendFile(indexFile);
  next();
});

app.use((err, req, res, next) => {
  if (res.headersSent) return next(err);
  if (err?.type === "entity.too.large") {
    return res.status(413).json({ error: "Uploaded file is too large" });
  }
  return res.status(err?.status || 500).json({ error: err?.message || "Server error" });
});

const PORT = process.env.PORT || 3001;
app.listen(PORT, () => console.log(`Society API running on http://localhost:${PORT}`));
