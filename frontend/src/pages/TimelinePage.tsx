import { useQuery } from "@tanstack/react-query";
import { Building2, Calendar } from "lucide-react";
import { useTranslation } from "react-i18next";
import { Badge, Card, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";

export function TimelinePage() {
  const { t } = useTranslation();
  const { patient, token } = useAuth();

  const visitsQuery = useQuery({
    queryKey: ["visits", patient?.id],
    queryFn: () => api.getVisits(patient!.id, token!),
    enabled: Boolean(patient?.id && token),
  });

  const visits = visitsQuery.data?.visits ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t("nav.timeline")}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Chronological cross-hospital history with explicit source provenance.
        </p>
      </div>

      {visitsQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-32" />
          <Skeleton className="h-32" />
        </div>
      ) : visits.length === 0 ? (
        <Card className="text-sm text-slate-500 dark:text-slate-400">{t("dashboard.noVisits")}</Card>
      ) : (
        <div className="space-y-4">
          {visits.map((v) => (
            <Card key={v.id} className="space-y-3 border-l-4 border-l-[#0D9488]">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="flex flex-wrap items-center gap-2 font-semibold text-slate-900 dark:text-slate-100">
                    <Building2 className="h-4 w-4 shrink-0 text-[#0D9488]" />
                    <span>{v.hospitalName}</span>
                    <span className="text-xs font-normal text-slate-500 dark:text-slate-400">({v.department})</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                    <Calendar className="h-3.5 w-3.5" />
                    <span className="tabular-nums">{v.visitDate}</span>
                    {v.doctorName && <span>• {v.doctorName}</span>}
                  </div>
                </div>
                <Badge tone={v.geniffySyncStatus === "synced" ? "emerald" : "amber"}>
                  {v.geniffySyncStatus}
                </Badge>
              </div>

              <div className="text-sm font-medium text-slate-800 dark:text-slate-100">{v.diagnosis}</div>
              {v.clinicalNotes && <p className="text-xs text-slate-600 dark:text-slate-400">{v.clinicalNotes}</p>}

              <div className="flex flex-wrap gap-2 pt-1">
                {v.allergies.map((a) => (
                  <Badge key={a.id} tone="rose">
                    Allergy: {a.allergen} ({a.severity})
                  </Badge>
                ))}
                {v.medications.map((m) => (
                  <Badge key={m.id} tone="teal">
                    Med: {m.drug_name} {m.dosage} [{m.status}]
                  </Badge>
                ))}
                {v.labTests.map((l) => (
                  <Badge key={l.id} tone="slate">
                    Test: {l.test_name} ({l.test_date})
                  </Badge>
                ))}
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
