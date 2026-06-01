import { createRoot } from "react-dom/client";
import App from "./App.tsx";
import BetaGate from "./components/BetaGate.tsx";
import "./index.css";

createRoot(document.getElementById("root")!).render(
  <BetaGate>
    <App />
  </BetaGate>
);
