import React from "react";
import ReactDOM from "react-dom/client";
import "@fontsource-variable/source-serif-4";
import App from "./App";
import "./styles.css";
import "./analytics";
import { isNative, restorePreferences } from "./mobile";

async function start() {
  if (isNative) document.documentElement.dataset.platform = "native";
  await restorePreferences();
  ReactDOM.createRoot(document.getElementById("root")!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>,
  );
}

void start();
