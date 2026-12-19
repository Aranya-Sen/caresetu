import { useQuery } from "@tanstack/react-query";
import { ShieldAlert } from "lucide-react";
import { useParams } from "react-router-dom";
import { CareSetuLogo } from "@/components/CareSetuLogo";
import { Badge, Card, DisclaimerBanner, Skeleton } from "@/components/ui";
import { api } from "@/lib/api";

export function PublicPassportPage() {
  const { token = "" } = useParams<{ token: string }>();

  const passportQuery = useQuery({
    queryKey: ["public-passport", token],
    queryFn: () => api.getPublicPassport(token),
    enabled: Boolean(token),
    retry: false,
  });

  const data = passportQuery.data;

  return (
    <div className="min-h-screen bg-[var(--cs-bg)] p-4 text-[var(--cs-text)] sm:p-8">
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <CareSetuLogo subtitle="Read-Only Doctor Passport" />
          {data && <Badge tone="teal">{data.mode}</Badge>}
        </div>

        {passportQuery.isLoading ? (
          <Skeleton className="h-48" />
        ) : passportQuery.isError ? (
          <Card className="space-y-2 border-rose-200 bg-rose-50 text-rose-900 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-100">
            <div className="flex items-center gap-2 font-semibold">
              <ShieldAlert className="h-5 w-5" />
              <span>CarePassport Access Denied</span>
            </div>
            <p className="text-sm">{passportQuery.error.message}</p>
          </Card>
        ) : data ? (
          <>
            <Card className="space-y-1">
              <div className="text-lg font-bold text-slate-900 dark:text-slate-100">{data.patient.fullName}</div>
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Blood Group: {data.patient.bloodGroup} • Emergency Contact:{" "}
                {data.patient.emergencyContact}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Access expires: {new Date(data.expiresAt).toLocaleString()}
              </div>
            </Card>

            <Card className="space-y-2 border-rose-200 dark:border-rose-900/60">
              <h2 className="text-sm font-semibold text-rose-800 dark:text-rose-300">Documented Allergies</h2>
              {data.allergies.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">None documented.</p>
              ) : (
                data.allergies.map((a, i) => (
                  <div key={i} className="rounded bg-rose-50 p-2 text-xs text-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
                    <span className="font-semibold">{a.allergen}</span> ({a.severity}) —{" "}
                    {a.reaction} ({a.reportedHospital}, {a.reportedDate})
                  </div>
                ))
              )}
            </Card>

            <Card className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Active Medications</h2>
              {data.activeMedications.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">None active.</p>
              ) : (
                data.activeMedications.map((m, i) => (
                  <div key={i} className="text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-semibold">{m.drugName}</span> {m.dosage} ({m.frequency})
                  </div>
                ))
              )}
            </Card>

            {data.mode === "handoff" && data.visits.length > 0 && (
              <Card className="space-y-2">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Recent Hospital Visits</h2>
                {data.visits.map((v, i) => (
                  <div key={i} className="text-xs text-slate-700 dark:text-slate-300">
                    <span className="font-semibold">{v.hospitalName}</span> ({v.visitDate}) —{" "}
                    {v.diagnosis}
                  </div>
                ))}
              </Card>
            )}

            <DisclaimerBanner tone="amber">{data.disclaimer}</DisclaimerBanner>
          </>
        ) : null}
      </div>
    </div>
  );
}
