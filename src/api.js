const API_BASE = (typeof window !== "undefined" && window.__DK_API__) || import.meta.env.VITE_API_BASE || "";

function apiUrl(path) {
  if (/^https?:\/\//i.test(path)) return path;
  return `${API_BASE}${path}`;
}

function roleHeader() {
  const role = typeof window !== "undefined" ? window.localStorage.getItem("gh-role") || "admin" : "admin";
  return { "X-Role": role };
}

export async function apiGet(path) {
  const res = await fetch(apiUrl(path), { headers: roleHeader() });
  if (!res.ok) throw new Error((await res.json().catch(() => ({}))).error || "Request failed");
  return res.json();
}

export async function apiSend(path, body, method = "POST") {
  const res = await fetch(apiUrl(path), {
    method,
    headers: { "Content-Type": "application/json", ...roleHeader() },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || "Request failed");
    err.errors = data.errors;
    throw err;
  }
  return data;
}

export function downloadPaymentReceipt(payment) {
  if (!payment?.id && !payment?.receiptUrl) return false;
  const a = document.createElement("a");
  a.href = apiUrl(`/api/payments/${encodeURIComponent(payment.id)}/receipt`);
  a.download = payment.receiptName || `${payment.id || "payment"}-receipt.pdf`;
  a.rel = "noopener";
  document.body.appendChild(a);
  a.click();
  a.remove();
  return true;
}
