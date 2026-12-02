export async function initNative() {
  document.documentElement.classList.toggle("is-standalone", Boolean(window.matchMedia?.("(display-mode: standalone)").matches) || window.navigator.standalone === true);

  let Capacitor;
  try {
    ({ Capacitor } = await import("@capacitor/core"));
  } catch {
    return;
  }
  if (!Capacitor?.isNativePlatform?.()) return;

  document.documentElement.classList.add("is-native");

  try {
    const { StatusBar, Style } = await import("@capacitor/status-bar");
    await StatusBar.setBackgroundColor({ color: "#1a8a9c" });
    await StatusBar.setStyle({ style: Style.Dark });
  } catch {
    /* web preview */
  }

  try {
    const { SplashScreen } = await import("@capacitor/splash-screen");
    await SplashScreen.hide();
  } catch {
    /* web preview */
  }

  try {
    const { App } = await import("@capacitor/app");
    App.addListener("backButton", ({ canGoBack }) => {
      if (canGoBack || window.history.length > 1) window.history.back();
      else App.exitApp();
    });
  } catch {
    /* web preview */
  }
}

export function registerServiceWorker() {
  if (!("serviceWorker" in navigator)) return;
  if (window.location.protocol !== "https:" && window.location.hostname !== "localhost") return;
  window.addEventListener("load", () => {
    navigator.serviceWorker.register("/sw.js").catch(() => {});
  });
}
