import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Eye,
  EyeOff,
  Lock,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
} from "lucide-react";
import { motion } from "motion/react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { z } from "zod";
import { CareSetuLogo } from "@/components/CareSetuLogo";
import { LanguageToggle, ThemeSelector } from "@/components/Layout";
import { Badge, Button, Card, DisclaimerBanner } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { API_BASE_URL, api, ApiError } from "@/lib/api";

const loginSchema = z.object({
  patientCode: z.string().trim().min(1, "Email or patient code is required"),
  pin: z.string().trim().min(4, "Password or PIN must be at least 4 characters"),
});

type LoginForm = z.infer<typeof loginSchema>;

function GoogleGLogo() {
  return (
    <svg width="16" height="16" viewBox="0 0 18 18" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M17.64 9.205c0-.639-.057-1.252-.164-1.841H9v3.481h4.844a4.14 4.14 0 0 1-1.796 2.716v2.259h2.908c1.702-1.567 2.684-3.875 2.684-6.615Z"
      />
      <path
        fill="#34A853"
        d="M9 18c2.43 0 4.467-.806 5.956-2.18l-2.908-2.259c-.806.54-1.837.86-3.048.86-2.344 0-4.328-1.584-5.036-3.711H.957v2.332A8.997 8.997 0 0 0 9 18Z"
      />
      <path
        fill="#FBBC05"
        d="M3.964 10.71A5.41 5.41 0 0 1 3.682 9c0-.593.102-1.17.282-1.71V4.958H.957A8.996 8.996 0 0 0 0 9c0 1.452.348 2.827.957 4.042l3.007-2.332Z"
      />
      <path
        fill="#EA4335"
        d="M9 3.58c1.321 0 2.508.454 3.44 1.345l2.582-2.58C13.463.891 11.426 0 9 0A8.997 8.997 0 0 0 .957 4.958L3.964 7.29C4.672 5.163 6.656 3.58 9 3.58Z"
      />
    </svg>
  );
}

