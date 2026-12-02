import { useState } from "react";
import { inr } from "../utils";

function smoothPath(points) {
  if (points.length < 2) return "";
  let d = `M ${points[0][0]} ${points[0][1]}`;
  for (let i = 0; i < points.length - 1; i++) {
    const [x0, y0] = points[i];
    const [x1, y1] = points[i + 1];
    const cx = (x0 + x1) / 2;
    d += ` C ${cx} ${y0}, ${cx} ${y1}, ${x1} ${y1}`;
  }
  return d;
}

export function Sparkline({ values = [], color = "#1a8a9c", width = 110, height = 38 }) {
  if (!values.length) return null;
  const max = Math.max(...values);
  const min = Math.min(...values);
  const span = max - min || 1;
  const points = values.map((v, i) => [
    (i / Math.max(1, values.length - 1)) * width,
    height - 3 - ((v - min) / span) * (height - 8),
  ]);
  const line = smoothPath(points);
  const area = `${line} L ${width} ${height} L 0 ${height} Z`;
  const id = `spark-${color.replace("#", "")}`;
  return (
    <svg width={width} height={height} className="sparkline" viewBox={`0 0 ${width} ${height}`}>
      <defs>
        <linearGradient id={id} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity="0.22" />
          <stop offset="100%" stopColor={color} stopOpacity="0" />
        </linearGradient>
      </defs>
      <path d={area} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" />
      <circle cx={points[points.length - 1][0]} cy={points[points.length - 1][1]} r="2.6" fill={color} />
    </svg>
  );
}

export function TrendChart({ data = [], height = 280 }) {
  const [hover, setHover] = useState(null);
  const W = 780;
  const H = height;
  const pad = { l: 58, r: 18, t: 20, b: 34 };
  const plotW = W - pad.l - pad.r;
  const plotH = H - pad.t - pad.b;
  const max = Math.max(...data.map((d) => Math.max(d.billed, d.collected)), 1) * 1.12;
  const step = data.length > 1 ? plotW / (data.length - 1) : plotW;

  const x = (i) => pad.l + step * i;
  const y = (v) => pad.t + plotH - (v / max) * plotH;

  const collectedPoints = data.map((d, i) => [x(i), y(d.collected)]);
  const billedPoints = data.map((d, i) => [x(i), y(d.billed)]);

  const collectedLine = smoothPath(collectedPoints);
  const billedLine = smoothPath(billedPoints);
  const areaPath = `${collectedLine} L ${x(data.length - 1)} ${pad.t + plotH} L ${pad.l} ${pad.t + plotH} Z`;

  const ticks = [0, 0.25, 0.5, 0.75, 1];

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const idx = Math.round((px - pad.l) / step);
    setHover(Math.max(0, Math.min(data.length - 1, idx)));
  };

  return (
    <div className="chart-shell">
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="chart"
        onMouseMove={onMove}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <linearGradient id="collectedFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#1a8a9c" stopOpacity="0.28" />
            <stop offset="100%" stopColor="#1a8a9c" stopOpacity="0.01" />
          </linearGradient>
        </defs>
        {ticks.map((t) => {
          const val = max * t;
          const yy = pad.t + plotH - t * plotH;
          return (
            <g key={t}>
              <line x1={pad.l} x2={W - pad.r} y1={yy} y2={yy} className="grid-line" />
              <text x={pad.l - 12} y={yy + 4} textAnchor="end" className="axis-text">
                {inr(val, true)}
              </text>
            </g>
          );
        })}
        {data.map((d, i) => (
          <text key={d.period} x={x(i)} y={H - 10} textAnchor="middle" className="axis-text">
            {d.label}
          </text>
        ))}

        <path d={areaPath} fill="url(#collectedFill)" />
        <path d={billedLine} fill="none" stroke="#e0b04a" strokeWidth="2" strokeDasharray="5 5" />
        <path d={collectedLine} fill="none" stroke="#1a8a9c" strokeWidth="2.6" strokeLinecap="round" />

        {data.map((d, i) => (
          <g key={`dot-${d.period}`}>
            <circle cx={x(i)} cy={y(d.collected)} r={hover === i ? 5 : 3.4} fill="#fff" stroke="#1a8a9c" strokeWidth="2.4" />
            {hover === i && (
              <>
                <line x1={x(i)} x2={x(i)} y1={pad.t} y2={pad.t + plotH} className="hover-line" />
                <circle cx={x(i)} cy={y(d.billed)} r="3.2" fill="#e0b04a" />
              </>
            )}
          </g>
        ))}
      </svg>

      {hover != null && (
        <div
          className="chart-tip"
          style={{
            left: `${((pad.l + step * hover) / W) * 100}%`,
            top: "8%",
          }}
        >
          <p className="tip-label">{data[hover].label} 2026</p>
          <div className="tip-row">
            <i style={{ background: "#1a8a9c" }} /> Collected
            <strong>{inr(data[hover].collected)}</strong>
          </div>
          <div className="tip-row">
            <i style={{ background: "#e0b04a" }} /> Billed
            <strong>{inr(data[hover].billed)}</strong>
          </div>
          <div className="tip-row muted">Collection rate {data[hover].rate}%</div>
        </div>
      )}
    </div>
  );
}

