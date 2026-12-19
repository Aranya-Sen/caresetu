import { useMutation } from "@tanstack/react-query";
import { AlertTriangle, ShieldAlert, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge, Button, Card, DisclaimerBanner } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";

export function SafetyShieldPage() {
  const { t } = useTranslation();
  const { patient, token } = useAuth();

  const [medsInput, setMedsInput] = useState("Amoxicillin 500 mg");
  const [testsInput, setTestsInput] = useState("CBC");

  const checkMutation = useMutation({
    mutationFn: () =>
      api.runSafetyCheck(patient!.id, token!, {
        proposedMedications: medsInput
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
        proposedTests: testsInput
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean),
      }),
  });

  const res = checkMutation.data;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t("safety.title")}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">{t("safety.subtitle")}</p>
      </div>

      <Card className="grid gap-4 sm:grid-cols-2">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            {t("safety.proposedMeds")}
          </label>
          <input
            value={medsInput}
            onChange={(e) => setMedsInput(e.target.value)}
            placeholder="Amoxicillin 500 mg, Ibuprofen"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-100"
          />
        </div>
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
            {t("safety.proposedTests")}
          </label>
          <input
            value={testsInput}
            onChange={(e) => setTestsInput(e.target.value)}
            placeholder="CBC, HbA1c"
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-100"
          />
        </div>
        <div className="sm:col-span-2">
          <Button onClick={() => checkMutation.mutate()} disabled={checkMutation.isPending}>
            <ShieldAlert className="h-4 w-4" />
            {checkMutation.isPending ? "Checking..." : t("safety.runCheck")}
          </Button>
        </div>
      </Card>

      {checkMutation.isError && (
        <Card className="border-rose-200 bg-rose-50 text-sm text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          {checkMutation.error.message}
        </Card>
      )}

      {res && (
        <div className="space-y-4">
          {res.allergyClashAlerts.map((a, idx) => (
            <Card key={idx} className="space-y-2 border-rose-300 bg-rose-50/70 dark:border-rose-900/60 dark:bg-rose-950/35">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-rose-900 dark:text-rose-100">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Allergy Clash: {a.proposedDrug}</span>
                </div>
                <Badge tone="rose">{a.severity}</Badge>
              </div>
              <p className="text-sm text-rose-900 dark:text-rose-100">{a.message}</p>
              <div className="text-xs text-rose-700 dark:text-rose-300">
                Source: {a.reportedHospital} ({a.reportedDate}) • Class: {a.drugClass}
              </div>
            </Card>
          ))}

          {res.duplicateTestAlerts.map((d, idx) => (
            <Card key={idx} className="space-y-2 border-amber-300 bg-amber-50/70 dark:border-amber-800/70 dark:bg-amber-950/30">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-semibold text-amber-950 dark:text-amber-100">
                  <AlertTriangle className="h-4 w-4 shrink-0" />
                  <span>Recently Repeated Test: {d.proposedTest}</span>
                </div>
                <Badge tone="amber">{d.elapsedDays} day(s) ago</Badge>
              </div>
              <p className="text-sm text-amber-950 dark:text-amber-100">{d.message}</p>
              <div className="text-xs text-amber-800 dark:text-amber-300">
                Previous: {d.previousHospital} ({d.previousDate}) — {d.previousResult}
              </div>
            </Card>
          ))}

          {res.allergyClashAlerts.length === 0 && res.duplicateTestAlerts.length === 0 && (
            <Card className="flex items-start gap-2 text-sm text-slate-700 dark:text-slate-200">
              <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
              <span>{t("safety.noAlerts")}</span>
            </Card>
          )}

          <DisclaimerBanner tone="amber" title="Decision Support Only">
            {res.disclaimer}
          </DisclaimerBanner>
        </div>
      )}
    </div>
  );
}
