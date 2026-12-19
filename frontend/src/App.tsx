import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { MotionConfig } from "motion/react";
import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { ErrorBoundary } from "@/components/ErrorBoundary";
import { AppLayout, ProtectedRoute } from "@/components/Layout";
import { Skeleton } from "@/components/ui";
import { AuthProvider } from "@/context/AuthContext";
import { ThemeProvider } from "@/context/ThemeContext";
import { ToastProvider } from "@/context/ToastContext";

const LandingLoginPage = lazy(() =>
  import("@/pages/LandingLoginPage").then((m) => ({ default: m.LandingLoginPage }))
);
const RegisterPage = lazy(() =>
  import("@/pages/RegisterPage").then((m) => ({ default: m.RegisterPage }))
);
const OnboardingPage = lazy(() =>
  import("@/pages/OnboardingPage").then((m) => ({ default: m.OnboardingPage }))
);
const NotFoundPage = lazy(() =>
  import("@/pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage }))
);
const GoogleCallbackPage = lazy(() =>
  import("@/pages/GoogleCallbackPage").then((m) => ({ default: m.GoogleCallbackPage }))
);
const PublicPassportPage = lazy(() =>
  import("@/pages/PublicPassportPage").then((m) => ({ default: m.PublicPassportPage }))
);
const DashboardPage = lazy(() =>
  import("@/pages/DashboardPage").then((m) => ({ default: m.DashboardPage }))
);
const VisitCapturePage = lazy(() =>
  import("@/pages/VisitCapturePage").then((m) => ({ default: m.VisitCapturePage }))
);
const TimelinePage = lazy(() =>
  import("@/pages/TimelinePage").then((m) => ({ default: m.TimelinePage }))
);
const BriefingPage = lazy(() =>
  import("@/pages/BriefingPage").then((m) => ({ default: m.BriefingPage }))
);
const SafetyShieldPage = lazy(() =>
  import("@/pages/SafetyShieldPage").then((m) => ({ default: m.SafetyShieldPage }))
);
const MedicationsPage = lazy(() =>
  import("@/pages/MedicationsPage").then((m) => ({ default: m.MedicationsPage }))
);
const PassportPage = lazy(() =>
  import("@/pages/PassportPage").then((m) => ({ default: m.PassportPage }))
);
const PrivacyPage = lazy(() =>
  import("@/pages/PrivacyPage").then((m) => ({ default: m.PrivacyPage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      refetchOnWindowFocus: false,
    },
  },
});

function PageFallback() {
  return (
    <div className="mx-auto max-w-4xl space-y-4 p-6">
      <Skeleton className="h-8 w-56" />
      <Skeleton className="h-44 w-full" />
    </div>
  );
}

export function App() {
  return (
    <ErrorBoundary>
      <ThemeProvider>
        <ToastProvider>
          <MotionConfig reducedMotion="user">
            <QueryClientProvider client={queryClient}>
              <AuthProvider>
                <BrowserRouter>
                  <Suspense fallback={<PageFallback />}>
                    <Routes>
                      <Route path="/" element={<LandingLoginPage />} />
                      <Route path="/register" element={<RegisterPage />} />
                      <Route path="/auth/google/callback" element={<GoogleCallbackPage />} />
                      <Route path="/passport/:token" element={<PublicPassportPage />} />

                      <Route element={<ProtectedRoute />}>
                        <Route element={<AppLayout />}>
                          <Route path="/onboarding" element={<OnboardingPage />} />
                          <Route path="/dashboard" element={<DashboardPage />} />
                          <Route path="/visits/new" element={<VisitCapturePage />} />
                          <Route path="/timeline" element={<TimelinePage />} />
                          <Route path="/briefing" element={<BriefingPage />} />
                          <Route path="/safety" element={<SafetyShieldPage />} />
                          <Route path="/medications" element={<MedicationsPage />} />
                          <Route path="/passport" element={<PassportPage />} />
                          <Route path="/privacy" element={<PrivacyPage />} />
                        </Route>
                      </Route>

                      <Route path="*" element={<NotFoundPage />} />
                    </Routes>
                  </Suspense>
                </BrowserRouter>
              </AuthProvider>
            </QueryClientProvider>
          </MotionConfig>
        </ToastProvider>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
