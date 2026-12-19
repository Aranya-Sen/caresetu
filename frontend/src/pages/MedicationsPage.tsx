import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Edit3, Pill } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge, Button, Card, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";

export function MedicationsPage() {
  const { t } = useTranslation();
  const { patient, token } = useAuth();
  const queryClient = useQueryClient();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [status, setStatus] = useState<"active" | "changed" | "discontinued">("changed");
  const [dosage, setDosage] = useState("");
  const [correctionNote, setCorrectionNote] = useState("");
  const [syncBanner, setSyncBanner] = useState<string | null>(null);

  const medsQuery = useQuery({
    queryKey: ["medications", patient?.id],
    queryFn: () => api.getMedications(patient!.id, token!),
    enabled: Boolean(patient?.id && token),
  });

  const updateMutation = useMutation({
    mutationFn: () =>
      api.updateMedication(patient!.id, editingId!, token!, {
        status,
        dosage: dosage.trim() || undefined,
        correctionNote,
      }),
    onSuccess: (res) => {
      setSyncBanner(
        res.geniffySync.status === "synced"
          ? `Medication updated and corrected in Geniffy (memoryId=${res.geniffySync.memoryId}).`
          : `Local medication updated, but Geniffy sync failed: ${res.geniffySync.error}`
      );
      setEditingId(null);
      setCorrectionNote("");
      void queryClient.invalidateQueries({ queryKey: ["medications", patient?.id] });
      void queryClient.invalidateQueries({ queryKey: ["visits", patient?.id] });
    },
  });

  const meds = medsQuery.data?.medications ?? [];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t("nav.medications")}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Active and historical prescriptions with clinician-confirmed updates.
        </p>
      </div>

      {syncBanner && (
        <Card className="border-teal-200 bg-teal-50 text-xs text-teal-900 dark:border-teal-900/60 dark:bg-teal-950/35 dark:text-teal-100">{syncBanner}</Card>
      )}

      {medsQuery.isLoading ? (
        <Skeleton className="h-40" />
      ) : meds.length === 0 ? (
        <Card className="text-sm text-slate-500 dark:text-slate-400">No medications recorded yet.</Card>
      ) : (
        <div className="space-y-3">
          {meds.map((m) => (
            <Card key={m.id} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <Pill className="h-4 w-4 shrink-0 text-[#0D9488]" />
                  <span className="font-semibold text-slate-900 dark:text-slate-100">{m.drug_name}</span>
                  <span className="text-sm text-slate-600 dark:text-slate-400">
                    {m.dosage} • {m.frequency}
                  </span>
                </div>
                <div className="flex items-center gap-2">
                  <Badge
                    tone={
                      m.status === "discontinued"
                        ? "rose"
                        : m.status === "changed"
                          ? "amber"
                          : "emerald"
                    }
                  >
                    {m.status}
                  </Badge>
                  <Badge tone={m.geniffy_sync_status === "synced" ? "teal" : "slate"}>
                    Geniffy: {m.geniffy_sync_status}
                  </Badge>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      setEditingId(m.id);
                      setStatus(m.status);
                      setDosage(m.dosage);
                      setCorrectionNote("");
                    }}
                  >
                    <Edit3 className="h-3.5 w-3.5" /> Correct
                  </Button>
                </div>
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400">
                Prescribed at {m.hospital_name} on <span className="tabular-nums">{m.prescribed_date}</span>
                {m.ended_date ? ` • Ended ${m.ended_date}` : ""}
              </div>

              {editingId === m.id && (
                <div className="mt-2 space-y-3 rounded-lg border border-slate-200 bg-slate-50 p-3 dark:border-[#233047] dark:bg-[#0B1120]">
                  <div className="grid gap-2 sm:grid-cols-2">
                    <select
                      value={status}
                      onChange={(e) =>
                        setStatus(e.target.value as "active" | "changed" | "discontinued")
                      }
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-[#233047] dark:bg-[#151E2E] dark:text-slate-100"
                    >
                      <option value="active">active</option>
                      <option value="changed">changed</option>
                      <option value="discontinued">discontinued</option>
                    </select>
                    <input
                      value={dosage}
                      onChange={(e) => setDosage(e.target.value)}
                      placeholder="New dosage (e.g. 650 mg)"
                      className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-[#233047] dark:bg-[#151E2E] dark:text-slate-100"
                    />
                  </div>
                  <input
                    value={correctionNote}
                    onChange={(e) => setCorrectionNote(e.target.value)}
                    placeholder="Clinician correction reason (required)"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm text-slate-900 dark:border-[#233047] dark:bg-[#151E2E] dark:text-slate-100"
                  />
                  <div className="flex gap-2">
                    <Button
                      size="sm"
                      disabled={!correctionNote.trim() || updateMutation.isPending}
                      onClick={() => updateMutation.mutate()}
                    >
                      {updateMutation.isPending ? "Syncing..." : t("common.save")}
                    </Button>
                    <Button variant="ghost" size="sm" onClick={() => setEditingId(null)}>
                      {t("common.cancel")}
                    </Button>
                  </div>
                </div>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
