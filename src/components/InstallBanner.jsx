import { useEffect, useState } from "react";

export default function InstallBanner() {
  const [deferred, setDeferred] = useState(null);
  const [hidden, setHidden] = useState(() => {
    if (typeof window === "undefined") return true;
    return window.localStorage.getItem("dk-install-dismissed") === "1"
      || window.matchMedia?.("(display-mode: standalone)").matches
      || window.navigator.standalone === true;
  });

  useEffect(() => {
    const onPrompt = (event) => {
      event.preventDefault();
      setDeferred(event);
    };
    window.addEventListener("beforeinstallprompt", onPrompt);
    return () => window.removeEventListener("beforeinstallprompt", onPrompt);
  }, []);

  if (hidden || !deferred) return null;

  return (
    <div className="install-banner">
      <div>
        <strong>Install Deep-Kiran</strong>
        <span>Add the society app to your phone home screen.</span>
      </div>
      <button
        type="button"
        className="btn btn-primary"
        onClick={async () => {
          deferred.prompt();
          await deferred.userChoice.catch(() => {});
          setDeferred(null);
        }}
      >
        Install
      </button>
      <button
        type="button"
        className="btn btn-ghost"
        onClick={() => {
          window.localStorage.setItem("dk-install-dismissed", "1");
          setHidden(true);
        }}
      >
        Not now
      </button>
    </div>
  );
}
