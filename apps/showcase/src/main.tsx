import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { ThemeProvider, applyStoredTheme } from "@stellar-thorn/ui";
import { Analytics } from "@vercel/analytics/react";
import "./index.css";
import App from "./App";

// Sync the class before React mounts (the inline head script already ran;
// this keeps things correct under HMR / late loads too).
applyStoredTheme();

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
    {/* Cookieless page counts (Vercel Web Analytics). Query strings and
        fragments are dropped so nothing a demo puts in the URL is sent. */}
    <Analytics beforeSend={(e) => ({ ...e, url: e.url.split(/[?#]/)[0]! })} />
  </StrictMode>,
);
