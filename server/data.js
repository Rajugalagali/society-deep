const fs = require("fs");
const path = require("path");

const DB_PATH = path.join(__dirname, "db.json");

const FIRST_NAMES = [
  "Aarav", "Meera", "Rohan", "Ananya", "Vikram", "Priya", "Kabir", "Ishita",
  "Arjun", "Sneha", "Dev", "Nandini", "Aditya", "Kavya", "Rahul", "Tanvi",
  "Sanjay", "Pooja", "Nikhil", "Riya", "Manish", "Shreya", "Karan", "Divya",
  "Rajat", "Neha", "Siddharth", "Anjali", "Varun", "Maya", "Amit", "Sara",
  "Harish", "Lakshmi", "Yash", "Trisha", "Gaurav", "Ritu", "Vivek", "Aditi",
];

const LAST_NAMES = [
  "Sharma", "Iyer", "Mehta", "Reddy", "Kapoor", "Nair", "Desai", "Bose",
  "Chopra", "Menon", "Bhat", "Rao", "Gupta", "Pillai", "Joshi", "Verma",
  "Shetty", "Malhotra", "Kulkarni", "Sinha",
];

const BLOCKS = ["A", "B", "C", "D"];
const UNIT_TYPES = ["2BHK", "3BHK", "4BHK"];
const METHODS = ["UPI", "Net Banking", "Credit Card", "Cash"];
const PERIODS = ["2026-05", "2026-06", "2026-07", "2026-08", "2026-09", "2026-10"];
const CURRENT_PERIOD = "2026-10";

