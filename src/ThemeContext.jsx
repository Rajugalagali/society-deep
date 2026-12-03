import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

const STORAGE_KEY = "dk-theme";
const ThemeContext = createContext(null);

function systemPrefersDark() {
  return typeof window !== "undefined" && window.matchMedia("(prefers-color-scheme: dark)").matches;
}

function resolveMode(preference) {
  if (preference === "dark") return "dark";
  if (preference === "light") return "light";
  return systemPrefersDark() ? "dark" : "light";
}

function loadPreference() {
  if (typeof window === "undefined") return "light";
  const stored = window.localStorage.getItem(STORAGE_KEY);
  if (stored === "light" || stored === "dark" || stored === "auto") return stored;
  return "light";
}

function applyTheme(mode) {
  const root = document.documentElement;
  root.dataset.theme = mode;
  root.style.colorScheme = mode;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.setAttribute("content", mode === "dark" ? "#0b1c24" : "#1a8a9c");
}

export function ThemeProvider({ children }) {
  const [preference, setPreferenceState] = useState(loadPreference);
  const [mode, setMode] = useState(() => resolveMode(loadPreference()));

  useEffect(() => {
    const next = resolveMode(preference);
    setMode(next);
    applyTheme(next);
    window.localStorage.setItem(STORAGE_KEY, preference);
  }, [preference]);

  useEffect(() => {
    if (preference !== "auto") return undefined;
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      const next = resolveMode("auto");
      setMode(next);
      applyTheme(next);
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }, [preference]);

  const setPreference = useCallback((value) => {
    setPreferenceState(value === "dark" || value === "auto" ? value : "light");
  }, []);

  const toggle = useCallback(() => {
    setPreferenceState((current) => (resolveMode(current) === "dark" ? "light" : "dark"));
  }, []);

  const value = useMemo(
    () => ({ preference, mode, setPreference, toggle }),
    [preference, mode, setPreference, toggle]
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export const useTheme = () => useContext(ThemeContext);