export function LandingLoginPage() {
  const { t } = useTranslation();
  const { token, login } = useAuth();
  const { notify } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showSecret, setShowSecret] = useState(false);

  const demoQuery = useQuery({
    queryKey: ["demo-patients"],
    queryFn: () => api.getDemoPatients(),
  });

  const googleStatusQuery = useQuery({
    queryKey: ["google-oauth-status"],
    queryFn: () => api.getGoogleStatus(),
  });

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<LoginForm>({
    resolver: zodResolver(loginSchema),
    defaultValues: { patientCode: "", pin: "" },
  });

  if (token) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = async (values: LoginForm) => {
    setServerError(null);
    try {
      await login(values.patientCode, values.pin);
      notify("success", "Signed in to CareSetu.");
      navigate("/dashboard");
    } catch (err) {
      setServerError(err instanceof ApiError ? err.message : "Unable to sign in.");
    }
  };

  const fillDemo = (code: string) => {
    setValue("patientCode", code);
    setValue("pin", code.includes("AARAV") ? "1234" : "5678");
  };

  const handleGoogleLogin = () => {
    if (googleStatusQuery.isLoading) {
      notify("info", "Checking Google sign-in availability...");
      return;
    }
    if (googleStatusQuery.isError) {
      notify(
        "error",
        "Cannot reach the CareSetu backend right now. Please confirm the server is running on port 5000."
      );
      return;
    }
    if (!googleStatusQuery.data?.configured) {
      notify(
        "info",
        "Google OAuth credentials are not configured on this server. Use Email/Password, Create Account, or Demo."
      );
      return;
    }
    window.location.href = `${API_BASE_URL}/api/auth/google/start`;
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--cs-bg)] text-[var(--cs-text)]">
      <div className="border-b border-amber-200 bg-amber-50 px-4 py-2 text-center text-xs text-amber-950 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-100">
        {t("syntheticBanner")}
      </div>

      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4">
        <CareSetuLogo subtitle={t("tagline")} />
        <div className="flex items-center gap-2">
          <ThemeSelector />
          <LanguageToggle />
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-12 px-4 py-8 lg:py-12">
        <div className="grid gap-8 lg:grid-cols-12">
          <motion.section
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-6 lg:col-span-7"
          >
            <div className="flex flex-wrap gap-2">
              <Badge tone="teal">Studio1 Buildathon 2026 • PS-01</Badge>
              <Badge tone="orange">Geniffy Persistent Memory</Badge>
            </div>
            <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">
              {t("auth.heroTitle")}
            </h1>
            <p className="text-base leading-relaxed text-slate-600 dark:text-slate-300">
              {t("auth.heroSubtitle")}
            </p>

            <Card className="space-y-3">
              <h2 className="font-semibold">{t("auth.problemTitle")}</h2>
              <ul className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
                  <span>{t("auth.problem1")}</span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
                  <span>{t("auth.problem2")}</span>
                </li>
                <li className="flex items-start gap-2">
                  <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
                  <span>{t("auth.problem3")}</span>
                </li>
              </ul>
            </Card>

            <DisclaimerBanner title="Patient-Controlled Memory">
              Each patient receives an isolated <code>user_&lt;id&gt;</code> Geniffy memory space
              alongside Supabase PostgreSQL structured records, with full consent and 1-click deletion.
            </DisclaimerBanner>
          </motion.section>

          <section className="lg:col-span-5">
            <Card className="space-y-5 p-6">
              <div className="flex items-center gap-2">
                <Lock className="h-5 w-5 text-[#0D9488]" />
                <h2 className="text-lg font-semibold">{t("auth.signIn")}</h2>
              </div>

              <Button
                type="button"
                variant="outline"
                className="w-full"
                onClick={handleGoogleLogin}
              >
                <GoogleGLogo />
                <span>Continue with Google</span>
                {googleStatusQuery.isLoading ? (
                  <Badge tone="slate">Checking...</Badge>
                ) : googleStatusQuery.isError ? (
                  <Badge tone="rose">Server Offline</Badge>
                ) : !googleStatusQuery.data?.configured ? (
                  <Badge tone="amber">Not Configured</Badge>
                ) : null}
              </Button>

              <div className="relative flex items-center py-1">
                <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
                <span className="mx-3 text-[11px] uppercase text-slate-400">
                  or Email / Patient Code
                </span>
                <div className="flex-grow border-t border-slate-200 dark:border-slate-700" />
              </div>

              {demoQuery.data?.patients && demoQuery.data.patients.length > 0 && (
                <div className="space-y-2 rounded-lg border border-teal-100 bg-teal-50/60 p-3 dark:border-teal-900 dark:bg-teal-950/30">
                  <div className="text-xs font-semibold text-[#115E59] dark:text-teal-200">
                    {t("auth.tryDemo")}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {demoQuery.data.patients.map((p) => (
                      <Button
                        key={p.id}
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={() => fillDemo(p.patientCode)}
                      >
                        {p.fullName} ({p.patientCode})
                      </Button>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div>
                  <label
                    htmlFor="login-identifier"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Email or Patient Code
                  </label>
                  <input
                    id="login-identifier"
                    autoComplete="username"
                    {...register("patientCode")}
                    placeholder="you@example.com or DEMO-AARAV-01"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-[#0D9488] focus:outline-none dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-100"
                  />
                  {errors.patientCode && (
                    <p className="mt-1 text-xs text-rose-600">{errors.patientCode.message}</p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="login-secret"
                    className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
                  >
                    Password or PIN
                  </label>
                  <div className="relative">
                    <input
                      id="login-secret"
                      type={showSecret ? "text" : "password"}
                      autoComplete="current-password"
                      {...register("pin")}
                      placeholder="Enter your password or demo PIN"
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-10 pl-3 text-sm focus:border-[#0D9488] focus:outline-none dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-100"
                    />
                    <button
                      type="button"
                      onClick={() => setShowSecret((prev) => !prev)}
                      aria-label={showSecret ? "Hide password" : "Show password"}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                    >
                      {showSecret ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                  {errors.pin && (
                    <p className="mt-1 text-xs text-rose-600">{errors.pin.message}</p>
                  )}
                </div>

                {serverError && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
                    {serverError}
                  </div>
                )}

                <Button type="submit" variant="cta" className="w-full" disabled={isSubmitting}>
                  <span>{isSubmitting ? t("auth.signingIn") : t("auth.signIn")}</span>
                  <ArrowRight className="h-4 w-4" />
                </Button>
              </form>

              <p className="text-center text-xs text-slate-600 dark:text-slate-400">
                New to CareSetu?{" "}
                <Link
                  to="/register"
                  className="font-semibold text-[#0D9488] hover:text-[#115E59] hover:underline"
                >
                  Create account
                </Link>
              </p>
            </Card>
          </section>
        </div>

        <section className="grid gap-4 md:grid-cols-3">
          <Card className="space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[#0D9488]">
              <Stethoscope className="h-4 w-4" />
              <span>CareBrief (30s Handoff)</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Recalls prior hospital allergies, active prescriptions, and recent lab tests from
              Geniffy before every new consultation.
            </p>
          </Card>

          <Card className="space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[#F97360]">
              <ShieldAlert className="h-4 w-4" />
              <span>CareShield Alerts</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Deterministic checks flag potential drug-class allergy clashes and recently repeated
              lab tests with hospital and date provenance.
            </p>
          </Card>

          <Card className="space-y-2">
            <div className="flex items-center gap-2 font-semibold text-[#0D9488]">
              <QrCode className="h-4 w-4" />
              <span>CarePassport QR</span>
            </div>
            <p className="text-xs leading-relaxed text-slate-600 dark:text-slate-400">
              Time-limited, revocable QR links give receiving clinicians read-only access without
              embedding patient data in the QR code.
            </p>
          </Card>
        </section>
      </main>
    </div>
  );
}
