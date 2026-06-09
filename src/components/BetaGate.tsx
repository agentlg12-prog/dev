import { useState, useEffect } from "react";
import keyIcon from "@/assets/logo.svg";

const STORAGE_KEY = "rekey_beta_auth";
const PASSWORD = import.meta.env.VITE_BETA_PASSWORD as string | undefined;
// The gate protects only the public production domain: the workers.dev alias
// of the prod worker, rekey-dev and localhost stay open for testing.
const GATED_HOSTS = ["rekey.city", "www.rekey.city"];

export default function BetaGate({ children }: { children: React.ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);
  const [input, setInput] = useState("");
  const [error, setError] = useState(false);
  const [shaking, setShaking] = useState(false);

  // Skip gate if no password is configured or off the production domain
  const gateEnabled =
    Boolean(PASSWORD) && GATED_HOSTS.includes(window.location.hostname);

  useEffect(() => {
    if (!gateEnabled) return;
    if (sessionStorage.getItem(STORAGE_KEY) === "1") {
      setUnlocked(true);
    }
  }, [gateEnabled]);

  if (!gateEnabled || unlocked) return <>{children}</>;

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (input === PASSWORD) {
      sessionStorage.setItem(STORAGE_KEY, "1");
      setUnlocked(true);
    } else {
      setError(true);
      setShaking(true);
      setInput("");
      setTimeout(() => setShaking(false), 600);
    }
  }

  return (
    <div
      className="min-h-screen flex items-center justify-center px-4"
      style={{
        background:
          "radial-gradient(ellipse at 50% 40%, hsl(43 60% 14%) 0%, hsl(220 15% 6%) 70%)",
      }}
    >
      <form
        onSubmit={handleSubmit}
        className={`w-full max-w-sm ${shaking ? "animate-beta-shake" : ""}`}
        style={{
          background: "hsl(220 15% 10%)",
          border: "1px solid hsl(43 74% 30% / 0.5)",
          borderRadius: "1rem",
          padding: "2rem 1.75rem",
          boxShadow:
            "0 1px 0 hsl(43 74% 55% / 0.18) inset," +
            "0 -2px 0 hsl(220 15% 4%) inset," +
            "0 8px 40px hsl(220 15% 2% / 0.8)," +
            "0 2px 8px hsl(220 15% 2% / 0.5)",
        }}
      >
        {/* Logo + Title */}
        <div className="flex flex-col items-center gap-3 mb-7">
          <div
            className="w-14 h-14 rounded-full flex items-center justify-center"
            style={{
              background:
                "radial-gradient(circle at 35% 30%, hsl(43 90% 70%), hsl(43 74% 40%))",
              boxShadow:
                "0 1px 0 hsl(43 74% 75% / 0.4) inset," +
                "0 4px 12px hsl(43 74% 30% / 0.5)",
            }}
          >
            <img src={keyIcon} alt="RE-KEY" className="w-8 h-8" style={{ imageRendering: "pixelated" }} />
          </div>
          <div className="text-center">
            <p
              className="text-xs font-semibold tracking-widest uppercase mb-1"
              style={{ color: "hsl(43 74% 55%)", letterSpacing: "0.18em" }}
            >
              Accesso Beta
            </p>
            <h1
              className="text-xl font-bold"
              style={{
                fontFamily: "'Space Grotesk', sans-serif",
                color: "hsl(0 0% 95%)",
              }}
            >
              RE-KEY
            </h1>
          </div>
        </div>

        {/* Description */}
        <p
          className="text-center text-sm mb-6"
          style={{ color: "hsl(220 9% 55%)" }}
        >
          Il sito è in accesso beta riservato.
          <br />
          Inserisci la password per continuare.
        </p>

        {/* Input */}
        <div className="mb-4">
          <input
            type="password"
            value={input}
            onChange={(e) => {
              setInput(e.target.value);
              setError(false);
            }}
            aria-label="Password"
            placeholder="Password"
            autoFocus
            className="w-full px-4 py-3 rounded-lg text-sm outline-none transition-all"
            style={{
              background: "hsl(220 15% 7%)",
              border: error
                ? "1px solid hsl(0 84% 60%)"
                : "1px solid hsl(220 13% 20%)",
              color: "hsl(0 0% 95%)",
              fontFamily: "'Space Grotesk', sans-serif",
              boxShadow: "0 1px 3px hsl(220 15% 2% / 0.5) inset",
            }}
            onFocus={(e) => {
              e.currentTarget.style.border = "1px solid hsl(43 74% 45%)";
            }}
            onBlur={(e) => {
              e.currentTarget.style.border = error
                ? "1px solid hsl(0 84% 60%)"
                : "1px solid hsl(220 13% 20%)";
            }}
          />
          {error && (
            <p
              className="text-xs mt-2 text-center"
              style={{ color: "hsl(0 84% 60%)" }}
            >
              Password non corretta. Riprova.
            </p>
          )}
        </div>

        {/* Button */}
        <button
          type="submit"
          className="w-full py-3 rounded-lg text-sm font-semibold transition-all active:scale-[0.97]"
          style={{
            fontFamily: "'Space Grotesk', sans-serif",
            background:
              "linear-gradient(to bottom, hsl(43 74% 56%), hsl(43 74% 44%))",
            color: "hsl(220 15% 8%)",
            border: "1px solid hsl(43 74% 35%)",
            boxShadow:
              "0 1px 0 hsl(43 74% 70% / 0.4) inset," +
              "0 -1px 0 hsl(43 74% 25%) inset," +
              "0 2px 8px hsl(43 74% 30% / 0.4)",
          }}
          onMouseEnter={(e) => {
            e.currentTarget.style.background =
              "linear-gradient(to bottom, hsl(43 74% 62%), hsl(43 74% 50%))";
          }}
          onMouseLeave={(e) => {
            e.currentTarget.style.background =
              "linear-gradient(to bottom, hsl(43 74% 56%), hsl(43 74% 44%))";
          }}
        >
          Entra
        </button>

        {/* Footer */}
        <p
          className="text-center text-xs mt-5"
          style={{ color: "hsl(220 9% 38%)" }}
        >
          Non hai l'accesso?{" "}
          <a
            href="mailto:lorenzogallina12@gmail.com"
            style={{ color: "hsl(43 74% 50%)" }}
            className="hover:underline"
          >
            Richiedilo
          </a>
        </p>
      </form>

      <style>{`
        @keyframes beta-shake {
          0%, 100% { transform: translateX(0); }
          15%       { transform: translateX(-8px); }
          30%       { transform: translateX(8px); }
          45%       { transform: translateX(-6px); }
          60%       { transform: translateX(6px); }
          75%       { transform: translateX(-3px); }
          90%       { transform: translateX(3px); }
        }
        .animate-beta-shake { animation: beta-shake 0.55s ease; }
      `}</style>
    </div>
  );
}
