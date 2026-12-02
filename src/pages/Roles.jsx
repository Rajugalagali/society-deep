import { useMemo } from "react";
import { apiSend } from "../api";
import { useFetch } from "../utils";
import Icon from "../components/Icons";
import { LoadingBlock, PageHeader, useToast } from "../components/UI";

export default function Roles() {
  const toast = useToast();
  const { data, loading, reload } = useFetch("/api/role-permissions");

  const roles = data?.roles || [];
  const groups = data?.groups || [];
  const grants = useMemo(() => {
    const map = {};
    Object.entries(data?.grants || {}).forEach(([key, list]) => {
      map[key] = new Set(list);
    });
    return map;
  }, [data]);

  const toggle = async (roleKey, permission, granted) => {
    try {
      await apiSend("/api/role-permissions", { roleKey, permission, granted: !granted }, "PATCH");
      reload(true);
    } catch (err) {
      toast(err.message, "error");
    }
  };

  return (
    <div className="page roles-page">
      <PageHeader
        title="Roles & access"
        description="Grant or revoke what each role can create, view, update, and delete."
      />

      {loading && !data ? (
        <LoadingBlock rows={8} />
      ) : (
        <div className="perm-panel">
          <div className="table-wrap">
            <table className="perm-table">
              <thead>
                <tr>
                  <th className="perm-col-name">User permission</th>
                  {roles.map((role) => (
                    <th key={role.key} className="perm-col-role">
                      <span>Role</span>
                      <strong>{role.label}</strong>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {groups.map((group) => (
                  <GroupRows
                    key={group.key}
                    group={group}
                    roles={roles}
                    grants={grants}
                    onToggle={toggle}
                  />
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function GroupRows({ group, roles, grants, onToggle }) {
  return (
    <>
      <tr className="perm-section">
        <td colSpan={roles.length + 1}>{group.label}</td>
      </tr>
      {group.permissions.map((permission) => (
        <tr key={permission.key}>
          <td className="perm-action">{permission.label}</td>
          {roles.map((role) => {
            const granted = grants[role.key]?.has(permission.key);
            return (
              <td key={role.key} className="perm-cell">
                <button
                  type="button"
                  className={`perm-btn ${granted ? "granted" : ""}`}
                  aria-label={`${granted ? "Revoke" : "Grant"} ${permission.label} for ${role.label}`}
                  onClick={() => onToggle(role.key, permission.key, Boolean(granted))}
                >
                  <Icon name={granted ? "minus" : "plus"} size={16} strokeWidth={2.2} />
                </button>
              </td>
            );
          })}
        </tr>
      ))}
    </>
  );
}
