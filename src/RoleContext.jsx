import { createContext, useCallback, useContext, useState } from "react";
import { loadRole, ROLES } from "./roles";

const RoleContext = createContext(null);

function loadAuth() {
  if (typeof window === "undefined") return false;
  return window.localStorage.getItem("gh-auth") === "1" || window.sessionStorage.getItem("gh-auth") === "1";
}

function withAvatar(role) {
  if (typeof window === "undefined") return role;
  return { ...role, avatar: window.localStorage.getItem(`gh-avatar-${role.key}`) || "" };
}

export function RoleProvider({ children }) {
  const [role, setRoleState] = useState(() => withAvatar(loadRole()));
  const [authed, setAuthed] = useState(loadAuth);

  const setRole = useCallback((key) => {
    const next = withAvatar(ROLES[key] || ROLES.admin);
    window.localStorage.setItem("gh-role", next.key);
    setRoleState(next);
  }, []);

  const login = useCallback((key, { remember = true } = {}) => {
    const next = withAvatar(ROLES[key] || ROLES.admin);
    window.localStorage.setItem("gh-role", next.key);
    if (remember) {
      window.localStorage.setItem("gh-auth", "1");
      window.sessionStorage.removeItem("gh-auth");
    } else {
      window.localStorage.removeItem("gh-auth");
      window.sessionStorage.setItem("gh-auth", "1");
    }
    setRoleState(next);
    setAuthed(true);
  }, []);

  const logout = useCallback(() => {
    window.localStorage.removeItem("gh-auth");
    window.sessionStorage.removeItem("gh-auth");
    setAuthed(false);
  }, []);

  const updateProfile = useCallback((patch) => {
    setRoleState((current) => {
      const next = { ...current, ...patch };
      if (patch.avatar !== undefined) {
        if (patch.avatar) window.localStorage.setItem(`gh-avatar-${current.key}`, patch.avatar);
        else window.localStorage.removeItem(`gh-avatar-${current.key}`);
      }
      return next;
    });
  }, []);

  return <RoleContext.Provider value={{ role, setRole, authed, login, logout, updateProfile }}>{children}</RoleContext.Provider>;
}

export const useRole = () => useContext(RoleContext);
