import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Copy, QrCode, ShieldOff } from "lucide-react";
import { QRCodeSVG } from "qrcode.react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Badge, Button, Card } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { api } from "@/lib/api";

export function PassportPage() {
  const { t } = useTranslation();
  const { patient, token } = useAuth();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<"emergency" | "handoff">("handoff");
  const [expiresInMinutes, setExpiresInMinutes] = useState(60);
  const [latestToken, setLatestToken] = useState<{
    token: string;
    expiresAt: string;
    mode: string;
  } | null>(null);
  const [copied, setCopied] = useState(false);

  const listQuery = useQuery({
    queryKey: ["passports", patient?.id],
    queryFn: () => api.listPassports(patient!.id, token!),
    enabled: Boolean(patient?.id && token),
  });

  const issueMutation = useMutation({
    mutationFn: () => api.createPassport(patient!.id, token!, { mode, expiresInMinutes }),
    onSuccess: (res) => {
      setLatestToken({ token: res.token, expiresAt: res.expiresAt, mode: res.mode });
      void queryClient.invalidateQueries({ queryKey: ["passports", patient?.id] });
    },
  });

  const revokeMutation = useMutation({
    mutationFn: (tokenId: string) => api.revokePassport(patient!.id, tokenId, token!),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ["passports", patient?.id] });
    },
  });

  const shareUrl = latestToken
    ? `${window.location.origin}/passport/${latestToken.token}`
    : "";

  const copyLink = async () => {
    if (!shareUrl) return;
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900 dark:text-slate-100">{t("nav.passport")}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Generate a time-limited, revocable QR code containing only an opaque token (never patient data).
        </p>
      </div>

      <Card className="grid gap-4 sm:grid-cols-3">
        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Sharing Scope</label>
          <select
            value={mode}
            onChange={(e) => setMode(e.target.value as "emergency" | "handoff")}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-100"
          >
            <option value="handoff">Full Clinical Handoff</option>
            <option value="emergency">Emergency Only (Allergies & Active Meds)</option>
          </select>
        </div>

        <div>
          <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">Expiry</label>
          <select
            value={expiresInMinutes}
            onChange={(e) => setExpiresInMinutes(Number(e.target.value))}
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 dark:border-[#233047] dark:bg-[#0B1120] dark:text-slate-100"
          >
            <option value={15}>15 minutes</option>
            <option value={60}>1 hour</option>
            <option value={1440}>24 hours</option>
          </select>
        </div>

        <div className="flex items-end">
          <Button
            className="w-full"
            onClick={() => issueMutation.mutate()}
            disabled={issueMutation.isPending}
          >
            <QrCode className="h-4 w-4" />
            Generate QR Passport
          </Button>
        </div>
      </Card>

      {issueMutation.isError && (
        <Card className="border-rose-200 bg-rose-50 text-xs text-rose-800 dark:border-rose-900/60 dark:bg-rose-950/40 dark:text-rose-200">
          {issueMutation.error.message}
        </Card>
      )}

      {latestToken && (
        <Card className="flex flex-col items-center gap-4 sm:flex-row">
          <div className="rounded-xl border border-slate-200 bg-white p-3">
            <QRCodeSVG value={shareUrl} size={148} />
          </div>
          <div className="flex-1 space-y-2 text-sm">
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone="teal">{latestToken.mode}</Badge>
              <span className="text-xs text-slate-500 dark:text-slate-400">
                Expires: {new Date(latestToken.expiresAt).toLocaleString()}
              </span>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Clinician read-only view ready. Open or copy the link below:
            </p>
            <div className="flex flex-wrap gap-2">
              <Button variant="outline" size="sm" onClick={() => void copyLink()}>
                <Copy className="h-3.5 w-3.5" />
                {copied ? "Copied!" : "Copy Share Link"}
              </Button>
              <a
                href={shareUrl}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center rounded-lg bg-[#0F172A] px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800 dark:bg-slate-700 dark:hover:bg-slate-600"
              >
                Open Doctor View
              </a>
            </div>
          </div>
        </Card>
      )}

      <Card className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-slate-100">Issued Passports</h2>
        {(listQuery.data?.tokens ?? []).length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-slate-400">No passports issued yet.</p>
        ) : (
          <div className="space-y-2">
            {(listQuery.data?.tokens ?? []).map((tk) => (
              <div
                key={tk.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 p-2.5 text-xs dark:border-[#233047]"
              >
                <div className="flex flex-wrap items-center gap-2">
                  <Badge tone={tk.revoked ? "rose" : "emerald"}>
                    {tk.revoked ? "Revoked" : "Active"}
                  </Badge>
                  <span className="font-medium text-slate-900 dark:text-slate-100">{tk.mode}</span>
                  <span className="text-slate-500 dark:text-slate-400">
                    Expires {new Date(tk.expiresAt).toLocaleString()}
                  </span>
                </div>
                {!tk.revoked && (
                  <Button
                    variant="danger"
                    size="sm"
                    onClick={() => revokeMutation.mutate(tk.id)}
                    disabled={revokeMutation.isPending}
                  >
                    <ShieldOff className="h-3.5 w-3.5" /> Revoke
                  </Button>
                )}
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
