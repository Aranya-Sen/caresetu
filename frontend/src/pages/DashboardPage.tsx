import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { FilePlus2, QrCode, RefreshCw, ShieldAlert, Stethoscope } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router-dom";
import { Badge, Button, Card, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";

export function DashboardPage() {
  const { t } = useTranslation();
  const { patient, token } = useAuth();
  const queryClient = useQueryClient();

  const visitsQuery = useQuery({
    queryKey: ["visits", patient?.id],
    queryFn: () => api.getVisits(patient!.id, token!),
    enabled: Boolean(patient?.id && token),
  });

  const retryMutation = useMutation({
    mutationFn: () => api.retrySync(patient!.id, token!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["visits", patient?.id] });
    },
  });

  const visits = visitsQuery.data?.visits ?? [];
  const latestVisit = visits[0];
  const allMeds = visits.flatMap((v) => v.medications).filter((m) => m.status !== "discontinued");
  const allAllergies = visits.flatMap((v) => v.allergies);
  const allTests = visits.flatMap((v) => v.labTests);
  const hasUnsynced = visits.some(
    (v) => v.geniffySyncStatus === "pending" || v.geniffySyncStatus === "failed"
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 dark:text-white">{t("dashboard.title")}</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            {patient?.fullName} • {patient?.patientCode} • Blood Group {patient?.bloodGroup}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Link to="/visits/new">
            <Button size="sm">
              <FilePlus2 className="h-4 w-4" />
              {t("nav.visitNew")}
            </Button>
          </Link>
          <Link to="/briefing">
            <Button variant="secondary" size="sm">
              <Stethoscope className="h-4 w-4" />
              {t("nav.briefing")}
            </Button>
          </Link>
          <Link to="/passport">
            <Button variant="outline" size="sm">
              <QrCode className="h-4 w-4" />
              {t("nav.passport")}
            </Button>
          </Link>
        </div>
      </div>

      {visitsQuery.isLoading ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
          <Skeleton className="h-28" />
        </div>
      ) : visitsQuery.isError ? (
        <Card className="border-rose-200 bg-rose-50 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          {visitsQuery.error.message}
        </Card>
      ) : (
        <>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Card>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t("dashboard.allergies")}</div>
              <div className="mt-1 text-2xl font-bold text-[#DC2626] tabular-nums dark:text-rose-400">{allAllergies.length}</div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {allAllergies[0] ? `${allAllergies[0].allergen} (${allAllergies[0].severity})` : "None recorded"}
              </div>
            </Card>
            <Card>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t("dashboard.activeMeds")}</div>
              <div className="mt-1 text-2xl font-bold text-[#0D9488] tabular-nums dark:text-teal-400">{allMeds.length}</div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {allMeds[0] ? `${allMeds[0].drug_name} ${allMeds[0].dosage}` : "None recorded"}
              </div>
            </Card>
            <Card>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t("dashboard.recentTests")}</div>
              <div className="mt-1 text-2xl font-bold text-slate-900 tabular-nums dark:text-white">{allTests.length}</div>
              <div className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                {allTests[0] ? `${allTests[0].test_name} (${allTests[0].test_date})` : "None recorded"}
              </div>
            </Card>
            <Card>
              <div className="text-xs font-medium text-slate-500 dark:text-slate-400">{t("dashboard.syncStatus")}</div>
              <div className="mt-2 flex items-center gap-2">
                {visits.length === 0 ? (
                  <Badge tone="slate">Empty</Badge>
                ) : hasUnsynced ? (
                  <Badge tone="amber">{t("common.pending")}</Badge>
                ) : (
                  <Badge tone="emerald">{t("common.synced")}</Badge>
                )}
              </div>
              {hasUnsynced && (
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-2"
                  onClick={() => retryMutation.mutate()}
                  disabled={retryMutation.isPending}
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  {t("common.retry")}
                </Button>
              )}
            </Card>
          </div>

          <div className="grid gap-6 lg:grid-cols-2">
            <Card className="space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="font-semibold text-slate-900 dark:text-white">{t("dashboard.latestVisit")}</h2>
                {latestVisit && (
                  <Badge tone={latestVisit.geniffySyncStatus === "synced" ? "emerald" : "amber"}>
                    {latestVisit.geniffySyncStatus}
                  </Badge>
                )}
              </div>
              {latestVisit ? (
                <div className="space-y-2 text-sm text-slate-700 dark:text-slate-300">
                  <div className="font-medium text-slate-900 dark:text-white">
                    {latestVisit.hospitalName} — {latestVisit.department}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    <span className="tabular-nums">{latestVisit.visitDate}</span> • {latestVisit.doctorName || "Attending Clinician"}
                  </div>
                  <div>{latestVisit.diagnosis}</div>
                </div>
              ) : (
                <p className="text-sm text-slate-500 dark:text-slate-400">{t("dashboard.noVisits")}</p>
              )}
            </Card>

            <Card className="space-y-3">
              <h2 className="font-semibold text-slate-900 dark:text-white">{t("dashboard.quickActions")}</h2>
              <div className="grid gap-2 sm:grid-cols-2">
                <Link to="/safety" className="block">
                  <Button variant="outline" className="w-full justify-start">
                    <ShieldAlert className="h-4 w-4 text-[#D97706]" />
                    {t("nav.safety")}
                  </Button>
                </Link>
                <Link to="/briefing" className="block">
                  <Button variant="outline" className="w-full justify-start">
                    <Stethoscope className="h-4 w-4 text-[#0D9488]" />
                    {t("nav.briefing")}
                  </Button>
                </Link>
              </div>
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
