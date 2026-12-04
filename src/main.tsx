import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/source-serif-4";
import App from "./App";
import Membership from "./Membership";
import "./styles.css";
import "./analytics";
import { isNative, restorePreferences, updateSystemTheme } from "./mobile";

async function start() {
  if (isNative) document.documentElement.dataset.platform = "native";
  await restorePreferences();
  const theme = localStorage.getItem("merak:theme") || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
  document.documentElement.dataset.theme = theme;
  updateSystemTheme(theme === "dark" ? "dark" : "light");
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <Membership><App /></Membership>
    </React.StrictMode>,
  );
}

void start();
