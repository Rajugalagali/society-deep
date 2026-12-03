import React from "react";
import { createRoot } from "react-dom/client";
import App from "./App";
import { initNative, registerServiceWorker } from "./native";
import "./index.css";

initNative();
registerServiceWorker();

createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
