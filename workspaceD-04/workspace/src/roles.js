export const FALLBACK_ROLE = "admin";

export const ROLES = {
  admin: {
    key: "admin",
    label: "Society Admin",
    short: "Admin",
    person: "Aarav Sharma",
    home: "/",
    access: [
      "/", "/members", "/billing", "/payments", "/reconciliation", "/reports",
      "/complaints", "/notices", "/visitors", "/amenities", "/staff", "/documents",
      "/meetings", "/settings", "/parking", "/assets", "/expenses", "/resolutions", "/audit",
      "/buildings", "/access", "/team", "/services", "/polls", "/pets", "/bank-accounts", "/expense-categories",
      "/profile",
    ],
    card: {
      icon: "sparkles",
      title: "Audit-ready books",
      copy: "Every receipt is matched against the bank statement automatically.",
      link: "/reconciliation",
      linkLabel: "Review reconciliation",
    },
  },
  chairman: {
    key: "chairman",
    label: "Chairman",
    short: "Chairman",
    person: "Meera Iyer",
    home: "/",
    access: [
      "/", "/members", "/billing", "/payments", "/reconciliation", "/reports",
      "/complaints", "/notices", "/visitors", "/amenities", "/staff", "/documents", "/meetings",
      "/parking", "/assets", "/expenses", "/resolutions", "/audit", "/buildings", "/team", "/services", "/polls", "/pets", "/bank-accounts", "/expense-categories",
      "/profile",
    ],
    card: {
      icon: "shield",
      title: "Committee oversight",
      copy: "Approve expenses, review complaints and monitor collection health.",
      link: "/complaints",
      linkLabel: "Review open complaints",
    },
  },
  accountant: {
    key: "accountant",
    label: "Accountant",
    short: "Accounts",
    person: "Nikhil Desai",
    home: "/",
    access: [
      "/", "/billing", "/payments", "/reconciliation", "/reports", "/documents", "/notices",
      "/expenses", "/audit", "/buildings", "/services", "/bank-accounts", "/expense-categories",
      "/profile",
    ],
    card: {
      icon: "scale",
      title: "Books in balance",
      copy: "4 receipts are waiting to be matched with the bank statement.",
      link: "/reconciliation",
      linkLabel: "Open reconciliation",
    },
  },
  resident: {
    key: "resident",
    label: "Resident / Owner",
    short: "Resident",
    person: "Arjun Chopra",
    memberId: "M-1001",
    home: "/portal",
    access: ["/portal", "/billing", "/payments", "/complaints", "/notices", "/amenities", "/documents", "/meetings", "/parking", "/resolutions", "/services", "/polls", "/pets", "/profile"],
    card: {
      icon: "home",
      title: "Your society, online",
      copy: "Pay maintenance, raise complaints and book amenities from one place.",
      link: "/portal",
      linkLabel: "Go to my home",
    },
  },
  tenant: {
    key: "tenant",
    label: "Tenant",
    short: "Tenant",
    person: "Varun Reddy",
    memberId: "M-1008",
    home: "/portal",
    access: ["/portal", "/billing", "/payments", "/complaints", "/notices", "/amenities", "/documents", "/meetings", "/parking", "/resolutions", "/services", "/polls", "/pets", "/profile"],
    card: {
      icon: "home",
      title: "Tenant services",
      copy: "View notices, raise a complaint or book a society amenity.",
      link: "/portal",
      linkLabel: "Go to my home",
    },
  },
  security: {
    key: "security",
    label: "Security Staff",
    short: "Security",
    person: "Ravi Kadam",
    home: "/visitors",
    access: ["/visitors", "/notices", "/complaints", "/parking", "/profile"],
    card: {
      icon: "shield",
      title: "Gate desk",
      copy: "Log every visitor, delivery and vehicle. Pre-approved guests check in faster.",
      link: "/visitors",
      linkLabel: "Open visitor log",
    },
  },
  maintenance: {
    key: "maintenance",
    label: "Maintenance Staff",
    short: "Maintenance",
    person: "Ramesh Pawar",
    home: "/tasks",
    access: ["/tasks", "/complaints", "/notices", "/assets", "/services", "/profile"],
    card: {
      icon: "invoice",
      title: "Work orders",
      copy: "Start assigned jobs, update progress and mark them resolved.",
      link: "/tasks",
      linkLabel: "View my tasks",
    },
  },
  super_admin: {
    key: "super_admin",
    label: "Super Admin",
    short: "Platform",
    person: "Platform Ops",
    home: "/licenses",
    access: ["/licenses", "/societies", "/societies/new", "/users", "/users/new", "/ads", "/ads/new", "/delivery-companies", "/roles", "/languages", "/subscriptions", "/notifications", "/system-update", "/system-settings", "/profile"],
    card: {
      icon: "shield",
      title: "Platform licenses",
      copy: "Connect the core system license and activate addon purchase keys.",
      link: "/licenses",
      linkLabel: "Open license manager",
    },
  },
};

export const ROLE_LIST = Object.values(ROLES);

export function loadRole() {
  if (typeof window === "undefined") return ROLES[FALLBACK_ROLE];
  const stored = window.localStorage.getItem("gh-role");
  return ROLES[stored] || ROLES[FALLBACK_ROLE];
}
