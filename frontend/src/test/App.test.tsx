import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { StrictMode } from "react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import "@/i18n";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { ToastProvider } from "@/context/ToastContext";
import { GoogleCallbackPage } from "@/pages/GoogleCallbackPage";
import { LandingLoginPage } from "@/pages/LandingLoginPage";
import { PublicPassportPage } from "@/pages/PublicPassportPage";
import { RegisterPage } from "@/pages/RegisterPage";
import { VisitCapturePage } from "@/pages/VisitCapturePage";

function renderWithProviders(ui: React.ReactNode, initialPath = "/") {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <ThemeProvider>
      <ToastProvider>
        <QueryClientProvider client={client}>
          <AuthProvider>
            <MemoryRouter initialEntries={[initialPath]}>{ui}</MemoryRouter>
          </AuthProvider>
        </QueryClientProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}

describe("CareSetu Frontend Core Flows", () => {
  beforeEach(() => {
    sessionStorage.clear();
    localStorage.clear();
    vi.restoreAllMocks();
  });

  it("renders landing page, theme toggle, Bengali/English switch, Google CTA, and Try Demo", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockImplementation((url: string) => {
        if (url.includes("/google/status")) {
          return Promise.resolve({
            ok: true,
            text: async () => JSON.stringify({ configured: false }),
          });
        }
        return Promise.resolve({
          ok: true,
          text: async () =>
            JSON.stringify({
              patients: [
                {
                  id: "11111111-1111-4111-8111-111111111111",
                  patientCode: "DEMO-AARAV-01",
                  fullName: "Aarav Sen",
                  preferredLanguage: "en",
                  bloodGroup: "O+",
                },
              ],
            }),
        });
      })
    );

    renderWithProviders(
      <Routes>
        <Route path="/" element={<LandingLoginPage />} />
      </Routes>
    );

    expect(screen.getByText(/Continuity of Care Across Every Hospital/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Continue with Google/i })).toBeInTheDocument();

    const demoBtn = await screen.findByRole("button", { name: /Aarav Sen/i });
    fireEvent.click(demoBtn);
    expect(screen.getByLabelText(/Email or Patient Code/i)).toHaveValue("DEMO-AARAV-01");
    expect(await screen.findByText(/Not Configured/i)).toBeInTheDocument();

    const darkBtn = screen.getByRole("button", { name: /Theme: Dark/i });
    fireEvent.click(darkBtn);
    expect(document.documentElement.classList.contains("dark")).toBe(true);

    const langBtn = screen.getByRole("button", { name: /Toggle language/i });
    fireEvent.click(langBtn);
    await waitFor(() => {
      expect(screen.getByText(/প্রতিটি হাসপাতালে চিকিৎসার ধারাবাহিকতা/i)).toBeInTheDocument();
    });
  });

  it("shows CarePassport access denied for expired or revoked tokens", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 403,
        text: async () =>
          JSON.stringify({
            error: "passport_expired",
            message: "Care Passport token has expired.",
          }),
      })
    );

    renderWithProviders(
      <Routes>
        <Route path="/passport/:token" element={<PublicPassportPage />} />
      </Routes>,
      "/passport/expired-demo-token"
    );

    expect(await screen.findByText(/CarePassport Access Denied/i)).toBeInTheDocument();
    expect(screen.getByText(/Care Passport token has expired/i)).toBeInTheDocument();
  });

  it("renders VisitCapturePage with Manual, CareVoice, and CareScan tabs and confirmation gate", async () => {
    renderWithProviders(
      <Routes>
        <Route path="/visits/new" element={<VisitCapturePage />} />
      </Routes>,
      "/visits/new"
    );

    expect(screen.getByRole("button", { name: /Manual Entry/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /CareVoice/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /CareScan/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /CareVoice/i }));
    expect(screen.getByRole("button", { name: /Process Transcript/i })).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /CareScan/i }));
    expect(screen.getByLabelText(/Upload prescription image/i)).toBeInTheDocument();
  });

  it("exchanges Google OAuth code exactly once under React StrictMode and redirects to dashboard", async () => {
    const fetchMock = vi.fn().mockImplementation((url: string) => {
      if (url.includes("/api/auth/google/exchange")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              token: "mock-jwt-token",
              patient: {
                id: "99999999-9999-4999-8999-999999999999",
                patientCode: "G-STRICT01",
                fullName: "StrictMode Test User",
                preferredLanguage: "en",
                bloodGroup: "O+",
                googleLinked: true,
                hasLocalPin: false,
              },
            }),
        });
      }
      if (url.includes("/api/auth/me")) {
        return Promise.resolve({
          ok: true,
          status: 200,
          text: async () =>
            JSON.stringify({
              patient: {
                id: "99999999-9999-4999-8999-999999999999",
                patientCode: "G-STRICT01",
                fullName: "StrictMode Test User",
                preferredLanguage: "en",
                bloodGroup: "O+",
                googleLinked: true,
                hasLocalPin: false,
              },
            }),
        });
      }
      return Promise.resolve({ ok: true, status: 200, text: async () => "{}" });
    });
    vi.stubGlobal("fetch", fetchMock);

    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <StrictMode>
        <ThemeProvider>
          <ToastProvider>
            <QueryClientProvider client={client}>
              <AuthProvider>
                <MemoryRouter initialEntries={["/auth/google/callback?exchange=single-use-code-123"]}>
                  <Routes>
                    <Route path="/auth/google/callback" element={<GoogleCallbackPage />} />
                    <Route path="/dashboard" element={<div>DASHBOARD_REACHED</div>} />
                  </Routes>
                </MemoryRouter>
              </AuthProvider>
            </QueryClientProvider>
          </ToastProvider>
        </ThemeProvider>
      </StrictMode>
    );

    expect(await screen.findByText("DASHBOARD_REACHED")).toBeInTheDocument();
    const exchangeCalls = fetchMock.mock.calls.filter(([u]) =>
      String(u).includes("/api/auth/google/exchange")
    );
    expect(exchangeCalls.length).toBe(1);
    expect(sessionStorage.getItem("caresetu_jwt")).toBe("mock-jwt-token");
  });

  it("shows actionable error for expired or invalid Google OAuth exchange code", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: false,
        status: 401,
        text: async () =>
          JSON.stringify({
            error: "invalid_exchange_code",
            message: "Exchange code is invalid, used, or expired.",
          }),
      })
    );

    renderWithProviders(
      <Routes>
        <Route path="/auth/google/callback" element={<GoogleCallbackPage />} />
      </Routes>,
      "/auth/google/callback?exchange=expired-code-999"
    );

    expect(await screen.findByText(/Google Sign-In Issue/i)).toBeInTheDocument();
    expect(screen.getByText(/Exchange code is invalid, used, or expired/i)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Back to Sign In/i })).toBeInTheDocument();
  });

  it("validates Create Account form on RegisterPage", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn().mockResolvedValue({
        ok: true,
        text: async () => JSON.stringify({ configured: false }),
      })
    );

    renderWithProviders(
      <Routes>
        <Route path="/register" element={<RegisterPage />} />
      </Routes>,
      "/register"
    );

    expect(screen.getByRole("heading", { name: /Create your account/i })).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: /Create Account/i }));

    expect(await screen.findByText(/Enter your full name/i)).toBeInTheDocument();
    expect(screen.getByText(/Enter a valid email address/i)).toBeInTheDocument();
    expect(screen.getByText(/at least 8 characters/i)).toBeInTheDocument();
  });
});
