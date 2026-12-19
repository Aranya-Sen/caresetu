import { useQueryClient } from "@tanstack/react-query";
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { api, ApiError, type PatientProfile } from "@/lib/api";

interface AuthState {
  token: string | null;
  patient: PatientProfile | null;
  loading: boolean;
  login: (patientCode: string, pin: string) => Promise<void>;
  completeOAuthLogin: (token: string, patient: PatientProfile) => void;
  refreshPatient: () => Promise<void>;
  logout: () => void;
}

const TOKEN_KEY = "caresetu_jwt";
const AuthContext = createContext<AuthState | null>(null);

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [token, setToken] = useState<string | null>(() => sessionStorage.getItem(TOKEN_KEY));
  const [patient, setPatient] = useState<PatientProfile | null>(null);
  const [hydratedToken, setHydratedToken] = useState<string | null>(null);

  const loading = Boolean(token && hydratedToken !== token);

  useEffect(() => {
    if (!token) {
      return;
    }

    let cancelled = false;
    api
      .getMe(token)
      .then((res) => {
        if (!cancelled) {
          setPatient(res.patient);
          setHydratedToken(token);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          if (err instanceof ApiError && (err.status === 401 || err.status === 403 || err.status === 404)) {
            sessionStorage.removeItem(TOKEN_KEY);
            setToken(null);
            setPatient(null);
            setHydratedToken(null);
          } else {
            setHydratedToken(token);
          }
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token]);

  const login = useCallback(
    async (patientCode: string, pin: string) => {
      const res = await api.login(patientCode, pin);
      queryClient.clear();
      sessionStorage.setItem(TOKEN_KEY, res.token);
      setToken(res.token);
      setPatient(res.patient);
      setHydratedToken(res.token);
    },
    [queryClient]
  );

  const completeOAuthLogin = useCallback(
    (nextToken: string, nextPatient: PatientProfile) => {
      queryClient.clear();
      sessionStorage.setItem(TOKEN_KEY, nextToken);
      setToken(nextToken);
      setPatient(nextPatient);
      setHydratedToken(nextToken);
    },
    [queryClient]
  );

  const refreshPatient = useCallback(async () => {
    if (!token) return;
    const res = await api.getMe(token);
    setPatient(res.patient);
  }, [token]);

  const logout = useCallback(() => {
    sessionStorage.removeItem(TOKEN_KEY);
    queryClient.clear();
    setToken(null);
    setPatient(null);
    setHydratedToken(null);
  }, [queryClient]);

  return (
    <AuthContext.Provider
      value={{ token, patient, loading, login, completeOAuthLogin, refreshPatient, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

// oxlint-disable-next-line react/only-export-components
export function useAuth(): AuthState {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside AuthProvider");
  return ctx;
}
