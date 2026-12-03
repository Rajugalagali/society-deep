import { useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { apiSend } from "../api";
import { useFetch } from "../utils";
import Icon from "../components/Icons";
import {
  Avatar, Badge, Button, EmptyState, Field, Input, LoadingBlock, Modal,
  PageHeader, Select, useToast,
} from "../components/UI";

const ROLE_TONE = {
  admin: "blue",
  chairman: "violet",
  accountant: "blue",
  manager: "blue",
  security: "amber",
  maintenance: "gray",
  super_admin: "violet",
  resident: "gray",
};

const emptyFilters = { query: "", societyId: "all", roleKey: "all" };

export default function Users() {
  const toast = useToast();
  const navigate = useNavigate();
  const { data, loading, reload } = useFetch("/api/platform-users");
  const [draft, setDraft] = useState(emptyFilters);
  const [filters, setFilters] = useState(emptyFilters);
  const [openGroups, setOpenGroups] = useState({});
  const [viewing, setViewing] = useState(null);
  const [confirming, setConfirming] = useState(null);

  const users = data?.users || [];
  const societies = data?.societies || [];
  const roles = data?.roles || [];

  const visible = useMemo(() => {
    const search = filters.query.trim().toLowerCase();
    return users.filter((user) => {
      const matchSearch =
        !search ||
        `${user.name} ${user.email} ${user.phone} ${user.role} ${user.societyName}`.toLowerCase().includes(search);
      const matchSociety = filters.societyId === "all" || user.societyId === filters.societyId;
      const matchRole = filters.roleKey === "all" || user.roleKey === filters.roleKey;
      return matchSearch && matchSociety && matchRole;
    });
  }, [users, filters]);

  const groups = useMemo(() => {
    const map = new Map();
    visible.forEach((user) => {
      const key = user.societyId || "unassigned";
      const name = user.societyName || "Unassigned";
      if (!map.has(key)) map.set(key, { id: key, name, users: [] });
      map.get(key).users.push(user);
    });
    return [...map.values()].sort((a, b) => a.name.localeCompare(b.name));
  }, [visible]);

  const isOpen = (id) => openGroups[id] !== false;

  const remove = async () => {
    if (!confirming) return;
    try {
      await apiSend(`/api/platform-users/${confirming.id}`, null, "DELETE");
      toast(`${confirming.name} removed`);
      setConfirming(null);
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page users-page">
      <PageHeader
        title="Users Management"
        description="Manage system users, roles, and permissions across all societies."
      >
        <Button icon="plus" onClick={() => navigate("/users/new")}>Add New User</Button>
      </PageHeader>

      <section className="users-filters">
        <Field label="Search">
          <div className="input-icon">
            <Icon name="search" size={15} />
            <Input
              placeholder="Search by name, email, or phone..."
              value={draft.query}
              onChange={(e) => setDraft((f) => ({ ...f, query: e.target.value }))}
            />
          </div>
        </Field>
        <Field label="Society">
          <Select value={draft.societyId} onChange={(e) => setDraft((f) => ({ ...f, societyId: e.target.value }))}>
            <option value="all">All Societies</option>
            {societies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
          </Select>
        </Field>
        <Field label="Role">
          <Select value={draft.roleKey} onChange={(e) => setDraft((f) => ({ ...f, roleKey: e.target.value }))}>
            <option value="all">All Roles</option>
            {roles.map((r) => <option key={r.key} value={r.key}>{r.label}</option>)}
          </Select>
        </Field>
        <Button variant="subtle" className="users-apply" onClick={() => setFilters(draft)}>Apply Filters</Button>
      </section>

      {loading && !data ? (
        <LoadingBlock rows={4} />
      ) : !groups.length ? (
        <EmptyState icon="users" title="No users found" description="Try a different search or create a new user." />
      ) : (
        <div className="users-groups">
          {groups.map((group) => (
            <section key={group.id} className="users-group">
              <button type="button" className="users-group-head" onClick={() => setOpenGroups((o) => ({ ...o, [group.id]: !isOpen(group.id) }))}>
                <span className="users-group-icon"><Icon name="building" size={16} /></span>
                <div>
                  <strong>{group.name}</strong>
                  <span><Icon name="users" size={12} /> {group.users.length} Users</span>
                </div>
                <Icon name="chevronDown" size={16} className={isOpen(group.id) ? "is-open" : ""} />
              </button>
              {isOpen(group.id) && (
                <div className="table-wrap">
                  <table className="table users-table">
                    <thead>
                      <tr>
                        <th>User</th>
                        <th>Contact</th>
                        <th>Role</th>
                        <th>Status</th>
                        <th className="right">Actions</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.users.map((user) => (
                        <tr key={user.id}>
                          <td>
                            <div className="cell-person">
                              <Avatar name={user.name} size={36} />
                              <div>
                                <strong>
                                  {user.name}
                                  {!user.directoryVisible && <em className="private-chip">Private</em>}
                                </strong>
                              </div>
                            </div>
                          </td>
                          <td>
                            <div className="user-contact">
                              <span><Icon name="mail" size={13} />{user.email || "—"}</span>
                              <span><Icon name="phone" size={13} />{user.phone || "—"}</span>
                            </div>
                          </td>
                          <td><Badge tone={ROLE_TONE[user.roleKey] || "gray"}>{user.role}</Badge></td>
                          <td>
                            <span className={`status-chip status-${user.status.toLowerCase()}`}>
                              <Icon name="check" size={12} /> {user.status}
                            </span>
                          </td>
                          <td className="right">
                            <div className="row-actions">
                              <button className="icon-btn" onClick={() => setViewing(user)} aria-label={`View ${user.name}`} title="View">
                                <Icon name="eye" size={16} />
                              </button>
                              <button className="icon-btn" onClick={() => navigate(`/users/${user.id}/edit`)} aria-label={`Edit ${user.name}`} title="Edit">
                                <Icon name="edit" size={16} />
                              </button>
                              <button className="icon-btn" onClick={() => setConfirming(user)} aria-label={`Delete ${user.name}`} title="Delete">
                                <Icon name="trash" size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          ))}
        </div>
      )}

      <Modal
        open={Boolean(viewing)}
        onClose={() => setViewing(null)}
        title={viewing?.name || "User"}
        subtitle={viewing?.role}
        footer={<Button variant="outline" onClick={() => setViewing(null)}>Close</Button>}
      >
        {viewing && (
          <div className="user-view">
            <p><strong>Email</strong><span>{viewing.email || "—"}</span></p>
            <p><strong>Phone</strong><span>{viewing.phone || "—"}</span></p>
            <p><strong>Society</strong><span>{viewing.societyName || "Unassigned"}</span></p>
            <p><strong>Status</strong><span>{viewing.status}</span></p>
            <p><strong>Directory</strong><span>{viewing.directoryVisible ? "Public" : "Private"}</span></p>
          </div>
        )}
      </Modal>

      <Modal
        open={Boolean(confirming)}
        onClose={() => setConfirming(null)}
        title="Remove user"
        subtitle="This cannot be undone."
        footer={
          <>
            <Button variant="ghost" onClick={() => setConfirming(null)}>Cancel</Button>
            <Button variant="dark" icon="trash" onClick={remove}>Remove</Button>
          </>
        }
      >
        <p className="confirm-copy">Remove <strong>{confirming?.name}</strong> from the platform?</p>
      </Modal>
    </div>
  );
}
