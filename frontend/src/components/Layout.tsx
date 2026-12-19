import {
  Activity,
  ChevronLeft,
  ChevronRight,
  Clock,
  FilePlus2,
  Languages,
  LogOut,
  Monitor,
  Moon,
  Pill,
  QrCode,
  ShieldAlert,
  ShieldCheck,
  Stethoscope,
  Sun,
} from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link, Navigate, Outlet, useLocation } from "react-router-dom";
import { Badge, Button, DisclaimerBanner, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useTheme, type ThemeMode } from "@/context/ThemeContext";
import { cn } from "@/lib/utils";

export function LanguageToggle() {
  const { i18n } = useTranslation();
  const isBn = i18n.language === "bn";

  return (
    <Button
      variant="outline"
      size="sm"
      onClick={() => void i18n.changeLanguage(isBn ? "en" : "bn")}
      aria-label="Toggle language"
    >
      <Languages className="h-3.5 w-3.5 text-[#0D9488]" />
      <span>{isBn ? "English" : "বাংলা"}</span>
    </Button>
  );
}

export function ThemeSelector() {
  const { theme, setTheme } = useTheme();
  const modes: Array<{ id: ThemeMode; label: string; icon: typeof Sun }> = [
    { id: "light", label: "Light", icon: Sun },
    { id: "dark", label: "Dark", icon: Moon },
    { id: "system", label: "System", icon: Monitor },
  ];

  return (
    <div
      role="group"
      aria-label="Theme selector"
      className="inline-flex rounded-lg border border-slate-200 bg-slate-100 p-0.5 dark:border-slate-700 dark:bg-slate-800"
    >
      {modes.map((m) => {
        const Icon = m.icon;
        const active = theme === m.id;
        return (
          <button
            key={m.id}
            type="button"
            onClick={() => setTheme(m.id)}
            title={m.label}
            aria-label={`Theme: ${m.label}`}
            className={cn(
              "inline-flex cursor-pointer items-center gap-1.5 rounded-md px-2 py-1 text-xs font-medium transition-colors",
              active
                ? "bg-white text-slate-900 shadow-xs dark:bg-[#151E2E] dark:text-slate-100"
                : "text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200"
            )}
          >
            <Icon className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">{m.label}</span>
          </button>
        );
      })}
    </div>
  );
}

export function ProtectedRoute() {
  const { token, loading } = useAuth();
  if (loading) {
    return (
      <div className="mx-auto max-w-4xl space-y-4 p-8">
        <Skeleton className="h-10 w-64" />
        <Skeleton className="h-40 w-full" />
      </div>
    );
  }
  if (!token) {
    return <Navigate to="/" replace />;
  }
  return <Outlet />;
}

export function AppLayout() {
  const { t } = useTranslation();
  const { patient, logout } = useAuth();
  const location = useLocation();
  const [collapsed, setCollapsed] = useState(false);

  const navItems = [
    { to: "/dashboard", label: t("nav.dashboard"), icon: Activity },
    { to: "/visits/new", label: t("nav.visitNew"), icon: FilePlus2 },
    { to: "/timeline", label: t("nav.timeline"), icon: Clock },
    { to: "/briefing", label: t("nav.briefing"), icon: Stethoscope },
    { to: "/safety", label: t("nav.safety"), icon: ShieldAlert },
    { to: "/medications", label: t("nav.medications"), icon: Pill },
    { to: "/passport", label: t("nav.passport"), icon: QrCode },
    { to: "/privacy", label: t("nav.privacy"), icon: ShieldCheck },
  ];

  return (
    <div className="min-h-screen overflow-x-hidden bg-[var(--cs-bg)] text-[var(--cs-text)]">
      <div className="border-b border-amber-200 bg-amber-50 px-3 py-1.5 text-center text-xs text-amber-950 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-100">
        {t("syntheticBanner")}
      </div>

      <div className="mx-auto flex max-w-7xl flex-col lg:flex-row">
        <aside
          className={cn(
            "border-b border-slate-200 bg-white transition-all dark:border-slate-800 dark:bg-slate-900 lg:min-h-[calc(100vh-33px)] lg:border-r lg:border-b-0",
            collapsed ? "lg:w-20" : "lg:w-64"
          )}
        >
          <div className="flex items-center justify-between p-4">
            <Link to="/dashboard" className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#0D9488] text-white">
                <Activity className="h-5 w-5" />
              </div>
              {!collapsed && (
                <div className="truncate">
                  <div className="font-bold tracking-tight">{t("brand")}</div>
                  <div className="truncate text-[11px] text-slate-500 dark:text-slate-400">
                    {patient?.fullName ?? ""}
                  </div>
                </div>
              )}
            </Link>
            <button
              type="button"
              onClick={() => setCollapsed(!collapsed)}
              aria-label="Toggle sidebar"
              className="hidden rounded-lg p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 lg:inline-flex"
            >
              {collapsed ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          </div>

          <nav className="flex gap-1 overflow-x-auto px-3 pb-3 lg:flex-col lg:px-3 lg:py-2">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = location.pathname === item.to;
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  title={item.label}
                  className={cn(
                    "flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                    active
                      ? "bg-teal-50 text-[#115E59] dark:bg-teal-950/60 dark:text-teal-200"
                      : "text-slate-600 hover:bg-slate-100 hover:text-slate-900 dark:text-slate-400 dark:hover:bg-slate-800 dark:hover:text-slate-100"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  {!collapsed && <span>{item.label}</span>}
                </Link>
              );
            })}
            <button
              type="button"
              onClick={logout}
              title={t("nav.logout")}
              className="flex shrink-0 items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-rose-700 hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40 lg:mt-4"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              {!collapsed && <span>{t("nav.logout")}</span>}
            </button>
          </nav>
        </aside>

        <div className="flex min-w-0 flex-1 flex-col">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
            <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-300">
              <Badge tone="teal">{patient?.bloodGroup ?? "—"}</Badge>
              <span className="font-medium">{patient?.patientCode}</span>
              {patient?.googleLinked && <Badge tone="emerald">Google Linked</Badge>}
            </div>
            <div className="flex items-center gap-2">
              <ThemeSelector />
              <LanguageToggle />
            </div>
          </header>

          <main className="flex-1 p-4 sm:p-6 lg:p-8">
            <Outlet />
            <footer className="mt-8">
              <DisclaimerBanner>{t("common.clinicalDisclaimer")}</DisclaimerBanner>
            </footer>
          </main>
        </div>
      </div>
    </div>
  );
}
