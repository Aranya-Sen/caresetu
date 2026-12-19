import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { Button, Card, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { api, ApiError, type PatientProfile } from "@/lib/api";

interface ExchangeResult {
  token: string;
  patient: PatientProfile;
}

/**
 * Module-level single-flight cache so React 19 StrictMode double-effects and
 * callback remounts share the exact same POST /api/auth/google/exchange promise
 * without ever replaying a single-use exchange code.
 */
const MAX_EXCHANGE_CACHE = 50;
const exchangeInFlight = new Map<string, Promise<ExchangeResult>>();
const completedExchanges = new Set<string>();

function exchangeCodeSingleFlight(code: string): Promise<ExchangeResult> {
  const existing = exchangeInFlight.get(code);
  if (existing) return existing;

  if (exchangeInFlight.size >= MAX_EXCHANGE_CACHE) {
    const oldestKey = exchangeInFlight.keys().next().value;
    if (oldestKey) {
      exchangeInFlight.delete(oldestKey);
      completedExchanges.delete(oldestKey);
    }
  }

  const promise = api.exchangeGoogleCode(code).then((res) => {
    completedExchanges.add(code);
    // Remove from URL bar immediately after safe resolution without keeping raw codes in history
    if (typeof window !== "undefined" && window.location.search.includes("exchange=")) {
      window.history.replaceState({}, document.title, "/auth/google/callback");
    }
    return res;
  });

  exchangeInFlight.set(code, promise);

  // Evict short-lived promise reference after StrictMode/remount window closes
  // Attach no-op catch to the derived cleanup promise so failed exchanges never trigger unhandled rejections.
  promise
    .finally(() => {
      setTimeout(() => {
        exchangeInFlight.delete(code);
        completedExchanges.delete(code);
      }, 10_000);
    })
    .catch(() => {});

  return promise;
}

export function GoogleCallbackPage() {
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const { completeOAuthLogin, refreshPatient } = useAuth();
  const { notify } = useToast();

  const exchange = params.get("exchange");
  const linkToken = params.get("link_token");
  const linked = params.get("linked");
  const oauthError = params.get("error");

  const [errorMsg, setErrorMsg] = useState<string | null>(
    oauthError ? `Google sign-in failed: ${oauthError}` : null
  );
  const [patientCode, setPatientCode] = useState("");
  const [pin, setPin] = useState("");
  const [linking, setLinking] = useState(false);

  const authCompletedRef = useRef(false);
  const linkedHandledRef = useRef(false);

  useEffect(() => {
    if (linked === "1") {
      if (linkedHandledRef.current) return;
      linkedHandledRef.current = true;
      if (typeof window !== "undefined") {
        window.history.replaceState({}, document.title, "/auth/google/callback");
      }
      void refreshPatient().finally(() => {
        notify("success", "Google account linked to your CareSetu profile.");
        navigate("/privacy", { replace: true });
      });
      return;
    }

    if (!exchange) return;

    let active = true;
    exchangeCodeSingleFlight(exchange)
      .then((res) => {
        if (authCompletedRef.current) return;
        authCompletedRef.current = true;
        completeOAuthLogin(res.token, res.patient);
        notify("success", "Signed in with Google.");
        navigate("/dashboard", { replace: true });
      })
      .catch((err) => {
        // Never allow a duplicate or late failure to overwrite an already-succeeded login
        if (!active || authCompletedRef.current || completedExchanges.has(exchange)) {
          return;
        }
        setErrorMsg(
          err instanceof ApiError ? err.message : "OAuth code exchange failed."
        );
      });

    return () => {
      active = false;
    };
  }, [exchange, linked, completeOAuthLogin, navigate, notify, refreshPatient]);

  const handleLinkSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkToken) return;
    setLinking(true);
    setErrorMsg(null);
    try {
      const res = await api.linkGoogleWithPin(linkToken, patientCode, pin);
      completeOAuthLogin(res.token, res.patient);
      notify("success", "Google account securely linked.");
      navigate("/dashboard", { replace: true });
    } catch (err) {
      setErrorMsg(err instanceof ApiError ? err.message : "Failed to link account.");
    } finally {
      setLinking(false);
    }
  };

  if (linkToken) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[var(--cs-bg)] p-4">
        <Card className="w-full max-w-md space-y-4">
          <h1 className="text-lg font-bold">Verify Existing Patient Account</h1>
          <p className="text-xs text-slate-600 dark:text-slate-400">
            An existing CareSetu account matches this email. For your safety, enter your Patient
            Code and PIN to confirm linking Google sign-in.
          </p>
          <form onSubmit={handleLinkSubmit} className="space-y-3">
            <input
              value={patientCode}
              onChange={(e) => setPatientCode(e.target.value)}
              placeholder="Patient Code (e.g. DEMO-AARAV-01)"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            <input
              type="password"
              value={pin}
              onChange={(e) => setPin(e.target.value)}
              placeholder="4-Digit PIN"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
            {errorMsg && (
              <div className="rounded bg-rose-50 p-2 text-xs text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                {errorMsg}
              </div>
            )}
            <div className="flex gap-2">
              <Button type="submit" disabled={linking} className="flex-1">
                {linking ? "Linking..." : "Confirm & Link Google"}
              </Button>
              <Button type="button" variant="outline" onClick={() => navigate("/")}>
                Cancel
              </Button>
            </div>
          </form>
        </Card>
      </div>
    );
  }

  return (
    <div className="flex min-h-screen items-center justify-center bg-[var(--cs-bg)] p-4">
      <Card className="w-full max-w-md space-y-4">
        {errorMsg ? (
          <>
            <h1 className="text-lg font-bold text-rose-700 dark:text-rose-400">
              Google Sign-In Issue
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-300">{errorMsg}</p>
            <Button onClick={() => navigate("/", { replace: true })}>Back to Sign In</Button>
          </>
        ) : (
          <div className="space-y-3">
            <div className="text-sm font-medium">Completing Google Sign-In...</div>
            <Skeleton className="h-10 w-full" />
          </div>
        )}
      </Card>
    </div>
  );
}
