import { QueryClientProvider } from "@tanstack/react-query";
import { StrictMode } from "react";
import { flushSync } from "react-dom";
import { createRoot } from "react-dom/client";
import { App } from "./App.tsx";
import { createClient } from "./client.ts";
import "./style.css";
import "./themes/themes.css";

const page = createRoot(document.getElementById("root")!);
// At once, so that the theme is on before the browser first paints with the styles above.
flushSync(() =>
  page.render(
    <StrictMode>
      <QueryClientProvider client={createClient()}>
        <App />
      </QueryClientProvider>
    </StrictMode>,
  ),
);
