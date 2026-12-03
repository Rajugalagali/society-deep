import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import Layout from "./components/Layout";
import { ToastProvider } from "./components/UI";
import { RoleProvider, useRole } from "./RoleContext";
import { ThemeProvider } from "./ThemeContext";
import Login from "./pages/Login";
import Overview from "./pages/Overview";
import Members from "./pages/Members";
import Billing from "./pages/Billing";
import Payments from "./pages/Payments";
import Reconciliation from "./pages/Reconciliation";
import Reports from "./pages/Reports";
import Complaints from "./pages/Complaints";
import Notices from "./pages/Notices";
import Visitors from "./pages/Visitors";
import Amenities from "./pages/Amenities";
import Staff from "./pages/Staff";
import Documents from "./pages/Documents";
import Meetings from "./pages/Meetings";
import Settings from "./pages/Settings";
import Portal from "./pages/Portal";
import Tasks from "./pages/Tasks";
import Societies from "./pages/Societies";
import CreateSociety from "./pages/CreateSociety";
import Users from "./pages/Users";
import UserForm from "./pages/UserForm";
import Ads from "./pages/Ads";
import AdCampaignForm from "./pages/AdCampaignForm";
import DeliveryCompanies from "./pages/DeliveryCompanies";
import Roles from "./pages/Roles";
import Languages from "./pages/Languages";
import Subscriptions from "./pages/Subscriptions";
import NotificationSettings from "./pages/NotificationSettings";
import NotificationTemplate from "./pages/NotificationTemplate";
import SystemUpdate from "./pages/SystemUpdate";
import SystemSettings from "./pages/SystemSettings";
import Parking from "./pages/Parking";
import Services from "./pages/Services";
import Polls from "./pages/Polls";
import Pets from "./pages/Pets";
import BankAccounts from "./pages/BankAccounts";
import Assets from "./pages/Assets";
import Expenses from "./pages/Expenses";
import ExpenseCategories from "./pages/ExpenseCategories";
import Resolutions from "./pages/Resolutions";
import Audit from "./pages/Audit";
import Buildings from "./pages/Buildings";
import Access from "./pages/Access";
import Team from "./pages/Team";
import Profile from "./pages/Profile";
import Licenses from "./pages/Licenses";

function Guard({ children }) {
  const { authed } = useRole();
  if (!authed) return <Navigate to="/login" replace />;
  return children;
}

function Guest({ children }) {
  const { authed, role } = useRole();
  if (authed) return <Navigate to={role?.home || "/"} replace />;
  return children;
}

export default function App() {
  return (
    <ThemeProvider>
    <RoleProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            <Route path="/login" element={<Guest><Login /></Guest>} />
            <Route element={<Guard><Layout /></Guard>}>
              <Route index element={<Overview />} />
              <Route path="dashboard" element={<Overview />} />
              <Route path="members" element={<Members />} />
              <Route path="billing" element={<Billing />} />
              <Route path="payments" element={<Payments />} />
              <Route path="reconciliation" element={<Reconciliation />} />
              <Route path="reports" element={<Reports />} />
              <Route path="complaints" element={<Complaints />} />
              <Route path="notices" element={<Notices />} />
              <Route path="visitors" element={<Visitors />} />
              <Route path="amenities" element={<Amenities />} />
              <Route path="staff" element={<Staff />} />
              <Route path="documents" element={<Documents />} />
              <Route path="meetings" element={<Meetings />} />
              <Route path="settings" element={<Settings />} />
              <Route path="portal" element={<Portal />} />
              <Route path="tasks" element={<Tasks />} />
              <Route path="societies" element={<Societies />} />
              <Route path="societies/new" element={<CreateSociety />} />
              <Route path="users" element={<Users />} />
              <Route path="users/new" element={<UserForm />} />
              <Route path="users/:id/edit" element={<UserForm />} />
              <Route path="ads" element={<Ads />} />
              <Route path="ads/new" element={<AdCampaignForm />} />
              <Route path="ads/:id/edit" element={<AdCampaignForm />} />
              <Route path="delivery-companies" element={<DeliveryCompanies />} />
              <Route path="roles" element={<Roles />} />
              <Route path="languages" element={<Languages />} />
              <Route path="subscriptions" element={<Subscriptions />} />
              <Route path="notifications" element={<NotificationSettings />} />
              <Route path="notifications/:id" element={<NotificationTemplate />} />
              <Route path="system-update" element={<SystemUpdate />} />
              <Route path="system-settings" element={<SystemSettings />} />
              <Route path="licenses" element={<Licenses />} />
              <Route path="parking" element={<Parking />} />
              <Route path="services" element={<Services />} />
              <Route path="polls" element={<Polls />} />
              <Route path="pets" element={<Pets />} />
              <Route path="bank-accounts" element={<BankAccounts />} />
              <Route path="assets" element={<Assets />} />
              <Route path="expenses" element={<Expenses />} />
              <Route path="expense-categories" element={<ExpenseCategories />} />
              <Route path="resolutions" element={<Resolutions />} />
              <Route path="audit" element={<Audit />} />
              <Route path="buildings" element={<Buildings />} />
              <Route path="access" element={<Access />} />
              <Route path="team" element={<Team />} />
              <Route path="profile" element={<Profile />} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </RoleProvider>
    </ThemeProvider>
  );
}
