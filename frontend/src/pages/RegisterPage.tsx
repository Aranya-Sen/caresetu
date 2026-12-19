import { zodResolver } from "@hookform/resolvers/zod";
import { useQuery } from "@tanstack/react-query";
import { Eye, EyeOff, Lock, Mail, User, UserPlus } from "lucide-react";
import { useState } from "react";
import { useForm } from "react-hook-form";
import { useTranslation } from "react-i18next";
import { Link, Navigate, useNavigate } from "react-router-dom";
import { z } from "zod";
import { CareSetuLogo } from "@/components/CareSetuLogo";
import { LanguageToggle, ThemeSelector } from "@/components/Layout";
import { Button, Card } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { API_BASE_URL, api, ApiError } from "@/lib/api";

const registerSchema = z
  .object({
    fullName: z.string().trim().min(2, "Enter your full name.").max(100),
    email: z.string().trim().email("Enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72, "Password is too long."),
    confirmPassword: z.string(),
    preferredLanguage: z.enum(["en", "bn"]),
    acceptTerms: z.literal(true, {
      message: "Please confirm you understand this is a synthetic demo platform.",
    }),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Passwords do not match.",
    path: ["confirmPassword"],
  });

type RegisterForm = z.infer<typeof registerSchema>;

function GoogleGLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true" className="shrink-0">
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

export function RegisterPage() {
  const { t, i18n } = useTranslation();
  const { token, completeOAuthLogin } = useAuth();
  const [hadTokenOnMount] = useState(() => Boolean(token));
  const { notify } = useToast();
  const navigate = useNavigate();
  const [serverError, setServerError] = useState<string | null>(null);
  const [showPassword, setShowPassword] = useState(false);

  const googleStatusQuery = useQuery({
    queryKey: ["google-oauth-status"],
    queryFn: () => api.getGoogleStatus(),
  });

  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterForm>({
    resolver: zodResolver(registerSchema),
    defaultValues: {
      fullName: "",
      email: "",
      password: "",
      confirmPassword: "",
      preferredLanguage: i18n.language === "bn" ? "bn" : "en",
      acceptTerms: undefined,
    },
  });

  if (hadTokenOnMount) {
    return <Navigate to="/dashboard" replace />;
  }

  const onSubmit = async (values: RegisterForm) => {
    setServerError(null);
    try {
      const res = await api.register({
        fullName: values.fullName,
        email: values.email,
        password: values.password,
        preferredLanguage: values.preferredLanguage,
        acceptTerms: true,
      });
      completeOAuthLogin(res.token, res.patient);
      if (values.preferredLanguage !== i18n.language) {
        void i18n.changeLanguage(values.preferredLanguage);
      }
      notify("success", `Account created. Your patient code is ${res.patient.patientCode}.`);
      navigate("/onboarding", { replace: true });
    } catch (err) {
      setServerError(
        err instanceof ApiError ? err.message : "Unable to create your account right now."
      );
    }
  };

  const handleGoogleLogin = () => {
    if (!googleStatusQuery.data?.configured) {
      notify("info", "Google sign-in is not configured on this server yet.");
      return;
    }
    window.location.href = `${API_BASE_URL}/api/auth/google/start`;
  };

  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--cs-bg)] text-[var(--cs-text)]">
      <div className="border-b border-amber-200/80 bg-amber-50/90 px-4 py-1.5 text-center text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-100">
        {t("syntheticBanner")}
      </div>

      <header className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6">
        <Link to="/" aria-label="CareSetu Home">
          <CareSetuLogo subtitle={t("tagline")} />
        </Link>
        <div className="flex items-center gap-2">
          <ThemeSelector />
          <LanguageToggle />
        </div>
      </header>

      <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-6 sm:px-6 sm:py-10">
        <Card className="space-y-5 p-6 shadow-xs sm:p-7">
          <div className="space-y-1">
            <h1 className="font-heading text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Create your account
            </h1>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Start a private, patient-controlled health timeline. New accounts begin empty with
              safe consent defaults.
            </p>
          </div>

          <Button
            type="button"
            variant="outline"
            className="w-full justify-center gap-2.5 py-2.5"
            onClick={handleGoogleLogin}
          >
            <GoogleGLogo />
            <span>Continue with Google</span>
          </Button>

          <div className="flex items-center gap-3 text-xs text-slate-400">
            <div className="h-px flex-1 bg-slate-200 dark:bg-[#233047]" />
            <span>or register with email</span>
            <div className="h-px flex-1 bg-slate-200 dark:bg-[#233047]" />
          </div>

          <form onSubmit={(e) => void handleSubmit(onSubmit)(e)} className="space-y-4" noValidate>
            <div>
              <label
                htmlFor="reg-fullname"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Full name
              </label>
              <div className="relative">
                <User className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-fullname"
                  type="text"
                  autoComplete="name"
                  placeholder="e.g. Riya Chatterjee"
                  {...register("fullName")}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-100"
                />
              </div>
              {errors.fullName && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.fullName.message}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-email"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Email address
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-email"
                  type="email"
                  autoComplete="email"
                  placeholder="riya@example.com"
                  {...register("email")}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-100"
                />
              </div>
              {errors.email && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.email.message}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-password"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="At least 8 characters"
                  {...register("password")}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-10 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-100"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 cursor-pointer rounded p-1 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              {errors.password && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.password.message}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-confirm"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Confirm password
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="reg-confirm"
                  type={showPassword ? "text" : "password"}
                  autoComplete="new-password"
                  placeholder="Re-enter your password"
                  {...register("confirmPassword")}
                  className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-100"
                />
              </div>
              {errors.confirmPassword && (
                <p className="mt-1 text-xs text-[#DC2626]">{errors.confirmPassword.message}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="reg-lang"
                className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300"
              >
                Preferred language
              </label>
              <select
                id="reg-lang"
                {...register("preferredLanguage")}
                className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-[#0D9488] focus:outline-none focus:ring-2 focus:ring-[#0D9488]/20 dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-100"
              >
                <option value="en">English</option>
                <option value="bn">বাংলা (Bengali)</option>
              </select>
            </div>

            <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-slate-200 bg-slate-50/80 p-3 text-xs text-slate-700 dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-300">
              <input
                type="checkbox"
                {...register("acceptTerms")}
                className="mt-0.5 h-4 w-4 shrink-0 rounded border-slate-300 accent-[#0D9488]"
              />
              <span>
                I understand CareSetu is a demonstration portal and I will use synthetic, non-real
                medical information only.
              </span>
            </label>
            {errors.acceptTerms && (
              <p className="text-xs text-[#DC2626]">{errors.acceptTerms.message}</p>
            )}

            {serverError && (
              <div
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200"
              >
                {serverError}
              </div>
            )}

            <Button type="submit" className="w-full py-2.5" disabled={isSubmitting}>
              <UserPlus className="h-4 w-4" />
              {isSubmitting ? "Creating account..." : "Create Account"}
            </Button>
          </form>

          <p className="text-center text-xs text-slate-600 dark:text-slate-400">
            Already have an account?{" "}
            <Link
              to="/"
              className="font-semibold text-[#0D9488] hover:text-[#115E59] hover:underline"
            >
              Sign in
            </Link>
          </p>
        </Card>
      </main>
    </div>
  );
}
