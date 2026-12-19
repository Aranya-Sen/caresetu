import { ArrowRight, CheckCircle2, ClipboardPlus, Copy, ShieldCheck } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { CareSetuLogo } from "@/components/CareSetuLogo";
import { Badge, Button, Card } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";

export function OnboardingPage() {
  const { patient } = useAuth();
  const { notify } = useToast();
  const [copied, setCopied] = useState(false);

  const patientCode = patient?.patientCode ?? "";

  const handleCopy = async () => {
    if (!patientCode) return;
    await navigator.clipboard.writeText(patientCode);
    setCopied(true);
    notify("success", "Patient code copied to clipboard.");
    setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 py-4">
      <div className="flex flex-col items-center space-y-3 text-center">
        <div className="flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-[#16A34A] dark:bg-emerald-950/50">
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <CareSetuLogo />
        <h1 className="font-heading text-2xl font-bold text-slate-900 dark:text-white">
          Welcome to CareSetu{patient?.fullName ? `, ${patient.fullName}` : ""}
        </h1>
        <p className="max-w-lg text-sm text-slate-600 dark:text-slate-400">
          Your personal health space is ready. Save your unique patient code below so you can sign
          in using either your email or patient code.
        </p>
      </div>

      <Card className="space-y-4 p-6">
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-teal-200 bg-teal-50/70 p-4 dark:border-teal-900/60 dark:bg-teal-950/30">
          <div>
            <div className="text-xs font-medium text-teal-800 dark:text-teal-300">
              Your CareSetu Patient Code
            </div>
            <div className="font-heading mt-0.5 text-xl font-bold tracking-wide text-slate-900 tabular-nums dark:text-white">
              {patientCode || "Assigned"}
            </div>
          </div>
          <Button variant="outline" size="sm" onClick={() => void handleCopy()}>
            <Copy className="h-3.5 w-3.5" />
            {copied ? "Copied" : "Copy Code"}
          </Button>
        </div>

        <div className="space-y-2.5 text-sm">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#0D9488]" />
            <div>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                Safe consent defaults active
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                Read access is enabled for your own timeline. Writing visits, emergency QR sharing,
                and full doctor handoffs stay off until you enable them in Privacy & Settings.
              </p>
            </div>
          </div>
          <div className="flex items-start gap-2.5">
            <ClipboardPlus className="mt-0.5 h-4 w-4 shrink-0 text-[#F97360]" />
            <div>
              <span className="font-medium text-slate-900 dark:text-slate-100">
                Clean clinical history
              </span>
              <p className="text-xs text-slate-600 dark:text-slate-400">
                New accounts start with zero visits, medications, allergies, or lab tests. No sample
                records are mixed into your profile.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap gap-2 pt-2">
          <Badge tone="emerald">Read Access: ON</Badge>
          <Badge tone="slate">External Sharing: OFF</Badge>
          <Badge tone="slate">Empty Record Space</Badge>
        </div>
      </Card>

      <div className="flex flex-col gap-3 sm:flex-row sm:justify-center">
        <Link
          to="/dashboard"
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-medium text-white transition-all hover:bg-[#115E59] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] sm:w-auto"
        >
          Go to Dashboard
          <ArrowRight className="h-4 w-4" />
        </Link>
        <Link
          to="/privacy"
          className="inline-flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-800 transition-all hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488] dark:border-[#233047] dark:bg-[#151E2E] dark:text-slate-100 dark:hover:bg-slate-800/80 sm:w-auto"
        >
          Review Privacy & Consent
        </Link>
      </div>
    </div>
  );
}

