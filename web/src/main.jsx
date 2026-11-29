import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import App from "./App.jsx";
import "./boot-splash.css";
import "./scrollbar.css";
import "./ui-dialog.css";
import "./dashboard.css";

function hideBoot() {
  const el = document.getElementById("nvBoot");
  if (!el) return;
  el.classList.add("is-done");
  el.setAttribute("aria-busy", "false");
  setTimeout(() => {
    try {
      el.remove();
    } catch {
      /* ignore */
    }
  }, 420);
}

createRoot(document.getElementById("root")).render(
  <StrictMode>
    <App onReady={hideBoot} />
  </StrictMode>
);
