import { useEffect, useMemo, useState } from "react";
import { apiGet } from "../api";
import { inr } from "../utils";
import Icon from "./Icons";
import { Button, Select } from "./UI";

const qrSrc = (payload, size = 220) =>
  `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&ecc=M&margin=8&data=${encodeURIComponent(payload)}`;

export default function PaymentQr({ amount, note, accountId, compact = false, lockAccount = false }) {
  const [data, setData] = useState(null);
  const [selected, setSelected] = useState(accountId || "");
  const [copied, setCopied] = useState("");

  useEffect(() => {
    if (accountId && accountId !== selected) setSelected(accountId);
  }, [accountId]);

  useEffect(() => {
    const params = new URLSearchParams();
    if (amount) params.set("amount", String(amount));
    if (note) params.set("note", note);
    const id = selected || accountId;
    if (id) params.set("accountId", id);
    apiGet(`/api/payment-qr?${params.toString()}`)
      .then((next) => {
        setData(next);
        if (!selected && next.account?.id) setSelected(next.account.id);
      })
      .catch(() => {});
  }, [amount, note, selected, accountId]);

  const payload = data?.payload || "";
  const account = useMemo(
    () => (data?.accounts || []).find((a) => a.id === selected) || data?.account,
    [data, selected]
  );

  const copy = async (value, key) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(key);
      setTimeout(() => setCopied(""), 1600);
    } catch {
      setCopied("");
    }
  };

  const download = () => {
    if (!payload) return;
    const a = document.createElement("a");
    a.href = qrSrc(payload, 480);
    a.download = `deep-kiran-upi-qr.png`;
    a.target = "_blank";
    a.rel = "noreferrer";
    a.click();
  };

  if (!data) {
    return (
      <div className="pay-qr is-loading">
        <span className="pay-qr-mark"><Icon name="qr" size={18} /></span>
        <p>Preparing society UPI QR…</p>
      </div>
    );
  }

  return (
    <div className={`pay-qr ${compact ? "is-compact" : ""}`}>
      <div className="pay-qr-visual">
        <img src={qrSrc(payload)} alt="UPI payment QR code" width="180" height="180" />
        <span>Scan with any UPI app</span>
      </div>
      <div className="pay-qr-meta">
        <h4>Pay to society account</h4>
        {!lockAccount && (data.accounts || []).length > 1 && (
          <Select value={selected} onChange={(e) => setSelected(e.target.value)}>
            {data.accounts.map((a) => (
              <option key={a.id} value={a.id}>
                {a.name} · {a.bankName}{a.primary ? " (Primary)" : ""}
              </option>
            ))}
          </Select>
        )}
        <dl>
          <div>
            <dt>UPI ID</dt>
            <dd>
              <code>{account?.upiId || data.payee}</code>
              <button type="button" onClick={() => copy(account?.upiId || data.payee, "upi")}>
                <Icon name="copy" size={13} /> {copied === "upi" ? "Copied" : "Copy"}
              </button>
            </dd>
          </div>
          <div>
            <dt>Bank</dt>
            <dd>{account ? `${account.bankName} · ${account.maskedNumber}` : "Society collection account"}</dd>
          </div>
          {account?.ifsc && (
            <div>
              <dt>IFSC</dt>
              <dd className="mono">{account.ifsc}</dd>
            </div>
          )}
          {amount > 0 && (
            <div>
              <dt>Amount</dt>
              <dd><strong>{inr(amount)}</strong></dd>
            </div>
          )}
        </dl>
        <div className="pay-qr-actions">
          <Button type="button" variant="primary" icon="wallet" onClick={() => { if (payload) window.location.href = payload; }}>
            Pay in UPI app
          </Button>
          <Button type="button" variant="outline" icon="download" onClick={download}>Download QR</Button>
          <Button type="button" variant="ghost" icon="copy" onClick={() => copy(payload, "link")}>
            {copied === "link" ? "UPI link copied" : "Copy UPI link"}
          </Button>
        </div>
      </div>
    </div>
  );
}
