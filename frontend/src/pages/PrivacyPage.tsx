import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link2, ShieldCheck, Trash2, Unlink } from "lucide-react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { LanguageToggle, ThemeSelector } from "@/components/Layout";
import { Badge, Button, Card, Modal, Skeleton } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { api, ApiError } from "@/lib/api";

export function PrivacyPage() {
  const { t } = useTranslation();
  const { patient, token, refreshPatient } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();

  const [confirmOpen, setConfirmOpen] = useState(false);
  const [confirmText, setConfirmText] = useState("");
  const [deleteFeedback, setDeleteFeedback] = useState<{
    ok: boolean;
    message: string;
  } | null>(null);

  const consentQuery = useQuery({
    queryKey: ["consents", patient?.id],
    queryFn: () => api.getConsents(patient!.id, token!),
    enabled: Boolean(patient?.id && token),
  });

  const memoryQuery = useQuery({
    queryKey: ["memory-transparency", patient?.id],
    queryFn: () => api.getMemoryTransparency(patient!.id, token!),
    enabled: Boolean(patient?.id && token),
  });

  const googleStatusQuery = useQuery({
    queryKey: ["google-oauth-status"],
    queryFn: () => api.getGoogleStatus(),
  });

  const consentMutation = useMutation({
    mutationFn: (vars: {
      scope: "clinical_read" | "clinical_write" | "emergency_passport" | "full_handoff";
      isActive: boolean;
    }) => api.updateConsent(patient!.id, token!, vars),
    onSuccess: () => {
      notify("success", "Consent preference updated.");
      void queryClient.invalidateQueries({ queryKey: ["consents", patient?.id] });
    },
  });

  const unlinkMutation = useMutation({
    mutationFn: () => api.unlinkGoogle(token!),
    onSuccess: async () => {
      await refreshPatient();
      notify("success", "Google account unlinked.");
    },
    onError: (err) => {
      notify("error", err instanceof ApiError ? err.message : "Failed to unlink Google account.");
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => api.deleteMemory(patient!.id, token!),
    onSuccess: (res) => {
      setConfirmOpen(false);
      if (res.deleted) {
        setDeleteFeedback({
          ok: true,
          message: "Geniffy memory space and all local clinical records were permanently deleted.",
        });
        notify("success", "All patient history deleted.");
        setConfirmText("");
        void queryClient.invalidateQueries({ queryKey: ["memory-transparency", patient?.id] });
        void queryClient.invalidateQueries({ queryKey: ["visits", patient?.id] });
      } else {
        setDeleteFeedback({
          ok: false,
          message: res.message ?? "Partial deletion occurred; Geniffy space could not be deleted.",
        });
      }
    },
    onError: (err) => {
      setConfirmOpen(false);
      setDeleteFeedback({
        ok: false,
        message: err instanceof ApiError ? err.message : "Deletion failed.",
      });
    },
  });

  const handleStartGoogleLink = async () => {
    if (!googleStatusQuery.data?.configured) {
      notify("info", "Google OAuth credentials are not configured on this server yet.");
      return;
    }
    try {
      const { authUrl } = await api.startGoogleLink(token!);
      window.location.href = authUrl;
    } catch (err) {
      notify("error", err instanceof ApiError ? err.message : "Unable to start Google linking.");
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("privacy.title")}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Manage consent, inspect Geniffy memory, configure theme/language, link Google, or erase history.
        </p>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <Card className="space-y-3">
          <h2 className="text-sm font-semibold">Appearance &amp; Language</h2>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>Theme Preference</span>
            <ThemeSelector />
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span>Interface Language</span>
            <LanguageToggle />
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Google Account Linking</h2>
            <Badge tone={patient?.googleLinked ? "emerald" : "slate"}>
              {patient?.googleLinked ? "Linked" : "Not Linked"}
            </Badge>
          </div>
          {patient?.googleLinked ? (
            <div className="space-y-2 text-xs">
              <div className="text-slate-600 dark:text-slate-400">
                Linked Google email: {patient.googleEmail ?? "Verified Google Account"}
              </div>
              <Button
                variant="outline"
                size="sm"
                onClick={() => unlinkMutation.mutate()}
                disabled={unlinkMutation.isPending || !patient.hasLocalPin}
              >
                <Unlink className="h-3.5 w-3.5" />
                Unlink Google
              </Button>
              {!patient.hasLocalPin && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300">
                  Unlinking requires an alternative login method (local PIN).
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2 text-xs">
              <p className="text-slate-600 dark:text-slate-400">
                Link your Google identity to sign in without changing your patient ID or Geniffy space.
              </p>
              <Button variant="outline" size="sm" onClick={() => void handleStartGoogleLink()}>
                <Link2 className="h-3.5 w-3.5" />
                Link Google Account
              </Button>
            </div>
          )}
        </Card>
      </div>

      <Card className="space-y-3">
        <div className="flex items-center gap-2 font-semibold">
          <ShieldCheck className="h-4 w-4 text-[#0D9488]" />
          <span>{t("privacy.consentTitle")}</span>
        </div>
        {consentQuery.isLoading ? (
          <Skeleton className="h-24" />
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {(consentQuery.data?.consents ?? []).map((c) => (
              <div
                key={c.id}
                className="flex items-center justify-between rounded-lg border border-slate-200 p-3 text-xs dark:border-slate-700"
              >
                <div>
                  <div className="font-semibold">{c.scope}</div>
                  <div className="text-slate-500 dark:text-slate-400">
                    {c.isActive ? "Active" : "Revoked"}
                  </div>
                </div>
                <Button
                  variant={c.isActive ? "outline" : "primary"}
                  size="sm"
                  onClick={() =>
                    consentMutation.mutate({ scope: c.scope, isActive: !c.isActive })
                  }
                  disabled={consentMutation.isPending}
                >
                  {c.isActive ? "Revoke" : "Grant"}
                </Button>
              </div>
            ))}
          </div>
        )}
      </Card>

      <Card className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold">{t("privacy.rememberTitle")}</h2>
          {memoryQuery.data && (
            <Badge tone="teal">Space: {memoryQuery.data.geniffySpace}</Badge>
          )}
        </div>
        {memoryQuery.isLoading ? (
          <Skeleton className="h-32" />
        ) : memoryQuery.data ? (
          <div className="space-y-3">
            {!memoryQuery.data.geniffyContext.available ? (
              <div className="rounded bg-rose-50 p-3 text-xs text-rose-800 dark:bg-rose-950 dark:text-rose-200">
                {memoryQuery.data.geniffyContext.error}
              </div>
            ) : memoryQuery.data.geniffyContext.isEmpty ? (
              <p className="text-xs text-slate-500">Geniffy memory space is currently empty.</p>
            ) : (
              <pre className="whitespace-pre-wrap rounded-lg bg-slate-50 p-3 text-xs dark:bg-slate-800">
                {memoryQuery.data.geniffyContext.notes}
              </pre>
            )}

            {memoryQuery.data.auditLogs.length > 0 && (
              <div className="space-y-1">
                <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                  Recent Audit Events
                </div>
                {memoryQuery.data.auditLogs.slice(0, 5).map((log) => (
                  <div key={log.id} className="text-[11px] text-slate-500 dark:text-slate-400">
                    {log.action} • {new Date(log.createdAt).toLocaleString()}
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : null}
      </Card>

      <Card className="space-y-3 border-rose-200 bg-rose-50/40 dark:border-rose-900 dark:bg-rose-950/20">
        <div className="flex items-center gap-2 font-semibold text-rose-800 dark:text-rose-300">
          <Trash2 className="h-4 w-4" />
          <span>{t("privacy.deleteTitle")}</span>
        </div>
        <p className="text-xs text-rose-700 dark:text-rose-300">{t("privacy.deleteWarning")}</p>
        <div>
          <Button variant="danger" onClick={() => setConfirmOpen(true)}>
            <Trash2 className="h-4 w-4" />
            {t("privacy.deleteBtn")}
          </Button>
        </div>
        {deleteFeedback && (
          <div
            className={`rounded-lg p-3 text-xs ${
              deleteFeedback.ok
                ? "bg-emerald-50 text-emerald-900 dark:bg-emerald-950 dark:text-emerald-200"
                : "bg-rose-100 text-rose-900 dark:bg-rose-950 dark:text-rose-200"
            }`}
          >
            {deleteFeedback.message}
          </div>
        )}
      </Card>

      <Modal
        open={confirmOpen}
        title="Confirm Permanent History Deletion"
        onClose={() => setConfirmOpen(false)}
      >
        <p className="text-xs text-slate-600 dark:text-slate-300">{t("privacy.deleteWarning")}</p>
        <input
          value={confirmText}
          onChange={(e) => setConfirmText(e.target.value)}
          placeholder={t("privacy.deleteConfirm")}
          className="w-full rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs dark:border-rose-800 dark:bg-slate-800"
        />
        <div className="flex justify-end gap-2">
          <Button variant="outline" size="sm" onClick={() => setConfirmOpen(false)}>
            {t("common.cancel")}
          </Button>
          <Button
            variant="danger"
            size="sm"
            disabled={confirmText !== "DELETE" || deleteMutation.isPending}
            onClick={() => deleteMutation.mutate()}
          >
            {deleteMutation.isPending ? "Deleting..." : t("privacy.deleteBtn")}
          </Button>
        </div>
      </Modal>
    </div>
  );
}
