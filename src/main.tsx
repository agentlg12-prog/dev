import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import BetaGate from "./components/BetaGate.tsx";
import { initNativeAuth } from "./lib/nativeAuth";
import "./index.css";

// Native deep-link auth bridge (BUG-14). No-op on web.
initNativeAuth();

createRoot(document.getElementById("root")!).render(
  <BetaGate>
    <App />
  </BetaGate>
);