function mulberry32(seed) {
  return function () {
    let t = (seed += 0x6d2b79f5);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261021);
const pick = (arr) => arr[Math.floor(rand() * arr.length)];
const between = (min, max) => Math.round(min + rand() * (max - min));

function periodLabel(period) {
  const [y, m] = period.split("-").map(Number);
  return new Date(y, m - 1, 1).toLocaleString("en-IN", { month: "short", year: "numeric" });
}

function buildLineItems(unitType, parking) {
  const base = unitType === "4BHK" ? 6200 : unitType === "3BHK" ? 4800 : 3600;
  return [
    { label: "Maintenance", amount: base },
    { label: "Water & Sewage", amount: unitType === "2BHK" ? 340 : 460 },
    { label: "Parking", amount: parking ? 400 : 0 },
    { label: "Sinking Fund", amount: Math.round(base * 0.1) },
    { label: "Security", amount: 250 },
  ].filter((l) => l.amount > 0);
}

function seed() {
  const members = [];
  const invoices = [];
  const payments = [];
  const reconciliations = [];
  const expenses = [
    { category: "Security Staff", amount: 148000 },
    { category: "Housekeeping", amount: 96000 },
    { category: "Lifts & AMC", amount: 74000 },
    { category: "Water & Electricity", amount: 118000 },
    { category: "Repairs", amount: 62000 },
    { category: "Landscaping", amount: 38000 },
  ];

  const used = new Set();
  const count = 56;

  for (let i = 0; i < count; i++) {
    let block, unitNo;
    do {
      block = BLOCKS[i % BLOCKS.length];
      unitNo = `${block}-${between(1, 8)}${String(between(1, 4)).padStart(2, "0")}`;
    } while (used.has(unitNo));
    used.add(unitNo);

    const first = FIRST_NAMES[i % FIRST_NAMES.length];
    const last = LAST_NAMES[(i * 7 + Math.floor(i / 4)) % LAST_NAMES.length];
    const unitType = pick(UNIT_TYPES);
    const parking = rand() > 0.22;
    const owner = rand() > 0.24;

    members.push({
      id: `M-${1001 + i}`,
      name: `${first} ${last}`,
      unit: unitNo,
      block,
      unitType,
      area: unitType === "4BHK" ? between(2100, 2650) : unitType === "3BHK" ? between(1450, 1950) : between(980, 1320),
      type: owner ? "Owner" : "Tenant",
      email: `${first.toLowerCase()}.${last.toLowerCase()}@example.com`,
      phone: `+91 ${between(70, 99)}${between(10000000, 99999999)}`,
      since: between(2014, 2025),
      status: i === 17 || i === 41 ? "Inactive" : "Active",
      familyMembers: between(1, 6),
      parking,
      pets: rand() > 0.7,
    });
  }

  members.sort((a, b) => a.unit.localeCompare(b.unit, undefined, { numeric: true }));
  members.forEach((m, idx) => (m.id = `M-${1001 + idx}`));

  let invoiceSeq = 1;
  let paymentSeq = 1;
  let reconSeq = 1;

  members.forEach((member) => {
    PERIODS.forEach((period) => {
      if (member.status === "Inactive" && period > "2026-08") return;

      const lineItems = buildLineItems(member.unitType, member.parking);
      const amount = lineItems.reduce((s, l) => s + l.amount, 0);
      const dueDate = `${period}-10`;
      const issuedDate = `${period}-01`;

      let status;
      const roll = rand();
      if (period === CURRENT_PERIOD) {
        status = roll < 0.56 ? "Paid" : roll < 0.85 ? "Pending" : "Overdue";
      } else if (period === "2026-09") {
        status = roll < 0.94 ? "Paid" : roll < 0.97 ? "Pending" : "Overdue";
      } else {
        const paidRate = { "2026-05": 0.975, "2026-06": 0.98, "2026-07": 0.965, "2026-08": 0.95 }[period] || 0.96;
        status = roll < paidRate ? "Paid" : "Overdue";
      }
      if (member.status === "Inactive") status = "Paid";

      const invoice = {
        id: `INV-${String(invoiceSeq++).padStart(4, "0")}`,
        memberId: member.id,
        period,
        periodLabel: periodLabel(period),
        type: "Maintenance",
        lineItems,
        amount,
        issuedDate,
        dueDate,
        status,
        reminders: status === "Paid" ? 0 : between(0, 2),
      };
      invoices.push(invoice);

      if (status === "Paid") {
        const method = pick(METHODS);
        const payDay = between(2, 18);
        const date = `${period}-${String(payDay).padStart(2, "0")}`;
        const payment = {
          id: `PAY-${String(paymentSeq++).padStart(4, "0")}`,
          invoiceId: invoice.id,
          memberId: member.id,
          amount,
          method,
          date,
          reference: `${method === "UPI" ? "UPI" : method === "Cash" ? "RCPT" : "TXN"}${between(100000, 999999)}`,
          status: "Success",
        };
        payments.push(payment);

        const daysToSettle = between(1, 9);
        const settled = new Date(`${date}T10:00:00`);
        settled.setDate(settled.getDate() + daysToSettle);
        const today = new Date();
        if (settled > today) settled.setTime(today.getTime());

        let reconStatus = "Matched";
        if (period === "2026-10" && rand() < 0.09) reconStatus = "Unmatched";

        reconciliations.push({
          id: `REC-${String(reconSeq++).padStart(4, "0")}`,
          paymentId: payment.id,
          invoiceId: invoice.id,
          memberId: member.id,
          amount,
          method,
          date,
          bankReference: `HDFC/${settled.getFullYear()}${String(settled.getMonth() + 1).padStart(2, "0")}/${between(10000, 99999)}`,
          settledOn: settled.toISOString().slice(0, 10),
          status: reconStatus,
          variance: 0,
        });
      }
    });
  });

  const data = {
    society: {
      name: "Deep-Kiran Society",
      legalName: "Deep-Kiran Co-operative Housing Society Ltd.",
      registration: "REG/MH/HSG/2014/02841",
      address: "Baner Road, Pune, Maharashtra 411045",
      established: 2014,
      units: members.length,
    },
    members,
    invoices,
    payments,
    reconciliations,
    expenses,
    meta: {
      periods: PERIODS,
      currentPeriod: CURRENT_PERIOD,
      methods: METHODS,
      lastSync: new Date().toISOString(),
    },
  };
  return seedOperations(data);
}


function seedOperations(data) {
  if (data.complaints) return data;
  const member = (i) => data.members[i % data.members.length];
  const m = (i) => `${member(i).id}`;

  data.complaints = [
    { memberId: m(2), category: "Plumbing", title: "Water leakage in master bathroom", description: "Continuous seepage from the overhead pipeline joint above the false ceiling.", priority: "High", status: "In Progress", assignedTo: "Ramesh Pawar", createdAt: "2026-10-18", dueDate: "2026-10-21", resolvedAt: null, rating: null },
    { memberId: m(7), category: "Electrical", title: "Lift lobby lights not working", description: "Two tube lights on the 4th floor lift lobby have been fused since Monday.", priority: "Medium", status: "Open", assignedTo: null, createdAt: "2026-10-19", dueDate: "2026-10-23", resolvedAt: null, rating: null },
    { memberId: m(11), category: "Housekeeping", title: "Garbage not collected from B wing", description: "Wet waste was not collected for two days from the B wing collection point.", priority: "Medium", status: "Resolved", assignedTo: "Sunita More", createdAt: "2026-10-12", dueDate: "2026-10-14", resolvedAt: "2026-10-13", rating: 4 },
    { memberId: m(4), category: "Lift", title: "Lift 2 making noise while starting", description: "Loud grinding noise when the lift starts from the ground floor.", priority: "Urgent", status: "In Progress", assignedTo: "Otis Elevators", createdAt: "2026-10-20", dueDate: "2026-10-21", resolvedAt: null, rating: null },
    { memberId: m(19), category: "Parking", title: "Unauthorized vehicle in parking slot C-24", description: "A white SUV is parked in my allotted slot since last evening.", priority: "High", status: "Escalated", assignedTo: "Ravi Kadam", createdAt: "2026-10-16", dueDate: "2026-10-18", resolvedAt: null, rating: null },
    { memberId: m(23), category: "Security", title: "Gate visitor register not maintained", description: "The evening shift has not recorded delivery entries for the last two days.", priority: "Medium", status: "Resolved", assignedTo: "Ravi Kadam", createdAt: "2026-10-08", dueDate: "2026-10-10", resolvedAt: "2026-10-09", rating: 5 },
    { memberId: m(28), category: "Internet", title: "Common area Wi-Fi down", description: "No connectivity in the clubhouse and gym since morning.", priority: "Low", status: "Open", assignedTo: null, createdAt: "2026-10-20", dueDate: "2026-10-25", resolvedAt: null, rating: null },
    { memberId: m(33), category: "Plumbing", title: "Low water pressure on top floors", description: "Water pressure drops significantly between 8 am and 10 am for D wing flats.", priority: "High", status: "In Progress", assignedTo: "Ramesh Pawar", createdAt: "2026-10-15", dueDate: "2026-10-20", resolvedAt: null, rating: null },
    { memberId: m(38), category: "Housekeeping", title: "Swimming pool area not cleaned", description: "Pool deck has not been swept for three days and the bins are overflowing.", priority: "Medium", status: "Resolved", assignedTo: "Sunita More", createdAt: "2026-10-05", dueDate: "2026-10-07", resolvedAt: "2026-10-06", rating: 3 },
    { memberId: m(44), category: "Electrical", title: "Generator test run smoke", description: "Excess smoke observed during the weekly generator test on Sunday.", priority: "Low", status: "Open", assignedTo: null, createdAt: "2026-10-14", dueDate: "2026-10-22", resolvedAt: null, rating: null },
    { memberId: m(15), category: "Lift", title: "Lift emergency phone not working", description: "The emergency intercom in Lift 1 does not connect to the security desk.", priority: "Urgent", status: "Resolved", assignedTo: "Otis Elevators", createdAt: "2026-10-02", dueDate: "2026-10-03", resolvedAt: "2026-10-03", rating: 5 },
    { memberId: m(50), category: "Parking", title: "Visitor parking blocked by construction material", description: "Sand and tiles are stored in the visitor parking area near D block.", priority: "Medium", status: "Open", assignedTo: null, createdAt: "2026-10-17", dueDate: "2026-10-21", resolvedAt: null, rating: null },
    { memberId: m(6), category: "Security", title: "Request for additional night guard", description: "The rear gate is unmanned after 11 pm. Requesting additional night coverage.", priority: "Low", status: "In Progress", assignedTo: "Ravi Kadam", createdAt: "2026-10-09", dueDate: "2026-10-18", resolvedAt: null, rating: null },
    { memberId: m(30), category: "Housekeeping", title: "Pest control required in basement", description: "Cockroaches spotted near the basement storage area.", priority: "High", status: "Resolved", assignedTo: "Sunita More", createdAt: "2026-09-28", dueDate: "2026-10-02", resolvedAt: "2026-10-01", rating: 4 },
  ].map((c, i) => ({
    id: `CMP-${2001 + i}`,
    ...c,
    memberId: c.memberId,
    unit: (data.members.find((x) => x.id === c.memberId) || {}).unit,
    memberName: (data.members.find((x) => x.id === c.memberId) || {}).name,
    updatedAt: c.resolvedAt || c.createdAt,
    comments: c.status === "Resolved" ? 2 : 1,
  }));

  data.notices = [
    { id: "NTC-1001", title: "Water tank cleaning on 24 October", body: "All overhead and underground tanks will be cleaned on 24 October between 9 am and 3 pm. Water supply will be intermittent in all blocks. Please store water for the day.", category: "Maintenance", audience: "All residents", publishedBy: "Aarav Sharma", date: "2026-10-20", pinned: true, readCount: 41, totalMembers: 56, attachment: "Tank-cleaning-schedule.pdf" },
    { id: "NTC-1002", title: "Annual General Meeting — 15 November", body: "The Annual General Meeting will be held in the community hall at 10 am. Agenda includes approval of audited accounts, maintenance budget for FY 2027-28, and election of two committee members.", category: "Meeting", audience: "All members", publishedBy: "Meera Iyer", date: "2026-10-18", pinned: true, readCount: 38, totalMembers: 56, attachment: "AGM-notice-agenda.pdf" },
    { id: "NTC-1003", title: "Festival celebration — sign up your flat", body: "Deep-Kiran Society Diwali celebration will be held on 1 November at the central lawn. Families interested in participating in the cultural programme can register at the society office by 28 October.", category: "Event", audience: "All residents", publishedBy: "Priya Desai", date: "2026-10-16", pinned: false, readCount: 33, totalMembers: 56, attachment: null },
    { id: "NTC-1004", title: "October maintenance dues reminder", body: "Maintenance invoices for October have been issued. Kindly settle dues by 31 October to avoid a late payment fee of ₹250. Online payment is available through the resident portal.", category: "Maintenance", audience: "All members", publishedBy: "Nikhil Desai", date: "2026-10-15", pinned: false, readCount: 46, totalMembers: 56, attachment: null },
    { id: "NTC-1005", title: "Fire drill and safety audit", body: "A mock fire drill will be conducted on 26 October at 11 am. The safety audit team will inspect stairwells, extinguishers and hydrant points. Please keep common area access clear.", category: "Emergency", audience: "All residents", publishedBy: "Ravi Kadam", date: "2026-10-13", pinned: false, readCount: 29, totalMembers: 56, attachment: "Fire-drill-guidelines.pdf" },
    { id: "NTC-1006", title: "Visitor parking rules revised", body: "Visitor parking will be limited to two hours. Residents must pre-approve guest vehicles through the security desk. Unauthorised vehicles will be towed at the owner's cost.", category: "General", audience: "All residents", publishedBy: "Aarav Sharma", date: "2026-10-10", pinned: false, readCount: 44, totalMembers: 56, attachment: null },
    { id: "NTC-1007", title: "Lift 2 maintenance shutdown", body: "Lift 2 in B wing will be shut for servicing on 22 October from 10 am to 2 pm. Please use Lift 1 or the staircase during this window.", category: "Maintenance", audience: "Block B", publishedBy: "Ramesh Pawar", date: "2026-10-09", pinned: false, readCount: 19, totalMembers: 14, attachment: null },
  ];

  const visitorRows = [
    ["Rohit Sharma", "A-402", "Guest", "9876501234", "MH 12 AB 3456", "10:12", "Inside", "Ravi Kadam"],
    ["Amazon Delivery", "C-104", "Delivery", "9822012345", "MH 14 CD 8890", "10:32", "Inside", "Ravi Kadam"],
    ["Sneha Kulkarni", "B-201", "Guest", "9867890123", null, "11:05", "Inside", "Ravi Kadam"],
    ["Prakash Rao", "D-703", "Domestic Help", "9812345678", null, "08:15", "Inside", "Ravi Kadam"],
    ["Uber — MH12 TX 4412", "A-203", "Cab", "9700112233", "MH 12 TX 4412", "09:40", "Exited", "Ravi Kadam"],
    ["Blue Dart Courier", "D-304", "Delivery", "9822345678", "MH 14 GH 1122", "09:10", "Exited", "Ravi Kadam"],
    ["Dr. Anil Joshi", "B-503", "Guest", "9856781234", null, "10:00", "Expected", "Aarav Sharma"],
    ["Swiggy — Order 8821", "A-101", "Delivery", "9800011122", "MH 12 KL 7788", "12:05", "Inside", "Ravi Kadam"],
    ["Vikram Singh", "C-301", "Service", "9823456789", "MH 14 MN 3344", "11:45", "Inside", "Ravi Kadam"],
    ["Maid — Kamla Bai", "B-402", "Domestic Help", "9811122233", null, "07:50", "Exited", "Ravi Kadam"],
    ["Amit Deshmukh", "D-101", "Guest", "9867123456", "MH 12 PQ 5566", "10:50", "Inside", "Ravi Kadam"],
    ["BigBasket Delivery", "C-203", "Delivery", "9833344455", "MH 14 RS 9900", "08:45", "Exited", "Ravi Kadam"],
  ];

  data.visitors = visitorRows.map((v, i) => ({
    id: `VIS-${3001 + i}`,
    name: v[0],
    unit: v[1],
    purpose: v[2],
    phone: v[3],
    vehicle: v[4],
    entryAt: v[5],
    exitAt: v[6] === "Exited" ? `${Number(v[5].slice(0, 2)) + 1}:${v[5].slice(3, 5)}` : null,
    status: v[6],
    approvedBy: v[7],
    date: "2026-10-21",
    gate: i % 2 === 0 ? "Main gate" : "Rear gate",
  }));

  data.amenities = [
    { id: "AMN-1", name: "Clubhouse", icon: "home", description: "Air-conditioned lounge with seating for 40, projector and pantry.", charge: 2500, deposit: 5000, capacity: 40, hours: "9:00 am – 10:00 pm", status: "Available" },
    { id: "AMN-2", name: "Community Hall", icon: "building", description: "Banquet hall for functions, with stage, sound system and kitchen access.", charge: 5000, deposit: 10000, capacity: 120, hours: "8:00 am – 11:00 pm", status: "Available" },
    { id: "AMN-3", name: "Gymnasium", icon: "sparkles", description: "Cardio and strength equipment, trainer available on weekday mornings.", charge: 0, deposit: 0, capacity: 15, hours: "5:30 am – 10:00 pm", status: "Available" },
    { id: "AMN-4", name: "Swimming Pool", icon: "wallet", description: "Six-lane pool with toddler section and certified lifeguard on duty.", charge: 150, deposit: 0, capacity: 25, hours: "6:00 am – 7:00 pm", status: "Under maintenance" },
    { id: "AMN-5", name: "Guest Suite", icon: "users", description: "Two furnished guest rooms with attached bath and breakfast service.", charge: 1800, deposit: 2000, capacity: 2, hours: "24 hours", status: "Available" },
  ];

  const bookingRows = [
    ["AMN-2", 8, "2026-10-24", "6:00 pm – 10:00 pm", 80, 5000, "Confirmed"],
    ["AMN-1", 14, "2026-10-25", "10:00 am – 2:00 pm", 30, 2500, "Pending"],
    ["AMN-5", 3, "2026-10-27", "Overnight", 2, 1800, "Confirmed"],
    ["AMN-3", 21, "2026-10-23", "6:00 am – 7:00 am", 1, 0, "Confirmed"],
    ["AMN-2", 26, "2026-11-01", "11:00 am – 4:00 pm", 100, 5000, "Pending"],
    ["AMN-1", 33, "2026-10-22", "4:00 pm – 8:00 pm", 25, 2500, "Confirmed"],
    ["AMN-4", 9, "2026-10-20", "7:00 am – 8:00 am", 4, 150, "Completed"],
    ["AMN-5", 41, "2026-10-19", "Overnight", 2, 1800, "Completed"],
  ];
  data.bookings = bookingRows.map((b, i) => {
    const mb = data.members[b[1] % data.members.length];
    return {
      id: `BKG-${4001 + i}`,
      amenityId: b[0],
      amenityName: data.amenities.find((a) => a.id === b[0]).name,
      memberId: mb.id,
      memberName: mb.name,
      unit: mb.unit,
      date: b[2],
      slot: b[3],
      guests: b[4],
      amount: b[5],
      status: b[6],
      bookedOn: "2026-10-18",
    };
  });

  data.staff = [
    { id: "STF-1", name: "Ravi Kadam", role: "Security Supervisor", shift: "Night · 8 pm – 8 am", phone: "+91 98230 11223", joined: 2018, status: "On duty", attendance: 96, salary: 26000 },
    { id: "STF-2", name: "Sunita More", role: "Housekeeping Lead", shift: "Morning · 6 am – 2 pm", phone: "+91 98231 44556", joined: 2019, status: "On duty", attendance: 94, salary: 18000 },
    { id: "STF-3", name: "Ramesh Pawar", role: "Maintenance Lead", shift: "General · 9 am – 6 pm", phone: "+91 98232 77889", joined: 2017, status: "On duty", attendance: 97, salary: 24000 },
    { id: "STF-4", name: "Santosh Jadhav", role: "Electrician", shift: "General · 9 am – 6 pm", phone: "+91 98233 33445", joined: 2021, status: "On leave", attendance: 91, salary: 22000 },
    { id: "STF-5", name: "Kavita Shinde", role: "Housekeeping", shift: "Morning · 6 am – 2 pm", phone: "+91 98234 55667", joined: 2022, status: "On duty", attendance: 93, salary: 15000 },
    { id: "STF-6", name: "Imran Shaikh", role: "Security Guard", shift: "Night · 8 pm – 8 am", phone: "+91 98235 66778", joined: 2020, status: "On duty", attendance: 95, salary: 17000 },
    { id: "STF-7", name: "Ganesh Patil", role: "Gardener", shift: "Morning · 7 am – 11 am", phone: "+91 98236 88990", joined: 2023, status: "On duty", attendance: 89, salary: 12000 },
    { id: "STF-8", name: "Rehana Ansari", role: "Society Manager", shift: "General · 10 am – 7 pm", phone: "+91 98237 99001", joined: 2016, status: "On duty", attendance: 98, salary: 32000 },
  ];

  data.vendors = [
    { id: "VND-1", name: "Otis Elevators", service: "Lift AMC & repairs", contractEnd: "2027-03-31", rating: 4.6, phone: "+91 20 4567 8900", status: "Active", pendingBills: 2, amount: 84000 },
    { id: "VND-2", name: "AquaPure Systems", service: "Water treatment & tank cleaning", contractEnd: "2026-12-31", rating: 4.2, phone: "+91 98220 11223", status: "Active", pendingBills: 1, amount: 26000 },
    { id: "VND-3", name: "GreenScape Landscaping", service: "Garden & lawn maintenance", contractEnd: "2027-06-30", rating: 4.4, phone: "+91 98221 33445", status: "Active", pendingBills: 0, amount: 0 },
    { id: "VND-4", name: "SecurePro Services", service: "Security staffing", contractEnd: "2027-01-31", rating: 4.1, phone: "+91 98222 55667", status: "Active", pendingBills: 1, amount: 148000 },
    { id: "VND-5", name: "Spark Electricals", service: "Electrical maintenance", contractEnd: "2026-11-30", rating: 3.8, phone: "+91 98223 77889", status: "Review due", pendingBills: 1, amount: 32000 },
  ];

  data.documents = [
    { id: "DOC-1", name: "Society registration certificate", category: "Legal", size: "1.2 MB", updatedAt: "2026-04-12", access: "All members", uploadedBy: "Aarav Sharma", type: "pdf" },
    { id: "DOC-2", name: "Audited financial statements FY 2025-26", category: "Financial", size: "3.8 MB", updatedAt: "2026-09-28", access: "All members", uploadedBy: "Nikhil Desai", type: "pdf" },
    { id: "DOC-3", name: "AGM minutes — September 2026", category: "Meetings", size: "840 KB", updatedAt: "2026-09-16", access: "All members", uploadedBy: "Meera Iyer", type: "pdf" },
    { id: "DOC-4", name: "Property insurance policy 2026-27", category: "Insurance", size: "2.1 MB", updatedAt: "2026-07-01", access: "Committee", uploadedBy: "Aarav Sharma", type: "pdf" },
    { id: "DOC-5", name: "Lift AMC contract — Otis", category: "Vendor", size: "1.6 MB", updatedAt: "2026-03-31", access: "Committee", uploadedBy: "Ramesh Pawar", type: "pdf" },
    { id: "DOC-6", name: "Society bye-laws (amended 2024)", category: "Legal", size: "2.4 MB", updatedAt: "2024-11-20", access: "All members", uploadedBy: "Aarav Sharma", type: "pdf" },
    { id: "DOC-7", name: "Fire safety audit report", category: "Compliance", size: "1.1 MB", updatedAt: "2026-08-22", access: "Committee", uploadedBy: "Ravi Kadam", type: "pdf" },
    { id: "DOC-8", name: "Festival event budget — Diwali 2026", category: "Financial", size: "320 KB", updatedAt: "2026-10-14", access: "Committee", uploadedBy: "Priya Desai", type: "xlsx" },
  ];

  data.meetings = [
    { id: "MTG-1", title: "Annual General Meeting 2026", type: "AGM", date: "2026-11-15", time: "10:00 am", venue: "Community Hall", status: "Scheduled", attendance: 0, totalMembers: 56, agenda: "Adoption of audited accounts, FY 2027-28 budget, committee elections, parking policy review.", minutes: null },
    { id: "MTG-2", title: "Committee review — October", type: "Committee", date: "2026-10-12", time: "6:30 pm", venue: "Society Office", status: "Completed", attendance: 7, totalMembers: 9, agenda: "Collection status, pending complaints, lift AMC renewal, Diwali event planning.", minutes: "Minutes-committee-Oct-2026.pdf" },
    { id: "MTG-3", title: "Extraordinary General Meeting", type: "EGM", date: "2026-09-06", time: "11:00 am", venue: "Community Hall", status: "Completed", attendance: 43, totalMembers: 56, agenda: "Approval of facade painting proposal and special levy of ₹4,500 per flat.", minutes: "Minutes-EGM-Sep-2026.pdf" },
    { id: "MTG-4", title: "Diwali celebration & cultural evening", type: "Event", date: "2026-11-01", time: "6:00 pm", venue: "Central Lawn", status: "Scheduled", attendance: 0, totalMembers: 56, agenda: "Cultural performances, children's activities, community dinner and prize distribution.", minutes: null },
  ];

  data.settings = {
    society: { name: "Deep-Kiran Society", registration: "REG/MH/HSG/2014/02841", pan: "AAATG1234F", address: "Kopari colony thanekar wadi Thane-E", email: "office@deepkiran.in", phone: "+91 20 4567 1200" },
    billing: {
      dueDay: 10,
      lateFee: 250,
      graceDays: 5,
      currentPeriod: "2026-10",
      autoGenerate: true,
      maintenance2bhk: 3600,
      maintenance3bhk: 4800,
      maintenance4bhk: 6200,
      water: 340,
      parking: 400,
      security: 250,
      sinkingFundPct: 10,
      components: [
        { id: "BC-1", name: "Lift AMC contribution", chargeType: "Fixed amount", formula: "Standard calculate (none)", amount: 180, active: true },
        { id: "BC-2", name: "Clubhouse upkeep", chargeType: "Fixed amount", formula: "Round to nearest ₹10", amount: 125, active: true },
      ],
    },
    payments: { gateway: "Razorpay", upiId: "deepkiran@society", autoReconcile: true, allowCash: true },
    notifications: { email: true, sms: true, whatsapp: false, push: true, dueReminderDays: 3 },
  };

  data.societies = [
    { id: "SOC-1", name: "Deep-Kiran Society", city: "Thane", units: 56, residents: 214, plan: "Growth", admin: "Aarav Sharma", status: "Active", mrr: 14900, collectionRate: 91, joined: "2023-04-12" },
    { id: "SOC-2", name: "Palm Grove Residency", city: "Bengaluru", units: 184, residents: 612, plan: "Enterprise", admin: "Shalini Rao", status: "Active", mrr: 32900, collectionRate: 94, joined: "2022-11-03" },
    { id: "SOC-3", name: "Sunriver Apartments", city: "Hyderabad", units: 96, residents: 358, plan: "Growth", admin: "Faisal Khan", status: "Active", mrr: 18900, collectionRate: 87, joined: "2024-01-18" },
    { id: "SOC-4", name: "Meridian Enclave", city: "Mumbai", units: 42, residents: 149, plan: "Essential", admin: "Neha Kulkarni", status: "Trial", mrr: 4900, collectionRate: 79, joined: "2026-09-25" },
    { id: "SOC-5", name: "Riverdale Society", city: "Chennai", units: 120, residents: 441, plan: "Growth", admin: "Karthik Subramanian", status: "Suspended", mrr: 0, collectionRate: 72, joined: "2023-08-07" },
  ];

  data.userRoles = [
    { key: "admin", label: "Society Admin", person: "Aarav Sharma", scope: "Full society access" },
    { key: "chairman", label: "Chairman", person: "Meera Iyer", scope: "Operations & approvals" },
    { key: "accountant", label: "Accountant", person: "Nikhil Desai", scope: "Finance & billing" },
    { key: "resident", label: "Resident", person: "Arjun Chopra", scope: "Personal portal" },
    { key: "security", label: "Security Staff", person: "Ravi Kadam", scope: "Gate & visitors" },
    { key: "maintenance", label: "Maintenance Staff", person: "Ramesh Pawar", scope: "Assigned tasks" },
    { key: "super_admin", label: "Super Admin", person: "Platform Ops", scope: "All societies" },
  ];

  return seedLicenses(
    seedExpenseCategories(
      seedTeam(
        seedBankAccounts(seedPets(seedPolls(seedServices(seedAccess(seedAdvanced(data))))))
      )
    )
  );
}

function seedLicenses(data) {
  if (data.licenses) return data;
  data.licenses = {
    domain: "greenwoodheights.in",
    core: {
      connected: false,
      type: "Unknown",
      purchaseCode: "",
      adminEmail: "",
      status: "Disconnected",
    },
    addons: [
      { id: "ADD-1", name: "AGM Manager", version: "1.8.0", key: "", type: "Licensed", status: "Inactive", domain: "greenwoodheights.in" },
      { id: "ADD-2", name: "Visitor Gate", version: "2.1.0", key: "", type: "Single-domain", status: "Inactive", domain: "greenwoodheights.in" },
      { id: "ADD-3", name: "Billing Plus", version: "3.0.4", key: "", type: "Multi-domain", status: "Inactive", domain: "greenwoodheights.in" },
      { id: "ADD-4", name: "Amenity Bookings", version: "1.4.2", key: "", type: "Licensed", status: "Inactive", domain: "greenwoodheights.in" },
      { id: "ADD-5", name: "Expense Claims", version: "1.2.1", key: "", type: "Single-domain", status: "Inactive", domain: "greenwoodheights.in" },
    ],
  };
  return data;
}

function seedTeam(data) {
  if (data.team) return data;

  data.team = [
    {
      id: "TM-1", name: "Aarav Sharma", roleKey: "admin", roleLabel: "Society Admin",
      access: "Full console access", email: "aarav.sharma@greenwood.in",
      phone: "+91 98201 44118", station: "Society-wide access", status: "Active",
      joined: "2023-04-12", addedBy: "Platform Ops",
      username: "aarav.sharma", passwordSet: true, temporaryPassword: false, mustChangePassword: false,
    },
    {
      id: "TM-2", name: "Meera Iyer", roleKey: "chairman", roleLabel: "Chairman",
      access: "Operations & approvals", email: "meera.iyer@greenwood.in",
      phone: "+91 98765 12007", station: "Society-wide access", status: "Active",
      joined: "2023-04-12", addedBy: "Aarav Sharma",
      username: "meera.iyer", passwordSet: true, temporaryPassword: false, mustChangePassword: false,
    },
    {
      id: "TM-3", name: "Nikhil Desai", roleKey: "accountant", roleLabel: "Accountant",
      access: "Finance & billing", email: "nikhil.desai@greenwood.in",
      phone: "+91 90040 55231", station: "Society office", status: "Active",
      joined: "2023-06-02", addedBy: "Aarav Sharma",
      username: "nikhil.desai", passwordSet: true, temporaryPassword: false, mustChangePassword: false,
    },
    {
      id: "TM-4", name: "Priya Desai", roleKey: "admin", roleLabel: "Society Admin",
      access: "Full console access", email: "priya.desai@greenwood.in",
      phone: "+91 99870 11224", station: "Society-wide access", status: "Invited",
      joined: "2026-10-19", addedBy: "Aarav Sharma",
      username: "priya.desai", passwordSet: true, temporaryPassword: false, mustChangePassword: false,
    },
    {
      id: "TM-5", name: "Ravi Kadam", roleKey: "security", roleLabel: "Security Staff",
      access: "Gate & visitors", email: "ravi.kadam@greenwood.in",
      phone: "+91 97654 22018", station: "Main gate", status: "Active",
      joined: "2023-05-20", addedBy: "Aarav Sharma",
      username: "ravi.kadam", passwordSet: true, temporaryPassword: false, mustChangePassword: false,
    },
    {
      id: "TM-6", name: "Imran Shaikh", roleKey: "security", roleLabel: "Security Staff",
      access: "Gate & visitors", email: "imran.shaikh@greenwood.in",
      phone: "+91 98235 66778", station: "Night gate", status: "Active",
      joined: "2024-02-11", addedBy: "Ravi Kadam",
      username: "imran.shaikh", passwordSet: true, temporaryPassword: false, mustChangePassword: false,
    },
    {
      id: "TM-7", name: "Ramesh Pawar", roleKey: "maintenance", roleLabel: "Maintenance Staff",
      access: "Assigned tasks", email: "ramesh.pawar@greenwood.in",
      phone: "+91 98901 33467", station: "Society-wide access", status: "Active",
      joined: "2023-05-20", addedBy: "Aarav Sharma",
      username: "ramesh.pawar", passwordSet: true, temporaryPassword: false, mustChangePassword: false,
    },
    {
      id: "TM-8", name: "Sunita More", roleKey: "maintenance", roleLabel: "Maintenance Staff",
      access: "Housekeeping & facility", email: "sunita.more@greenwood.in",
      phone: "+91 98231 44556", station: "Tower A & B", status: "Active",
      joined: "2024-07-08", addedBy: "Ramesh Pawar",
      username: "sunita.more", passwordSet: true, temporaryPassword: false, mustChangePassword: false,
    },
    {
      id: "TM-9", name: "Santosh Jadhav", roleKey: "maintenance", roleLabel: "Maintenance Staff",
      access: "Electrical & repairs", email: "santosh.jadhav@greenwood.in",
      phone: "+91 98233 33445", station: "Society-wide access", status: "Suspended",
      joined: "2025-01-23", addedBy: "Ramesh Pawar",
      username: "santosh.jadhav", passwordSet: true, temporaryPassword: false, mustChangePassword: false,
    },
  ];

  return data;
}

function seedServices(data) {
  if (data.services) return data;

  data.services = [
    { id: "SRV-1", name: "Plumber", icon: "droplet", category: "Repairs", description: "Tap, pipeline and bathroom leak repairs.", jobs: 42 },
    { id: "SRV-2", name: "Electrician", icon: "bolt", category: "Repairs", description: "Wiring, fixtures and inverter support.", jobs: 38 },
    { id: "SRV-3", name: "Carpenter", icon: "tool", category: "Repairs", description: "Furniture repair and modular fittings.", jobs: 21 },
    { id: "SRV-4", name: "Pest Control", icon: "spray", category: "Home care", description: "Cockroach, termite and mosquito treatment.", jobs: 17 },
    { id: "SRV-5", name: "AC Service", icon: "wind", category: "Home care", description: "Split and window AC servicing.", jobs: 29 },
    { id: "SRV-6", name: "Housekeeping", icon: "broom", category: "Home care", description: "Deep cleaning and daily housekeeping.", jobs: 54 },
    { id: "SRV-7", name: "Laundry", icon: "shirt", category: "Home care", description: "Wash, iron and dry-cleaning pickup.", jobs: 33 },
    { id: "SRV-8", name: "Car Cleaner", icon: "car", category: "Home care", description: "Daily and on-demand car washing.", jobs: 26 },
    { id: "SRV-9", name: "Maid", icon: "broom", category: "Domestic help", description: "Part-time and full-time household help.", jobs: 61 },
    { id: "SRV-10", name: "Cook", icon: "chef", category: "Domestic help", description: "Daily cooking and party catering support.", jobs: 24 },
    { id: "SRV-11", name: "Driver", icon: "car", category: "Domestic help", description: "Regular and on-call drivers.", jobs: 15 },
    { id: "SRV-12", name: "Nanny", icon: "baby", category: "Domestic help", description: "Childcare and school pickup support.", jobs: 12 },
    { id: "SRV-13", name: "Pet Walker", icon: "paw", category: "Lifestyle", description: "Dog walking and pet sitting.", jobs: 9 },
    { id: "SRV-14", name: "Yoga Instructor", icon: "yoga", category: "Lifestyle", description: "Society batch and personal sessions.", jobs: 14 },
    { id: "SRV-15", name: "Gym Trainer", icon: "dumbbell", category: "Lifestyle", description: "Personal training at the society gym.", jobs: 11 },
    { id: "SRV-16", name: "Doctor", icon: "stethoscope", category: "Health", description: "Visiting physician and home consultations.", jobs: 8 },
    { id: "SRV-17", name: "Blood Test", icon: "test-tube", category: "Health", description: "Home sample collection and reports.", jobs: 19 },
    { id: "SRV-18", name: "School Bus", icon: "bus", category: "Transport", description: "Shared school transport coordination.", jobs: 7 },
    { id: "SRV-19", name: "Internet Repair", icon: "wifi", category: "Transport", description: "Broadband and router troubleshooting.", jobs: 23 },
    { id: "SRV-20", name: "Newspaper", icon: "newspaper", category: "Lifestyle", description: "Daily newspaper and magazine delivery.", jobs: 5 },
  ];

  const serviceProviders = [
    ["SRV-1", "Abigayle Collier", "+91 98220 41182", "Available", "Yes", 231.87, "Per Month", 4.8],
    ["SRV-1", "Zelma Grant", "+91 98220 34938", "Available", "Yes", 8721.8, "Per Hour", 4.6],
    ["SRV-1", "Ramesh Yadav", "+91 90045 11209", "On leave", "No", 350, "Per Visit", 4.4],
    ["SRV-2", "Imran Shaikh", "+91 99870 44120", "Available", "Yes", 450, "Per Visit", 4.9],
    ["SRV-2", "Deepak Verma", "+91 98201 33784", "Available", "No", 7500, "Per Month", 4.5],
    ["SRV-3", "Joseph Mathew", "+91 98600 22174", "Available", "No", 600, "Per Visit", 4.7],
    ["SRV-4", "PestShield Services", "+91 90280 11239", "Available", "No", 1800, "Per Visit", 4.3],
    ["SRV-5", "CoolCare Solutions", "+91 98230 55109", "Available", "Yes", 499, "Per Unit", 4.6],
    ["SRV-5", "Suresh Nair", "+91 90040 88215", "On leave", "No", 650, "Per Visit", 4.2],
    ["SRV-6", "Sunita More", "+91 99870 33261", "Available", "Yes", 3200, "Per Month", 4.9],
    ["SRV-6", "SparkleHome Services", "+91 90211 40028", "Available", "No", 1500, "Per Visit", 4.5],
    ["SRV-7", "FreshFold Laundry", "+91 98220 77104", "Available", "Yes", 80, "Per Kg", 4.4],
    ["SRV-8", "Ravi Kadam", "+91 97654 22018", "Available", "Yes", 600, "Per Month", 4.7],
    ["SRV-9", "Lakshmi Pawar", "+91 90045 66218", "Available", "Yes", 4500, "Per Month", 4.8],
    ["SRV-9", "Meena Shinde", "+91 98220 55613", "Available", "No", 12000, "Per Month", 4.6],
    ["SRV-10", "Anita Kulkarni", "+91 99870 11742", "Available", "Yes", 6500, "Per Month", 4.9],
    ["SRV-10", "Chef Sanjay", "+91 98600 77420", "Available", "No", 1200, "Per Event", 4.5],
    ["SRV-11", "Vikram Singh", "+91 98230 99814", "Available", "Yes", 9000, "Per Month", 4.7],
    ["SRV-12", "Neha Joshi", "+91 90280 11287", "Available", "No", 7000, "Per Month", 4.8],
    ["SRV-13", "Rohan Patil", "+91 90040 33165", "Available", "No", 300, "Per Walk", 4.6],
    ["SRV-14", "Anjali Rao", "+91 98220 88931", "Available", "Yes", 2500, "Per Month", 4.9],
    ["SRV-14", "YogaWorks Studio", "+91 99870 55210", "Available", "No", 500, "Per Session", 4.5],
    ["SRV-15", "Karan Mehta", "+91 90211 77483", "Available", "Yes", 4000, "Per Month", 4.7],
    ["SRV-16", "Dr. Ananya Kulkarni", "+91 98230 11876", "Available", "No", 800, "Per Visit", 4.9],
    ["SRV-17", "HealthFirst Labs", "+91 90045 22109", "Available", "Yes", 700, "Per Visit", 4.6],
    ["SRV-18", "SafeRide Transport", "+91 99870 99124", "Available", "Yes", 2200, "Per Month", 4.3],
    ["SRV-19", "Airtel Xstream Care", "+91 98220 33180", "Available", "No", 0, "Complimentary", 4.2],
    ["SRV-19", "Rahul Yadav", "+91 90280 77441", "On leave", "No", 350, "Per Visit", 4.1],
    ["SRV-20", "Pune Times Agency", "+91 90040 11827", "Available", "Yes", 120, "Per Month", 4.4],
  ];

  const serviceNames = Object.fromEntries(data.services.map((s) => [s.id, s.name]));
  data.serviceProviders = serviceProviders.map(([serviceId, name, phone, status, dailyHelp, price, priceUnit, rating], i) => ({
    id: `SP-${String(i + 1).padStart(3, "0")}`,
    serviceId,
    service: serviceNames[serviceId],
    name,
    phone,
    status,
    dailyHelp,
    price,
    priceUnit,
    rating,
    jobs: 6 + ((i * 7) % 40),
    joined: "2025-0" + ((i % 9) + 1) + "-14",
    verified: i % 7 !== 3,
  }));

  return data;
}

function seedPolls(data) {
  if (data.polls) return data;

  const sample = (count, offset = 0) =>
    Array.from({ length: count }, (_, i) => data.members[(offset + i) % data.members.length].id);

  const voteSet = (optionIds, count, offset = 0) =>
    sample(count, offset).map((memberId, i) => ({
      memberId,
      optionIds: [...optionIds],
      at: `2026-10-${String(18 + (i % 6)).padStart(2, "0")}T1${i % 9}:15:00`,
    }));

  data.polls = [
    {
      id: "POL-1",
      title: "Select the venue for AGM 2026",
      description: "Help the committee pick the venue for this year's annual general meeting. The venue with the most votes will be booked.",
      type: "Poll",
      startsAt: "2026-10-20T09:00",
      endsAt: "2026-10-29T18:00",
      allowMultiple: false,
      anonymous: false,
      status: "Open",
      createdBy: "Aarav Sharma",
      createdAt: "2026-10-20",
      eligible: data.members.length,
      options: [
        { id: "OPT-1", label: "Clubhouse lawn" },
        { id: "OPT-2", label: "Community hall" },
        { id: "OPT-3", label: "Terrace garden" },
      ],
      votes: [
        ...sample(21, 0).map((memberId, i) => ({ memberId, optionIds: ["OPT-1"], at: `2026-10-2${(i % 7) + 1}T10:20:00` })),
        ...sample(12, 21).map((memberId, i) => ({ memberId, optionIds: ["OPT-2"], at: `2026-10-2${(i % 7) + 1}T18:05:00` })),
        ...sample(6, 33).map((memberId, i) => ({ memberId, optionIds: ["OPT-3"], at: `2026-10-2${(i % 6) + 2}T08:45:00` })),
      ],
    },
    {
      id: "POL-2",
      title: "Which Diwali events should we host?",
      description: "Choose every activity you would like to see at the Diwali celebration. You may select more than one option.",
      type: "Poll",
      startsAt: "2026-10-18T08:00",
      endsAt: "2026-10-27T20:00",
      allowMultiple: true,
      anonymous: true,
      status: "Open",
      createdBy: "Meera Iyer",
      createdAt: "2026-10-18",
      eligible: data.members.length,
      options: [
        { id: "OPT-1", label: "Rangoli competition" },
        { id: "OPT-2", label: "Cultural programme" },
        { id: "OPT-3", label: "Community dinner" },
        { id: "OPT-4", label: "Kids' games" },
      ],
      votes: [
        ...voteSet(["OPT-1", "OPT-2"], 18, 2),
        ...voteSet(["OPT-2", "OPT-3"], 14, 20),
        ...voteSet(["OPT-3", "OPT-4"], 9, 34),
        ...voteSet(["OPT-1", "OPT-4"], 6, 8),
      ],
    },
    {
      id: "POL-3",
      title: "Formal vote: install CCTV at the rear gate",
      description: "Formal society vote on installing two additional CCTV cameras covering the rear gate and the visitor parking bay.",
      type: "Formal vote",
      startsAt: "2026-10-10T09:00",
      endsAt: "2026-10-22T18:00",
      allowMultiple: false,
      anonymous: false,
      status: "Closed",
      createdBy: "Aarav Sharma",
      createdAt: "2026-10-10",
      eligible: data.members.length,
      options: [
        { id: "OPT-1", label: "Approve installation" },
        { id: "OPT-2", label: "Reject installation" },
      ],
      votes: [
        ...sample(38, 4).map((memberId, i) => ({ memberId, optionIds: ["OPT-1"], at: `2026-10-1${(i % 3) + 5}T11:15:00` })),
        ...sample(11, 42).map((memberId, i) => ({ memberId, optionIds: ["OPT-2"], at: `2026-10-1${(i % 3) + 5}T19:40:00` })),
      ],
      closedAt: "2026-10-22",
    },
    {
      id: "POL-4",
      title: "Choose the new gym opening hours",
      description: "Vote for the society gym schedule that works best for your household.",
      type: "Poll",
      startsAt: "2026-10-05T08:00",
      endsAt: "2026-10-15T20:00",
      allowMultiple: false,
      anonymous: false,
      status: "Closed",
      createdBy: "Aarav Sharma",
      createdAt: "2026-10-05",
      eligible: data.members.length,
      options: [
        { id: "OPT-1", label: "5:00 am – 10:00 pm" },
        { id: "OPT-2", label: "6:00 am – 11:00 pm" },
        { id: "OPT-3", label: "5:30 am – 9:30 pm" },
      ],
      votes: [
        ...sample(16, 6).map((memberId, i) => ({ memberId, optionIds: ["OPT-1"], at: `2026-10-0${(i % 5) + 6}T09:10:00` })),
        ...sample(23, 22).map((memberId, i) => ({ memberId, optionIds: ["OPT-2"], at: `2026-10-0${(i % 5) + 6}T20:30:00` })),
        ...sample(5, 45).map((memberId, i) => ({ memberId, optionIds: ["OPT-3"], at: `2026-10-${String(7 + (i % 4)).padStart(2, "0")}T07:55:00` })),
      ],
      closedAt: "2026-10-15",
    },
  ];

  return data;
}

function seedPets(data) {
  if (data.pets) return data;

  const owner = (name) => data.members.find((m) => m.name === name);

  const pet = (id, name, species, breed, colour, dob, ownerName, extra = {}) => {
    const member = owner(ownerName) || {};
    return {
      id,
      name,
      species,
      breed,
      colour,
      dob,
      ownerId: member.id || null,
      ownerName: member.name || ownerName,
      unit: member.unit || extra.unit || "",
      regNo: `PET-${String(id).padStart(4, "0")}`,
      microchip: extra.microchip || "",
      neutered: Boolean(extra.neutered),
      photoUrl: "",
      status: extra.status || "Active",
      notes: extra.notes || "",
      registeredAt: extra.registeredAt || "2026-10-23",
      vaccinations: extra.vaccinations || [],
    };
  };

  data.pets = [
    pet(1, "Bruno", "Dog", "Labrador", "Golden", "2024-10-25", "Arjun Chopra", {
      neutered: true,
      microchip: "981020000123456",
      registeredAt: "2025-01-12",
      vaccinations: [
        { id: "VAC-1", name: "Anti-rabies", date: "2026-04-12", nextDue: "2027-04-12", vet: "Paws & Claws Clinic" },
        { id: "VAC-2", name: "DHPP booster", date: "2026-03-02", nextDue: "2027-03-02", vet: "Paws & Claws Clinic" },
      ],
    }),
    pet(2, "Simba", "Cat", "Persian", "White", "2023-10-25", "Priya Desai", {
      registeredAt: "2025-02-04",
      vaccinations: [
        { id: "VAC-3", name: "FVRCP", date: "2025-11-05", nextDue: "2026-11-05", vet: "Green Cross Vet" },
        { id: "VAC-4", name: "Anti-rabies", date: "2025-11-05", nextDue: "2026-11-05", vet: "Green Cross Vet" },
      ],
    }),
    pet(3, "Rocky", "Dog", "Beagle", "Tricolour", "2022-10-25", "Amit Malhotra", {
      neutered: true,
      microchip: "981020000123457",
      registeredAt: "2024-06-18",
      vaccinations: [
        { id: "VAC-5", name: "Anti-rabies", date: "2025-09-30", nextDue: "2026-09-30", vet: "Paws & Claws Clinic" },
      ],
    }),
    pet(4, "Coco", "Bird", "Cockatiel", "Grey", "2021-10-25", "Sneha Nair", {
      registeredAt: "2024-11-02",
    }),
    pet(5, "Bella", "Dog", "Golden Retriever", "Cream", "2023-06-14", "Meera Bose", {
      neutered: true,
      registeredAt: "2024-02-20",
      vaccinations: [
        { id: "VAC-6", name: "DHPP booster", date: "2025-11-02", nextDue: "2026-11-02", vet: "Green Cross Vet" },
        { id: "VAC-7", name: "Anti-rabies", date: "2026-02-18", nextDue: "2027-02-18", vet: "Green Cross Vet" },
      ],
    }),
    pet(6, "Milo", "Cat", "Bengal", "Brown rosette", "2024-01-09", "Kabir Reddy", {
      microchip: "981020000123458",
      registeredAt: "2025-03-15",
      vaccinations: [
        { id: "VAC-8", name: "FVRCP", date: "2025-10-18", nextDue: "2026-10-18", vet: "Paws & Claws Clinic" },
      ],
    }),
    pet(7, "Rio", "Bird", "Lovebird", "Green", "2022-12-01", "Anjali Verma", {
      registeredAt: "2025-07-09",
    }),
    pet(8, "Luna", "Cat", "Siamese", "Seal point", "2025-02-20", "Rohan Kapoor", {
      neutered: true,
      microchip: "981020000123459",
      registeredAt: "2025-08-11",
      vaccinations: [
        { id: "VAC-9", name: "FVRCP", date: "2025-12-14", nextDue: "2026-12-14", vet: "Green Cross Vet" },
      ],
    }),
    pet(9, "Zeus", "Dog", "German Shepherd", "Black & tan", "2021-08-30", "Nandini Menon", {
      microchip: "981020000123460",
      registeredAt: "2023-10-01",
      vaccinations: [
        { id: "VAC-10", name: "Anti-rabies", date: "2025-08-30", nextDue: "2026-08-30", vet: "Paws & Claws Clinic" },
        { id: "VAC-11", name: "DHPP booster", date: "2025-08-30", nextDue: "2026-08-30", vet: "Paws & Claws Clinic" },
      ],
    }),
    pet(10, "Nibbles", "Other", "Dutch rabbit", "White & brown", "2025-05-11", "Divya Desai", {
      registeredAt: "2026-01-22",
      notes: "Kept indoors, no vaccination record needed.",
    }),
  ];

  return data;
}

function seedExpenseCategories(data) {
  if (data.expenseCategories) return data;

  const base = [
    { name: "Administrative", description: "Office supplies, printing, and admin expenses" },
    { name: "Events", description: "Society events and festival celebrations" },
    { name: "Housekeeping", description: "Daily cleaning and housekeeping services" },
    { name: "Insurance", description: "Society insurance premiums" },
    { name: "Landscaping", description: "Garden maintenance and landscaping" },
    { name: "Lifts & AMC", description: "Lift maintenance and annual maintenance contracts" },
    { name: "Office", description: "Stationery, postage and office running costs" },
    { name: "Repairs", description: "General maintenance and repair works" },
    { name: "Salaries", description: "Staff salaries and wages" },
    { name: "Security Staff", description: "Security agency staffing and guard salaries" },
    { name: "Water & Electricity", description: "Utility bills for water and common electricity" },
  ];

  data.expenseCategories = base.map((entry, i) => ({
    id: `EC-${i + 1}`,
    name: entry.name,
    description: entry.description,
    status: "Active",
    createdAt: "2026-03-14",
  }));

  return data;
}

function seedBillingComponents() {
  return [
    { id: "BC-1", name: "Lift AMC contribution", chargeType: "Fixed amount", formula: "Standard calculate (none)", amount: 180, active: true },
    { id: "BC-2", name: "Clubhouse upkeep", chargeType: "Fixed amount", formula: "Round to nearest ₹10", amount: 125, active: true },
  ];
}

function seedBankAccounts(data) {
  if (data.bankAccounts) return data;

  data.bankAccounts = [
    {
      id: "BA-1",
      name: "Maintenance collection account",
      accountNumber: "50100234812841",
      bankName: "HDFC Bank",
      ifsc: "HDFC0000123",
      branch: "Baner Road, Pune",
      type: "Current",
      description: "Primary account for maintenance, water and parking collections.",
      upiId: "deepkiran@society",
      primary: true,
      openingBalance: 1240500,
      balance: 1842350,
      status: "Active",
      openedOn: "2015-04-01",
      createdAt: "2015-04-01",
    },
    {
      id: "BA-2",
      name: "Sinking fund reserve",
      accountNumber: "50100234814412",
      bankName: "HDFC Bank",
      ifsc: "HDFC0000123",
      branch: "Baner Road, Pune",
      type: "Savings",
      description: "Statutory sinking fund held in a separate savings account.",
      primary: false,
      openingBalance: 2450000,
      balance: 3118000,
      status: "Active",
      openedOn: "2016-07-12",
      createdAt: "2016-07-12",
    },
    {
      id: "BA-3",
      name: "Capital projects account",
      accountNumber: "60210045870019",
      bankName: "ICICI Bank",
      ifsc: "ICIC0000458",
      branch: "Aundh, Pune",
      type: "Current",
      description: "Facade painting and lift modernisation collections.",
      primary: false,
      openingBalance: 860000,
      balance: 1274500,
      status: "Active",
      openedOn: "2024-02-19",
      createdAt: "2024-02-19",
    },
    {
      id: "BA-4",
      name: "Petty cash and events",
      accountNumber: "90210073456781",
      bankName: "Bank of Maharashtra",
      ifsc: "MAHB0000902",
      branch: "Kothrud, Pune",
      type: "Savings",
      description: "Festival budgets, petty expenses and community events.",
      primary: false,
      openingBalance: 175000,
      balance: 92400,
      status: "Active",
      openedOn: "2022-09-05",
      createdAt: "2022-09-05",
    },
  ];

  return data;
}

function seedAccess(data) {
  if (data.users) return data;

  data.users = [
    { id: "USR-1", name: "Aarav Sharma", email: "aarav.sharma@greenwood.in", phone: "+91 98201 44118", roleKey: "admin", role: "Society Admin", status: "Active", mfa: true, lastLogin: "2026-10-23T09:12:00", createdAt: "2023-04-12" },
    { id: "USR-2", name: "Meera Iyer", email: "meera.iyer@greenwood.in", phone: "+91 98765 12007", roleKey: "chairman", role: "Chairman", status: "Active", mfa: true, lastLogin: "2026-10-22T18:04:00", createdAt: "2023-04-12" },
    { id: "USR-3", name: "Nikhil Desai", email: "nikhil.desai@greenwood.in", phone: "+91 90040 55231", roleKey: "accountant", role: "Accountant", status: "Active", mfa: false, lastLogin: "2026-10-23T08:47:00", createdAt: "2023-06-02" },
    { id: "USR-4", name: "Arjun Chopra", email: "arjun.chopra@example.com", phone: "+91 82462 49346", roleKey: "resident", role: "Resident / Owner", status: "Active", mfa: true, lastLogin: "2026-10-22T20:15:00", createdAt: "2024-01-18" },
    { id: "USR-5", name: "Varun Reddy", email: "varun.reddy@example.com", phone: "+91 93456 70012", roleKey: "tenant", role: "Tenant", status: "Active", mfa: false, lastLogin: "2026-10-21T19:32:00", createdAt: "2025-02-09" },
    { id: "USR-6", name: "Ravi Kadam", email: "ravi.kadam@greenwood.in", phone: "+91 97654 22018", roleKey: "security", role: "Security Staff", status: "Active", mfa: false, lastLogin: "2026-10-23T06:02:00", createdAt: "2023-05-20" },
    { id: "USR-7", name: "Ramesh Pawar", email: "ramesh.pawar@greenwood.in", phone: "+91 98901 33467", roleKey: "maintenance", role: "Maintenance Staff", status: "Active", mfa: false, lastLogin: "2026-10-23T07:41:00", createdAt: "2023-05-20" },
    { id: "USR-8", name: "Priya Desai", email: "priya.desai@greenwood.in", phone: "+91 99870 11224", roleKey: "admin", role: "Society Admin", status: "Invited", mfa: false, lastLogin: null, createdAt: "2026-10-19" },
    { id: "USR-9", name: "Karan Malhotra", email: "karan.malhotra@greenwood.in", phone: "+91 90213 88910", roleKey: "accountant", role: "Accountant", status: "Suspended", mfa: false, lastLogin: "2026-09-12T14:22:00", createdAt: "2024-08-03" },
    { id: "USR-10", name: "Platform Ops", email: "ops@monkeycode.ai", phone: "+91 90000 00001", roleKey: "super_admin", role: "Super Admin", status: "Active", mfa: true, lastLogin: "2026-10-23T07:05:00", createdAt: "2022-11-01" },
  ];

  data.loginHistory = [
    { id: "LH-1", userId: "USR-1", name: "Aarav Sharma", role: "Society Admin", at: "2026-10-23T09:12:00", ip: "10.12.4.11", device: "Chrome 130 · macOS", location: "Pune, IN", result: "Success" },
    { id: "LH-2", userId: "USR-3", name: "Nikhil Desai", role: "Accountant", at: "2026-10-23T08:47:00", ip: "10.12.4.18", device: "Edge 130 · Windows", location: "Pune, IN", result: "Success" },
    { id: "LH-3", userId: "USR-7", name: "Ramesh Pawar", role: "Maintenance Staff", at: "2026-10-23T07:41:00", ip: "10.12.4.44", device: "Android · Chrome Mobile", location: "Pune, IN", result: "Success" },
    { id: "LH-4", userId: "USR-10", name: "Platform Ops", role: "Super Admin", at: "2026-10-23T07:05:00", ip: "103.21.58.14", device: "Safari 18 · macOS", location: "Mumbai, IN", result: "Success" },
    { id: "LH-5", userId: "USR-6", name: "Ravi Kadam", role: "Security Staff", at: "2026-10-23T06:02:00", ip: "10.12.4.31", device: "Android · Chrome Mobile", location: "Pune, IN", result: "Success" },
    { id: "LH-6", userId: "USR-9", name: "Karan Malhotra", role: "Accountant", at: "2026-10-22T22:18:00", ip: "45.118.60.9", device: "Firefox 132 · Linux", location: "Unknown", result: "Blocked" },
    { id: "LH-7", userId: "USR-2", name: "Meera Iyer", role: "Chairman", at: "2026-10-22T18:04:00", ip: "10.12.4.12", device: "Chrome 130 · Windows", location: "Pune, IN", result: "Success" },
    { id: "LH-8", userId: "USR-4", name: "Arjun Chopra", role: "Resident / Owner", at: "2026-10-22T20:15:00", ip: "49.36.220.44", device: "iOS · Safari Mobile", location: "Pune, IN", result: "Success" },
    { id: "LH-9", userId: "USR-5", name: "Varun Reddy", role: "Tenant", at: "2026-10-21T19:32:00", ip: "49.36.188.21", device: "Android · Chrome Mobile", location: "Pune, IN", result: "Success" },
    { id: "LH-10", userId: "USR-9", name: "Karan Malhotra", role: "Accountant", at: "2026-10-20T11:46:00", ip: "45.118.60.9", device: "Firefox 132 · Linux", location: "Unknown", result: "Failed" },
    { id: "LH-11", userId: "USR-1", name: "Aarav Sharma", role: "Society Admin", at: "2026-10-21T09:04:00", ip: "10.12.4.11", device: "Chrome 130 · macOS", location: "Pune, IN", result: "Success" },
    { id: "LH-12", userId: "USR-2", name: "Meera Iyer", role: "Chairman", at: "2026-10-20T17:28:00", ip: "10.12.4.12", device: "Chrome 130 · Windows", location: "Pune, IN", result: "Success" },
  ];

  return data;
}

function seedAdvanced(data) {
  if (data.parking) return data;

  const allottedMembers = data.members.filter((m) => m.parking);
  const models = ["Maruti Swift", "Hyundai Creta", "Honda Activa", "Tata Nexon", "Royal Enfield Classic", "Toyota Innova", "Bajaj Chetak", "Honda City"];
  const vehicleLetters = ["AB", "CD", "EF", "GH"];
  const parking = [];
  let parked = 0;

  ["A", "B", "C", "D"].forEach((wing, wi) => {
    for (let n = 1; n <= 6; n++) {
      const vacant = (wing === "B" && n === 5) || (wing === "C" && n === 2) || (wing === "D" && n === 4);
      const member = vacant ? null : allottedMembers[parked++ % allottedMembers.length];
      const isBike = n % 4 === 0;
      const type = n === 1 ? "Covered" : n <= 4 ? "Covered" : "Open";
      parking.push({
        id: `PK-${wing}-${String(n).padStart(2, "0")}`,
        code: `${wing}-${String(n).padStart(2, "0")}`,
        wing,
        type,
        floor: n <= 3 ? "B1" : "Ground",
        vehicleCategory: isBike ? "Two-wheeler" : "Car",
        allotmentType: member ? "permanent" : null,
        notes: "",
        status: member ? "Allotted" : "Vacant",
        memberId: member ? member.id : null,
        memberName: member ? member.name : null,
        unit: member ? member.unit : null,
        vehicle: member
          ? {
              type: isBike ? "Two-wheeler" : "Car",
              number: `MH 12 ${vehicleLetters[wi]} ${1000 + wi * 100 + n * 7}`,
              model: models[(wi * 6 + n) % models.length],
            }
          : null,
        monthlyCharge: member ? (isBike ? 150 : 400) : 0,
        since: member ? `202${4 + (n % 3)}-0${(n % 8) + 1}-12` : null,
      });
    }
  });

  for (let n = 1; n <= 4; n++) {
    parking.push({
      id: `PK-V-${String(n).padStart(2, "0")}`,
      code: `V-${String(n).padStart(2, "0")}`,
      wing: "Visitor",
      type: "Open",
      floor: "Ground",
      vehicleCategory: "Car",
      allotmentType: null,
      notes: "",
      status: "Visitor",
      memberId: null,
      memberName: null,
      unit: null,
      vehicle: null,
      monthlyCharge: 0,
      since: null,
    });
  }
  data.parking = parking;

  data.assets = [
    { id: "AST-1", name: "Passenger Lift 1", category: "Lift", location: "A Wing lobby", installed: "2015-03-12", vendor: "Otis Elevators", value: 1850000, status: "Operational", lastService: "2026-09-18", nextService: "2026-12-18", warrantyUntil: "2027-03-31", serial: "OT-88412" },
    { id: "AST-2", name: "Passenger Lift 2", category: "Lift", location: "B Wing lobby", installed: "2015-03-12", vendor: "Otis Elevators", value: 1850000, status: "Service due", lastService: "2026-07-02", nextService: "2026-10-02", warrantyUntil: "2027-03-31", serial: "OT-88413" },
    { id: "AST-3", name: "Diesel Generator 125 kVA", category: "Generator", location: "Basement utility room", installed: "2018-06-20", vendor: "Cummins India", value: 980000, status: "Operational", lastService: "2026-09-28", nextService: "2026-12-28", warrantyUntil: "2026-06-20", serial: "CM-55201" },
    { id: "AST-4", name: "Water Booster Pump", category: "Pump", location: "Terrace pump room", installed: "2019-02-14", vendor: "AquaPure Systems", value: 240000, status: "Under repair", lastService: "2026-08-11", nextService: "2026-11-11", warrantyUntil: "2027-02-14", serial: "AP-19022" },
    { id: "AST-5", name: "Fire Alarm Panel", category: "Fire safety", location: "Security cabin", installed: "2017-11-05", vendor: "SecurePro Services", value: 365000, status: "Operational", lastService: "2026-08-22", nextService: "2026-11-22", warrantyUntil: "2026-11-05", serial: "SP-FA-771" },
    { id: "AST-6", name: "CCTV Network — 32 cameras", category: "Security", location: "All wings & gates", installed: "2022-01-19", vendor: "SecurePro Services", value: 720000, status: "Operational", lastService: "2026-10-01", nextService: "2027-01-01", warrantyUntil: "2027-01-19", serial: "SP-CCTV-32" },
    { id: "AST-7", name: "Clubhouse Split ACs (4)", category: "Electrical", location: "Clubhouse", installed: "2021-04-08", vendor: "Spark Electricals", value: 280000, status: "Operational", lastService: "2026-09-12", nextService: "2026-12-12", warrantyUntil: "2026-04-08", serial: "SE-AC-441" },
    { id: "AST-8", name: "Swimming Pool Filtration", category: "Pump", location: "Pool plant room", installed: "2016-09-30", vendor: "AquaPure Systems", value: 410000, status: "Service due", lastService: "2026-06-30", nextService: "2026-09-30", warrantyUntil: "2026-09-30", serial: "AP-FIL-220" },
    { id: "AST-9", name: "Community Hall Projector", category: "Furniture", location: "Community Hall", installed: "2023-05-16", vendor: "OfficeMart", value: 95000, status: "Operational", lastService: "2026-05-16", nextService: "2027-05-16", warrantyUntil: "2026-05-16", serial: "OM-PJ-901" },
    { id: "AST-10", name: "Garden Borewell Pump", category: "Pump", location: "Central lawn", installed: "2020-07-22", vendor: "GreenScape Landscaping", value: 135000, status: "Operational", lastService: "2026-10-04", nextService: "2027-01-04", warrantyUntil: "2026-07-22", serial: "GS-BW-113" },
  ];

  data.inventory = [
    { id: "STK-1", name: "LED tube lights 20W", category: "Electrical", unit: "pieces", stock: 38, minStock: 20, location: "Store room", lastIssued: "2026-10-18", unitCost: 320 },
    { id: "STK-2", name: "Floor cleaner concentrate", category: "Housekeeping", unit: "litres", stock: 12, minStock: 15, location: "Housekeeping store", lastIssued: "2026-10-20", unitCost: 280 },
    { id: "STK-3", name: "Water pump mechanical seal", category: "Plumbing", unit: "pieces", stock: 3, minStock: 4, location: "Pump room", lastIssued: "2026-10-11", unitCost: 1450 },
    { id: "STK-4", name: "Elevator gear oil", category: "Lift", unit: "litres", stock: 18, minStock: 10, location: "Basement store", lastIssued: "2026-09-18", unitCost: 620 },
    { id: "STK-5", name: "Garden hose 20m", category: "Landscaping", unit: "rolls", stock: 2, minStock: 2, location: "Garden shed", lastIssued: "2026-08-30", unitCost: 1800 },
    { id: "STK-6", name: "Fire extinguisher refills", category: "Fire safety", unit: "units", stock: 6, minStock: 8, location: "Security cabin", lastIssued: "2026-10-02", unitCost: 950 },
    { id: "STK-7", name: "A4 printer paper", category: "Office", unit: "reams", stock: 14, minStock: 6, location: "Society office", lastIssued: "2026-10-16", unitCost: 340 },
    { id: "STK-8", name: "First-aid kit refill", category: "Safety", unit: "kits", stock: 4, minStock: 3, location: "Security cabin", lastIssued: "2026-09-22", unitCost: 1250 },
  ];

  data.expenseClaims = [
    { id: "EXP-1001", title: "Lift AMC quarterly payment", category: "Lifts & AMC", vendor: "Otis Elevators", amount: 84000, date: "2026-10-18", requestedBy: "Ramesh Pawar", status: "Pending", approvedBy: null, notes: "Q3 AMC as per contract; invoice attached.", paidOn: null },
    { id: "EXP-1002", title: "Water tank cleaning — October", category: "Water & Electricity", vendor: "AquaPure Systems", amount: 26000, date: "2026-10-16", requestedBy: "Aarav Sharma", status: "Pending", approvedBy: null, notes: "Annual deep clean of overhead and underground tanks.", paidOn: null },
    { id: "EXP-1003", title: "Diwali event advance", category: "Events", vendor: "EventCraft Decor", amount: 45000, date: "2026-10-14", requestedBy: "Priya Desai", status: "Pending", approvedBy: null, notes: "50% advance for stage, lights and sound.", paidOn: null },
    { id: "EXP-1004", title: "Security staffing — September", category: "Security Staff", vendor: "SecurePro Services", amount: 148000, date: "2026-10-05", requestedBy: "Aarav Sharma", status: "Paid", approvedBy: "Meera Iyer", notes: "Monthly staffing invoice, 4 guards + supervisor.", paidOn: "2026-10-08" },
    { id: "EXP-1005", title: "Lift spare parts replacement", category: "Lifts & AMC", vendor: "Otis Elevators", amount: 32500, date: "2026-10-02", requestedBy: "Ramesh Pawar", status: "Approved", approvedBy: "Meera Iyer", notes: "Door sensor and rope tension kit for Lift 2.", paidOn: null },
    { id: "EXP-1006", title: "Garden seasonal plants", category: "Landscaping", vendor: "GreenScape Landscaping", amount: 18500, date: "2026-09-27", requestedBy: "Ganesh Patil", status: "Approved", approvedBy: "Aarav Sharma", notes: "Winter flowering plants for central lawn.", paidOn: null },
    { id: "EXP-1007", title: "Clubhouse furniture polish", category: "Repairs", vendor: "OfficeMart", amount: 7200, date: "2026-09-21", requestedBy: "Sunita More", status: "Paid", approvedBy: "Nikhil Desai", notes: "Quarterly polishing of clubhouse sofas and tables.", paidOn: "2026-09-24" },
    { id: "EXP-1008", title: "Additional parking signage", category: "Repairs", vendor: "SignWorks", amount: 9800, date: "2026-09-18", requestedBy: "Ravi Kadam", status: "Rejected", approvedBy: "Meera Iyer", notes: "Rejected — existing signage is adequate for this year.", paidOn: null },
  ];

  const votes = (forCount, againstCount, abstainCount, start = 0) => {
    const out = [];
    const choice = (count, value) => {
      for (let i = 0; i < count; i++) {
        const member = data.members[(start + out.length) % data.members.length];
        out.push({ memberId: member.id, choice: value, at: "2026-10-15T18:30:00" });
      }
    };
    choice(forCount, "For");
    choice(againstCount, "Against");
    choice(abstainCount, "Abstain");
    return out;
  };

  data.resolutions = [
    { id: "RES-1", title: "Facade painting special levy of ₹4,500 per flat", description: "Approval of the special levy to fund the full external facade painting and waterproofing project, payable in two instalments.", type: "EGM", meetingId: "MTG-3", openedAt: "2026-09-06", closesAt: "2026-09-20", status: "Passed", eligible: data.members.length, votes: votes(43, 6, 4), closedAt: "2026-09-20" },
    { id: "RES-2", title: "Increase night security coverage", description: "Proposal to add one additional night guard at the rear gate, increasing monthly security cost by ₹17,000.", type: "Committee", meetingId: "MTG-2", openedAt: "2026-10-12", closesAt: "2026-10-19", status: "Rejected", eligible: data.members.length, votes: votes(18, 25, 7, 5), closedAt: "2026-10-19" },
    { id: "RES-3", title: "Install EV charging points in the basement", description: "Install four slow-charging points in basement 2 with metered billing through the society app.", type: "Committee", meetingId: null, openedAt: "2026-10-16", closesAt: "2026-10-30", status: "Open", eligible: data.members.length, votes: votes(24, 5, 9, 11), closedAt: null },
    { id: "RES-4", title: "Approve Diwali celebration budget of ₹1,20,000", description: "Community event budget covering decor, sound, cultural programme prizes and community dinner.", type: "Event", meetingId: "MTG-4", openedAt: "2026-10-18", closesAt: "2026-10-28", status: "Open", eligible: data.members.length, votes: votes(31, 2, 6, 3), closedAt: null },
  ];

  data.auditLogs = [
    { id: "AUD-1001", at: "2026-10-21T09:42:00", actor: "Nikhil Desai", role: "Accountant", action: "Payment recorded", entity: "INV-0048", detail: "₹5,990 via UPI", ip: "10.12.4.18" },
    { id: "AUD-1002", at: "2026-10-21T09:18:00", actor: "Aarav Sharma", role: "Society Admin", action: "Notice published", entity: "NTC-1001", detail: "Water tank cleaning on 24 October", ip: "10.12.4.11" },
    { id: "AUD-1003", at: "2026-10-20T18:55:00", actor: "Ravi Kadam", role: "Security Staff", action: "Visitor checked in", entity: "VIS-3001", detail: "Rohit Sharma · A-402", ip: "10.12.4.31" },
    { id: "AUD-1004", at: "2026-10-20T17:22:00", actor: "Meera Iyer", role: "Chairman", action: "Expense approved", entity: "EXP-1005", detail: "Lift spare parts · ₹32,500", ip: "10.12.4.12" },
    { id: "AUD-1005", at: "2026-10-20T15:10:00", actor: "Ramesh Pawar", role: "Maintenance Staff", action: "Complaint updated", entity: "CMP-2001", detail: "Status changed to In Progress", ip: "10.12.4.44" },
    { id: "AUD-1006", at: "2026-10-19T11:05:00", actor: "Aarav Sharma", role: "Society Admin", action: "Document uploaded", entity: "DOC-8", detail: "Festival event budget — Diwali 2026", ip: "10.12.4.11" },
    { id: "AUD-1007", at: "2026-10-18T16:40:00", actor: "Nikhil Desai", role: "Accountant", action: "Invoices generated", entity: "2026-10", detail: "56 maintenance invoices issued", ip: "10.12.4.18" },
    { id: "AUD-1008", at: "2026-10-17T10:15:00", actor: "Aarav Sharma", role: "Society Admin", action: "Parking assigned", entity: "PK-A-04", detail: "A-402 · MH 12 AB 1028", ip: "10.12.4.11" },
    { id: "AUD-1009", at: "2026-10-16T19:02:00", actor: "Meera Iyer", role: "Chairman", action: "Meeting scheduled", entity: "MTG-4", detail: "Diwali celebration & cultural evening", ip: "10.12.4.12" },
    { id: "AUD-1010", at: "2026-10-15T12:38:00", actor: "Aarav Sharma", role: "Society Admin", action: "Settings updated", entity: "billing", detail: "Late fee changed to ₹250", ip: "10.12.4.11" },
  ];

  return data;
}

function load() {
  if (fs.existsSync(DB_PATH)) {
    try {
      const data = JSON.parse(fs.readFileSync(DB_PATH, "utf8"));
      let changed = false;
      if (!data.complaints) {
        seedOperations(data);
        changed = true;
      }
      if (!data.parking) {
        seedAdvanced(data);
        changed = true;
      }
      if (!data.users) {
        seedAccess(data);
        changed = true;
      }
      if (!data.services) {
        seedServices(data);
        changed = true;
      }
      if (!data.polls) {
        seedPolls(data);
        changed = true;
      }
      if (!data.pets) {
        seedPets(data);
        changed = true;
      }
      if (!data.bankAccounts) {
        seedBankAccounts(data);
        changed = true;
      }
      if (data.settings?.payments?.upiId === "greenwood@society") {
        data.settings.payments.upiId = "deepkiran@society";
        changed = true;
      }
      if (Array.isArray(data.bankAccounts) && data.bankAccounts.some((a) => a.upiId === undefined || a.upiId === "greenwood@society")) {
        const societyUpi = data.settings?.payments?.upiId || "deepkiran@society";
        data.bankAccounts = data.bankAccounts.map((a) => ({
          ...a,
          upiId: a.upiId === "greenwood@society" ? societyUpi : (a.upiId || (a.primary ? societyUpi : "")),
        }));
        changed = true;
      }
      if (!data.team) {
        seedTeam(data);
        changed = true;
      }
      if (Array.isArray(data.team) && data.team.some((m) => !m.username)) {
        data.team = data.team.map((m) => (
          m.username
            ? m
            : {
                ...m,
                username: String(m.name || `member${m.id}`).toLowerCase().replace(/[^a-z0-9]+/g, ".").replace(/^\.|\.$/g, ""),
                passwordSet: true,
                temporaryPassword: false,
                mustChangePassword: false,
              }
        ));
        changed = true;
      }
      if (data.settings?.billing && !Array.isArray(data.settings.billing.components)) {
        data.settings.billing = {
          ...data.settings.billing,
          components: seedBillingComponents(),
        };
        changed = true;
      }
      if (data.parking && data.parking.some((slot) => slot.floor === undefined)) {
        data.parking = data.parking.map((slot) => ({
          ...slot,
          floor: slot.floor ?? (slot.wing === "Visitor" ? "Ground" : "B1"),
          vehicleCategory: slot.vehicleCategory ?? slot.vehicle?.type ?? "Car",
          allotmentType: slot.allotmentType ?? (slot.status === "Allotted" ? "permanent" : null),
          notes: slot.notes ?? "",
        }));
        changed = true;
      }
      if (!data.expenseCategories) {
        seedExpenseCategories(data);
        changed = true;
      }
      if (!data.licenses) {
        seedLicenses(data);
        changed = true;
      }
      if (data.society && data.society.name === "Greenwood Heights") {
        data.society.name = "Deep-Kiran Society";
        data.society.legalName = "Deep-Kiran Co-operative Housing Society Ltd.";
        data.society.address = data.settings?.society?.address || "Kopari colony thanekar wadi Thane-E";
        changed = true;
      }
      if (data.settings?.society?.name === "Greenwood Heights") {
        data.settings.society.name = "Deep-Kiran Society";
        data.settings.society.address = "Kopari colony thanekar wadi Thane-E";
        data.settings.society.email = "office@deepkiran.in";
        changed = true;
      }
      if (Array.isArray(data.societies) && data.societies.some((s) => s.name === "Greenwood Heights")) {
        data.societies = data.societies.map((s) => s.name === "Greenwood Heights" ? { ...s, name: "Deep-Kiran Society", city: "Thane" } : s);
        changed = true;
      }
      if (changed) persist(data);
      return data;
    } catch (err) {
      return seed();
    }
  }
  const data = seed();
  persist(data);
  return data;
}

function persist(data) {
  const json = JSON.stringify(data, null, 2);
  const tmp = `${DB_PATH}.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2, 8)}.tmp`;
  fs.writeFileSync(tmp, json);
  try {
    fs.renameSync(tmp, DB_PATH);
  } catch (err) {
    try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    throw err;
  }
}

module.exports = { load, persist, periodLabel, DB_PATH };
