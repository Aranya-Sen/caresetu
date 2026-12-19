import { useQuery } from "@tanstack/react-query";
import { AlertTriangle, ChevronDown, ChevronUp, Stethoscope } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge, Button, Card, DisclaimerBanner, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";

const HOSPITALS = [
  "NRS Medical College & Hospital",
  "SSKM Hospital",
  "Medical College Kolkata",
];

export function BriefingPage() {
  const { t } = useTranslation();
  const { patient, token } = useAuth();

  const [hospital, setHospital] = useState(HOSPITALS[0]);
  const [reason, setReason] = useState("Fever, cough, and antibiotic review");
  const [activeCue, setActiveCue] = useState(reason);
  const [expanded, setExpanded] = useState(false);

  const briefingQuery = useQuery({
    queryKey: ["briefing", patient?.id, activeCue],
    queryFn: () => api.getBriefing(patient!.id, token!, `${hospital}: ${activeCue}`),
    enabled: Boolean(patient?.id && token && activeCue),
  });

  const data = briefingQuery.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t("briefing.title")}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{t("briefing.subtitle")}</p>
      </div>

      <Card className="grid gap-4 sm:grid-cols-12">
        <div className="sm:col-span-4">
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            {t("briefing.hospitalLabel")}
          </label>
          <select
            value={hospital}
            onChange={(e) => setHospital(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-100"
          >
            {HOSPITALS.map((h) => (
              <option key={h} value={h}>
                {h}
              </option>
            ))}
          </select>
        </div>
        <div className="sm:col-span-5">
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            {t("briefing.reasonLabel")}
          </label>
          <input
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-100"
          />
        </div>
        <div className="flex items-end sm:col-span-3">
          <Button
            className="w-full"
            onClick={() => setActiveCue(reason.trim() || "Clinical handoff")}
            disabled={briefingQuery.isFetching}
          >
            <Stethoscope className="h-4 w-4" />
            {t("briefing.generateBtn")}
          </Button>
        </div>
      </Card>

      {briefingQuery.isLoading ? (
        <div className="space-y-3">
          <Skeleton className="h-24" />
          <Skeleton className="h-40" />
        </div>
      ) : briefingQuery.isError ? (
        <Card className="border-rose-200 bg-rose-50 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          {briefingQuery.error.message}
        </Card>
      ) : data ? (
        <div className="space-y-5">
          <Card className="border-teal-200 bg-teal-50/50 dark:border-teal-900/60 dark:bg-teal-950/30">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-teal-950 dark:text-teal-100">
                {data.thirtySecondSummary.headline}
              </div>
              <Badge tone={data.recalledGeniffyNotes.available ? "emerald" : "rose"}>
                {data.recalledGeniffyNotes.available
                  ? `Geniffy Briefing Active${data.timing ? ` (${data.timing.geniffyRecallMs} ms)` : ""}`
                  : "Geniffy Unavailable"}
              </Badge>
            </div>
          </Card>

          <div className="grid gap-4 md:grid-cols-3">
            <Card className="space-y-2 border-rose-200 dark:border-rose-900/60">
              <h2 className="text-sm font-semibold text-rose-800 dark:text-rose-300">
                {t("briefing.criticalAllergies")} ({data.confirmedStructuredRecords.allergies.length})
              </h2>
              {data.confirmedStructuredRecords.allergies.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">None documented.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {data.confirmedStructuredRecords.allergies.map((a) => (
                    <li key={a.id} className="rounded bg-rose-50 p-2 text-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
                      <span className="font-semibold">{a.allergen}</span> ({a.severity}) —{" "}
                      {a.reaction}
                      <div className="text-[11px] text-rose-700 dark:text-rose-300">
                        {a.reportedHospital} • {a.reportedDate}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t("briefing.activeMeds")} ({data.confirmedStructuredRecords.activeMedications.length})
              </h2>
              {data.confirmedStructuredRecords.activeMedications.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">None active.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {data.confirmedStructuredRecords.activeMedications.map((m) => (
                    <li key={m.id} className="rounded bg-slate-50 p-2 text-slate-800 dark:bg-[#0B1120] dark:text-slate-200">
                      <span className="font-semibold">{m.drugName}</span> {m.dosage} [{m.status}]
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {m.hospitalName} • {m.prescribedDate}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>

            <Card className="space-y-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t("briefing.recentTests")} ({data.confirmedStructuredRecords.recentLabTests.length})
              </h2>
              {data.confirmedStructuredRecords.recentLabTests.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-slate-400">None recorded.</p>
              ) : (
                <ul className="space-y-1.5 text-xs">
                  {data.confirmedStructuredRecords.recentLabTests.map((l) => (
                    <li key={l.id} className="rounded bg-slate-50 p-2 text-slate-800 dark:bg-[#0B1120] dark:text-slate-200">
                      <span className="font-semibold">{l.testName}</span>: {l.resultSummary}
                      <div className="text-[11px] text-slate-500 dark:text-slate-400">
                        {l.hospitalName} • {l.testDate}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </div>

          <Card className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {t("briefing.geniffyMemory")}
              </h2>
              <Badge tone="amber">{t("common.untrustedNote")}</Badge>
            </div>
            {!data.recalledGeniffyNotes.available ? (
              <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
                Geniffy retrieval failed: {data.recalledGeniffyNotes.error}. Confirmed structured
                records above are shown separately and never substituted silently.
              </div>
            ) : data.recalledGeniffyNotes.isEmpty ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">No recalled Geniffy notes for this cue.</p>
            ) : (
              <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs text-slate-800 dark:bg-[#0B1120] dark:text-slate-200">
                {data.recalledGeniffyNotes.notes}
              </pre>
            )}
          </Card>

          {data.contradictions.length > 0 && (
            <Card className="space-y-2 border-amber-300 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/30">
              <div className="flex items-center gap-2 text-sm font-semibold text-amber-950 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4" />
                <span>{t("briefing.contradictions")}</span>
              </div>
              {data.contradictions.map((c, idx) => (
                <div key={idx} className="text-xs text-amber-900 dark:text-amber-100">
                  <div className="font-medium">{c.message}</div>
                  <ul className="mt-1 list-disc pl-5">
                    {c.records.map((r) => (
                      <li key={r.id}>
                        {r.detail} ({r.hospital}, {r.date})
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </Card>
          )}

          <div>
            <Button variant="outline" size="sm" onClick={() => setExpanded(!expanded)}>
              {expanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
              <span>{t("briefing.moreDetails")}</span>
            </Button>
            {expanded && (
              <Card className="mt-3 space-y-2">
                {data.confirmedStructuredRecords.recentVisits.map((v) => (
                  <div key={v.id} className="border-b border-slate-100 pb-2 text-xs text-slate-800 last:border-0 dark:border-[#233047] dark:text-slate-200">
                    <span className="font-semibold">{v.hospitalName}</span> ({v.visitDate}) —{" "}
                    {v.diagnosis}
                  </div>
                ))}
              </Card>
            )}
          </div>

          <DisclaimerBanner tone="amber" title="Clinician Review Required">
            {data.disclaimer}
          </DisclaimerBanner>
        </div>
      ) : null}
    </div>
  );
}