const DONUT_COLORS = ["#1a8a9c", "#5bb8c6", "#e0b04a", "#7ec8d4", "#8aa3b0", "#c5d6dc"];

export function Donut({ data = [], centerLabel = "Total", centerValue, size = 200, thickness = 24 }) {
  const total = data.reduce((s, d) => s + d.value, 0) || 1;
  const r = (size - thickness) / 2;
  const c = 2 * Math.PI * r;
  let offset = 0;

  return (
    <div className="donut-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#e8f1f4" strokeWidth={thickness} />
        {data.map((d, i) => {
          const len = (d.value / total) * c;
          const dash = `${Math.max(len - 3, 0)} ${c - Math.max(len - 3, 0)}`;
          const el = (
            <circle
              key={d.label}
              cx={size / 2}
              cy={size / 2}
              r={r}
              fill="none"
              stroke={d.color || DONUT_COLORS[i % DONUT_COLORS.length]}
              strokeWidth={thickness}
              strokeDasharray={dash}
              strokeDashoffset={-offset}
              strokeLinecap="round"
              transform={`rotate(-90 ${size / 2} ${size / 2})`}
            />
          );
          offset += len;
          return el;
        })}
      </svg>
      <div className="donut-center">
        <span>{centerLabel}</span>
        <strong>{centerValue ?? inr(total, true)}</strong>
      </div>
    </div>
  );
}

export function Legend({ items }) {
  return (
    <ul className="legend">
      {items.map((item, i) => (
        <li key={item.label}>
          <i style={{ background: item.color || DONUT_COLORS[i % DONUT_COLORS.length] }} />
          <span>{item.label}</span>
          <em>{item.value}</em>
        </li>
      ))}
    </ul>
  );
}

export function BlockBars({ data = [] }) {
  const W = 380;
  const H = 200;
  const pad = { l: 12, r: 12, t: 16, b: 26 };
  const plotH = H - pad.t - pad.b;
  const max = Math.max(...data.map((d) => d.billed), 1);
  const groupW = (W - pad.l - pad.r) / data.length;
  const barW = 20;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart chart-bars">
      {data.map((d, i) => {
        const cx = pad.l + groupW * i + groupW / 2;
        const billedH = (d.billed / max) * plotH;
        const collectedH = (d.collected / max) * plotH;
        return (
          <g key={d.block}>
            <rect x={cx - barW - 3} y={pad.t + plotH - billedH} width={barW} height={billedH} rx="4" fill="#dce8ec" />
            <rect x={cx + 3} y={pad.t + plotH - collectedH} width={barW} height={collectedH} rx="4" fill="#1a8a9c" />
            <text x={cx} y={H - 8} textAnchor="middle" className="axis-text">
              Block {d.block}
            </text>
            <text x={cx} y={pad.t + plotH - Math.max(billedH, collectedH) - 6} textAnchor="middle" className="bar-value">
              {d.rate}%
            </text>
          </g>
        );
      })}
    </svg>
  );
}

export function MiniBars({ items = [] }) {
  const max = Math.max(...items.map((i) => i.value), 1);
  return (
    <div className="mini-bars">
      {items.map((item, i) => (
        <div className="mini-bar-row" key={item.label}>
          <div className="mini-bar-head">
            <span>{item.label}</span>
            <strong>{item.display ?? item.value}</strong>
          </div>
          <div className="mini-bar-track">
            <span
              style={{
                width: `${Math.max(4, (item.value / max) * 100)}%`,
                background: DONUT_COLORS[i % DONUT_COLORS.length],
              }}
            />
          </div>
        </div>
      ))}
    </div>
  );
}
