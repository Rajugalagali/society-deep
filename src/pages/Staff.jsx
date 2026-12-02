import { useState } from "react";
import { fmtDate, inr, useFetch } from "../utils";
import { useRole } from "../RoleContext";
import Icon from "../components/Icons";
import {
  Avatar, Badge, Button, Card, EmptyState, LoadingBlock, PageHeader,
  ProgressBar, StatCard, Tabs, useToast,
} from "../components/UI";

export default function Staff() {
  const toast = useToast();
  const { role } = useRole();
  const [tab, setTab] = useState("Staff");
  const { data, loading } = useFetch("/api/staff");
  const staff = data?.staff || [];
  const vendors = data?.vendors || [];
  const summary = data?.summary || { total: 0, onDuty: 0, attendance: 0, payroll: 0, vendors: 0, pendingBills: 0, vendorDues: 0 };
  const canPay = ["admin", "accountant", "chairman"].includes(role.key);

  return (
    <div className="page">
      <PageHeader
        eyebrow="People & partners"
        title="Staff & vendors"
        description="Society employees, duty rosters, attendance and vendor contracts with outstanding bills."
      >
        <Button variant="outline" icon="download" onClick={() => toast("Attendance report exported")}>Export report</Button>
      </PageHeader>

      <div className="stat-grid stat-grid-tight">
        <StatCard label="Team size" value={summary.total} tone="blue" icon="users" sub={`${summary.onDuty} on duty right now`} />
        <StatCard label="Avg attendance" value={`${summary.attendance}%`} tone="green" icon="check" sub="Last 30 days" />
        <StatCard label="Monthly payroll" value={inr(summary.payroll)} tone="violet" icon="wallet" sub="Salaries before deductions" />
        <StatCard label="Vendor dues" value={inr(summary.vendorDues)} tone="amber" icon="receipt" sub={`${summary.pendingBills} bills pending`} />
      </div>

      <Card bodyClass="flush">
        <div className="toolbar toolbar-wrap">
          <Tabs
            value={tab}
            onChange={setTab}
            items={[
              { key: "Staff", label: "Staff", count: staff.length },
              { key: "Vendors", label: "Vendors", count: vendors.length },
            ]}
          />
          <span className="muted small">Duty roster synced with the security desk</span>
        </div>

        {loading && !data ? (
          <div className="pad"><LoadingBlock rows={7} /></div>
        ) : tab === "Staff" ? (
          !staff.length ? (
            <EmptyState icon="users" title="No staff records" />
          ) : (
            <div className="table-wrap">
              <table className="table table-hover">
                <thead>
                  <tr>
                    <th>Employee</th>
                    <th>Role</th>
                    <th>Shift</th>
                    <th>Joined</th>
                    <th className="att-cell">Attendance</th>
                    <th className="right">Salary</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {staff.map((s) => (
                    <tr key={s.id}>
                      <td>
                        <div className="cell-person">
                          <Avatar name={s.name} size={32} />
                          <div>
                            <strong>{s.name}</strong>
                            <span className="mono">{s.phone}</span>
                          </div>
                        </div>
                      </td>
                      <td>{s.role}</td>
                      <td className="muted">{s.shift}</td>
                      <td className="mono">{s.joined}</td>
                      <td className="att-cell">
                        <div className="attendance">
                          <ProgressBar value={s.attendance} tone={s.attendance >= 95 ? "green" : s.attendance >= 90 ? "amber" : "red"} />
                          <span>{s.attendance}%</span>
                        </div>
                      </td>
                      <td className="right mono">{inr(s.salary)}</td>
                      <td><Badge tone={s.status === "On duty" ? "green" : "amber"} dot>{s.status}</Badge></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        ) : !vendors.length ? (
          <EmptyState icon="building" title="No vendors" />
        ) : (
          <div className="vendor-grid">
            {vendors.map((v) => (
              <article key={v.id} className="vendor-card">
                <div className="vendor-top">
                  <span className="vendor-mark"><Icon name="building" size={19} /></span>
                  <Badge tone={v.status === "Active" ? "green" : "amber"} dot>{v.status}</Badge>
                </div>
                <h3>{v.name}</h3>
                <p>{v.service}</p>
                <div className="vendor-meta">
                  <span><Icon name="calendar" size={14} /> Contract till {fmtDate(v.contractEnd)}</span>
                  <span><Icon name="phone" size={14} /> {v.phone}</span>
                </div>
                <div className="vendor-foot">
                  <div>
                    <span className="vendor-label">Outstanding</span>
                    <strong>{v.amount ? inr(v.amount) : "Settled"}</strong>
                    <small>{v.pendingBills} pending bill{v.pendingBills === 1 ? "" : "s"}</small>
                  </div>
                  <div className="vendor-right">
                    <span className="vendor-rating"><Icon name="sparkles" size={14} /> {v.rating}</span>
                    {canPay && v.pendingBills > 0 ? (
                      <Button size="sm" variant="subtle" icon="wallet" onClick={() => toast(`Payment scheduled for ${v.name}`)}>Pay</Button>
                    ) : (
                      <Button size="sm" variant="ghost" icon="eye" onClick={() => toast(`Opened ${v.name} contract`)}>Contract</Button>
                    )}
                  </div>
                </div>
              </article>
            ))}
          </div>
        )}
      </Card>

      <div className="split-grid">
        <Card title="Duty roster" subtitle="Today's shift coverage">
          <div className="roster">
            {[
              { shift: "Morning · 6 am – 2 pm", people: staff.filter((s) => s.shift.includes("Morning")).length, lead: "Sunita More" },
              { shift: "General · 9 am – 6 pm", people: staff.filter((s) => s.shift.includes("General")).length, lead: "Ramesh Pawar" },
              { shift: "Night · 8 pm – 8 am", people: staff.filter((s) => s.shift.includes("Night")).length, lead: "Ravi Kadam" },
            ].map((r) => (
              <div key={r.shift} className="roster-row">
                <span className="roster-icon"><Icon name="clock" size={16} /></span>
                <div>
                  <strong>{r.shift}</strong>
                  <span>{r.people} staff · lead {r.lead}</span>
                </div>
                <Badge tone={r.people ? "green" : "amber"}>{r.people ? "Covered" : "Short"}</Badge>
              </div>
            ))}
          </div>
        </Card>
        <Card title="Payroll summary" subtitle="October 2026 cycle">
          <div className="payroll">
            <div><span>Gross salaries</span><strong>{inr(summary.payroll)}</strong></div>
            <div><span>Deductions</span><strong>− {inr(4200)}</strong></div>
            <div className="payroll-total"><span>Net payable</span><strong>{inr(summary.payroll - 4200)}</strong></div>
            <Button variant="subtle" icon="wallet" onClick={() => toast("Payroll run initiated — 8 staff")}>Run payroll</Button>
          </div>
        </Card>
      </div>
    </div>
  );
}
