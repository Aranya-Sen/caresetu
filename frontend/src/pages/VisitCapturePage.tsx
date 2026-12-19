import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  AlertTriangle,
  Camera,
  CheckCircle2,
  FileText,
  Mic,
  MicOff,
  Plus,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router-dom";
import { Badge, Button, Card, DisclaimerBanner } from "@/components/ui";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { api, ApiError, type ExtractedVisitDraft } from "@/lib/api";

type CaptureMode = "manual" | "voice" | "scan";

const PRESET_HOSPITALS = [
  "SSKM Hospital",
  "NRS Medical College & Hospital",
  "Medical College Kolkata",
  "RG Kar Medical College",
];

const MAX_FILE_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set(["image/jpeg", "image/png", "image/webp"]);

interface SpeechRecognitionInstance {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function getSpeechConstructor(): (new () => SpeechRecognitionInstance) | null {
  const win = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function VisitCapturePage() {
  const { t } = useTranslation();
  const { patient, token } = useAuth();
  const { notify } = useToast();
  const queryClient = useQueryClient();
  const navigate = useNavigate();

  const [mode, setMode] = useState<CaptureMode>("manual");

  // CareVoice state
  const [voiceLang, setVoiceLang] = useState<"en-IN" | "bn-IN">("en-IN");
  const [recording, setRecording] = useState(false);
  const [transcript, setTranscript] = useState("");
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);
  const speechSupported = typeof window !== "undefined" && Boolean(getSpeechConstructor());

  // CareScan state
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [scanError, setScanError] = useState<string | null>(null);

  // AI Draft & Confirmation Gate state
  const [aiDraftMeta, setAiDraftMeta] = useState<{
    source: string;
    warnings: string[];
    uncertainFields: string[];
  } | null>(null);
  const [aiConfirmed, setAiConfirmed] = useState(false);

  // Unified Editable Clinical Form State
  const [hospitalName, setHospitalName] = useState("SSKM Hospital");
  const [department, setDepartment] = useState("General Medicine");
  const [doctorName, setDoctorName] = useState("Dr. R. Sen (Synthetic)");
  const [visitDate, setVisitDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [diagnosis, setDiagnosis] = useState("");
  const [clinicalNotes, setClinicalNotes] = useState("");
  const [medications, setMedications] = useState<
    Array<{ drugName: string; dosage: string; frequency: string }>
  >([]);
  const [allergies, setAllergies] = useState<
    Array<{ allergen: string; severity: "mild" | "moderate" | "severe"; reaction: string }>
  >([]);
  const [labTests, setLabTests] = useState<
    Array<{ testName: string; resultSummary: string }>
  >([]);

  const [syncResult, setSyncResult] = useState<{
    status: string;
    sourceId: string | null;
    error: string | null;
  } | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (previewUrl) URL.revokeObjectURL(previewUrl);
      recognitionRef.current?.stop();
    };
  }, [previewUrl]);

  const applyDraftToForm = (draft: ExtractedVisitDraft, sourceLabel: string) => {
    if (draft.hospitalName) setHospitalName(draft.hospitalName);
    if (draft.visitDate) setVisitDate(draft.visitDate);
    if (draft.department) setDepartment(draft.department);
    if (draft.doctorName) setDoctorName(draft.doctorName);
    if (draft.diagnosis || draft.reasonForConsultation) {
      setDiagnosis(draft.diagnosis ?? draft.reasonForConsultation ?? "");
    }
    if (draft.clinicalNotes) setClinicalNotes(draft.clinicalNotes);

    if (draft.medications.length > 0) {
      setMedications(
        draft.medications.map((m) => ({
          drugName: m.drugName,
          dosage: m.dosage ?? "",
          frequency: [m.frequency, m.duration].filter(Boolean).join(" • ") || "once daily",
        }))
      );
    }
    if (draft.allergies.length > 0) {
      setAllergies(
        draft.allergies.map((a) => ({
          allergen: a.allergen,
          severity: a.severity ?? "moderate",
          reaction: a.reaction ?? "Reported reaction",
        }))
      );
    }
    if (draft.labTests.length > 0) {
      setLabTests(
        draft.labTests.map((l) => ({
          testName: l.testName,
          resultSummary: l.resultSummary ?? "Recorded",
        }))
      );
    }

    setAiDraftMeta({
      source: sourceLabel,
      warnings: draft.warnings,
      uncertainFields: draft.uncertainFields,
    });
    setAiConfirmed(false);
    notify("info", "AI draft populated. Please review, edit, and confirm before saving.");
  };

  // CareVoice handlers
  const startVoice = () => {
    const SpeechCtor = getSpeechConstructor();
    if (!SpeechCtor) {
      setVoiceError("Browser speech recognition is unavailable. Type or paste transcript below.");
      return;
    }
    setVoiceError(null);
    const rec = new SpeechCtor();
    rec.lang = voiceLang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.onresult = (e) => {
      const parts: string[] = [];
      for (let i = 0; i < e.results.length; i++) {
        parts.push(e.results[i][0].transcript);
      }
      setTranscript(parts.join(" "));
    };
    rec.onerror = (e) => {
      setVoiceError(`Microphone / speech recognition error: ${e.error}`);
      setRecording(false);
    };
    rec.onend = () => setRecording(false);
    recognitionRef.current = rec;
    rec.start();
    setRecording(true);
  };

  const stopVoice = () => {
    recognitionRef.current?.stop();
    setRecording(false);
  };

  const transcriptMutation = useMutation({
    mutationFn: () => api.extractTranscript(patient!.id, token!, transcript),
    onSuccess: (res) => {
      applyDraftToForm(res.draft, `CareVoice (${res.model})`);
      setVoiceError(null);
    },
    onError: (err) => {
      setVoiceError(err instanceof ApiError ? err.message : "Transcript extraction failed.");
    },
  });

  // CareScan handlers
  const handleFileSelect = (file: File | null) => {
    setScanError(null);
    if (!file) return;
    if (!ALLOWED_MIME.has(file.type)) {
      setScanError("Unsupported file type. Please upload JPEG, PNG, or WebP.");
      return;
    }
    if (file.size > MAX_FILE_BYTES) {
      setScanError("File exceeds 5 MB maximum limit.");
      return;
    }
    if (previewUrl) URL.revokeObjectURL(previewUrl);
    setSelectedFile(file);
    setPreviewUrl(URL.createObjectURL(file));
  };

  const scanMutation = useMutation({
    mutationFn: () => api.extractPrescription(patient!.id, token!, selectedFile!),
    onSuccess: (res) => {
      applyDraftToForm(res.draft, `CareScan (${res.model})`);
      setScanError(null);
    },
    onError: (err) => {
      setScanError(err instanceof ApiError ? err.message : "Prescription extraction failed.");
    },
  });

  // Final confirmed visit save
  const createMutation = useMutation({
    mutationFn: () =>
      api.createVisit(patient!.id, token!, {
        hospitalName,
        department,
        doctorName,
        visitDate,
        diagnosis,
        clinicalNotes,
        medications: medications.filter((m) => m.drugName.trim()),
        allergies: allergies.filter((a) => a.allergen.trim()),
        labTests: labTests.filter((l) => l.testName.trim()),
      }),
    onSuccess: (res) => {
      setSyncResult(res.geniffySync);
      setErrorMsg(null);
      setAiDraftMeta(null);
      setAiConfirmed(false);
      notify("success", "Confirmed visit saved to PostgreSQL and synced to Geniffy.");
      void queryClient.invalidateQueries({ queryKey: ["visits", patient?.id] });
    },
    onError: (err) => {
      setErrorMsg(err instanceof ApiError ? err.message : "Failed to save visit.");
    },
  });

  const retryMutation = useMutation({
    mutationFn: () => api.retrySync(patient!.id, token!),
    onSuccess: () => {
      setSyncResult((prev) => (prev ? { ...prev, status: "synced", error: null } : prev));
      void queryClient.invalidateQueries({ queryKey: ["visits", patient?.id] });
    },
  });

  const resetConfirmationIfAiDraft = () => {
    if (aiDraftMeta && aiConfirmed) {
      setAiConfirmed(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (createMutation.isPending) return;
    if (aiDraftMeta && !aiConfirmed) {
      setErrorMsg("Please review and check the confirmation box before saving an AI-extracted draft.");
      return;
    }
    if (!diagnosis.trim()) {
      setErrorMsg("Diagnosis / reason for visit is required.");
      return;
    }
    createMutation.mutate();
  };

  return (
    <div className="mx-auto max-w-4xl space-y-6">
      <div>
        <h1 className="text-2xl font-bold">{t("nav.visitNew")}</h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Capture via Manual Entry, CareVoice, or CareScan. AI drafts always require your confirmation before saving.
        </p>
      </div>

      {/* Capture Mode Tabs */}
      <div className="flex flex-wrap gap-2" role="tablist" aria-label="Capture method">
        <Button
          type="button"
          variant={mode === "manual" ? "primary" : "outline"}
          size="sm"
          onClick={() => setMode("manual")}
        >
          <FileText className="h-4 w-4" />
          Manual Entry
        </Button>
        <Button
          type="button"
          variant={mode === "voice" ? "primary" : "outline"}
          size="sm"
          onClick={() => setMode("voice")}
        >
          <Mic className="h-4 w-4" />
          CareVoice (EN / বাংলা)
        </Button>
        <Button
          type="button"
          variant={mode === "scan" ? "primary" : "outline"}
          size="sm"
          onClick={() => setMode("scan")}
        >
          <Camera className="h-4 w-4" />
          CareScan (Prescription / Report)
        </Button>
      </div>

      {/* CareVoice Panel */}
      {mode === "voice" && (
        <Card className="space-y-4 border-teal-200 dark:border-teal-900">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 font-semibold">
              <Mic className="h-4 w-4 text-[#0D9488]" />
              <span>CareVoice — Bilingual Transcript Capture</span>
            </div>
            <div className="flex items-center gap-2">
              <select
                value={voiceLang}
                onChange={(e) => setVoiceLang(e.target.value as "en-IN" | "bn-IN")}
                aria-label="Voice recognition language"
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="en-IN">English (en-IN)</option>
                <option value="bn-IN">Bengali (bn-IN)</option>
              </select>
              {speechSupported && (
                <Button
                  type="button"
                  size="sm"
                  variant={recording ? "danger" : "cta"}
                  onClick={recording ? stopVoice : startVoice}
                >
                  {recording ? <MicOff className="h-3.5 w-3.5" /> : <Mic className="h-3.5 w-3.5" />}
                  <span>{recording ? "Stop Recording" : "Start Recording"}</span>
                </Button>
              )}
            </div>
          </div>

          <DisclaimerBanner>
            Disclosure: Browser speech recognition and transcript structuring may use external AI/speech-processing services. Raw audio is never stored. Use synthetic clinical details only.
          </DisclaimerBanner>

          {!speechSupported && (
            <p className="text-xs text-amber-700 dark:text-amber-300">
              Speech recognition is unavailable in this browser. Type or paste your clinical transcript below.
            </p>
          )}

          <textarea
            rows={3}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Speak or type synthetic clinical notes (e.g., Visited SSKM Hospital on 2026-12-16 for fever, severe Penicillin allergy, prescribed Paracetamol 500 mg twice daily, CBC test done)..."
            className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
          />

          {voiceError && (
            <div className="rounded bg-rose-50 p-2 text-xs text-rose-800 dark:bg-rose-950 dark:text-rose-200">
              {voiceError}
            </div>
          )}

          <div className="flex flex-wrap gap-2">
            <Button
              type="button"
              size="sm"
              disabled={!transcript.trim() || transcriptMutation.isPending}
              onClick={() => transcriptMutation.mutate()}
            >
              <Sparkles className="h-3.5 w-3.5" />
              {transcriptMutation.isPending ? "Extracting Draft..." : "Process Transcript"}
            </Button>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => {
                setTranscript("");
                setVoiceError(null);
              }}
            >
              Clear
            </Button>
          </div>
        </Card>
      )}

      {/* CareScan Panel */}
      {mode === "scan" && (
        <Card className="space-y-4 border-teal-200 dark:border-teal-900">
          <div className="flex items-center gap-2 font-semibold">
            <Camera className="h-4 w-4 text-[#0D9488]" />
            <span>CareScan — Prescription &amp; Report Extraction</span>
          </div>

          <DisclaimerBanner>
            Disclosure: Uploaded images are sent to Google Gemini for temporary structured extraction and are not permanently stored. Use synthetic prescriptions only (JPEG, PNG, WebP up to 5 MB).
          </DisclaimerBanner>

          <div
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              handleFileSelect(e.dataTransfer.files[0] ?? null);
            }}
            className="flex flex-col items-center justify-center gap-3 rounded-xl border-2 border-dashed border-slate-300 p-6 text-center dark:border-slate-700"
          >
            <Upload className="h-6 w-6 text-[#0D9488]" />
            <div className="text-xs text-slate-600 dark:text-slate-400">
              Drag &amp; drop a synthetic prescription image here, or choose a file / camera
            </div>
            <input
              type="file"
              accept="image/jpeg,image/png,image/webp"
              capture="environment"
              aria-label="Upload prescription image"
              onChange={(e) => handleFileSelect(e.target.files?.[0] ?? null)}
              className="text-xs"
            />
          </div>

          {previewUrl && selectedFile && (
            <div className="flex flex-col gap-3 rounded-lg border border-slate-200 p-3 sm:flex-row sm:items-center dark:border-slate-700">
              <img
                src={previewUrl}
                alt="Prescription preview"
                className="h-28 w-40 rounded object-contain bg-white"
              />
              <div className="flex-1 space-y-2 text-xs">
                <div className="font-medium">
                  {selectedFile.name} ({Math.round(selectedFile.size / 1024)} KB)
                </div>
                <div className="flex flex-wrap gap-2">
                  <Button
                    type="button"
                    size="sm"
                    disabled={scanMutation.isPending}
                    onClick={() => scanMutation.mutate()}
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    {scanMutation.isPending ? "Extracting with Gemini..." : "Extract Draft"}
                  </Button>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={() => {
                      if (previewUrl) URL.revokeObjectURL(previewUrl);
                      setPreviewUrl(null);
                      setSelectedFile(null);
                      setScanError(null);
                    }}
                  >
                    Remove Image
                  </Button>
                </div>
              </div>
            </div>
          )}

          {scanError && (
            <div className="rounded bg-rose-50 p-2 text-xs text-rose-800 dark:bg-rose-950 dark:text-rose-200">
              {scanError}
            </div>
          )}
        </Card>
      )}

      {/* AI Draft Banner & Uncertain Fields */}
      {aiDraftMeta && (
        <Card className="space-y-2 border-amber-300 bg-amber-50/70 dark:border-amber-800 dark:bg-amber-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-sm font-semibold text-amber-950 dark:text-amber-100">
              <AlertTriangle className="h-4 w-4 text-[#F97316]" />
              <span>AI-Extracted Draft ({aiDraftMeta.source}) — Unconfirmed</span>
            </div>
            <Badge tone="amber">Not Saved to Geniffy Yet</Badge>
          </div>
          {aiDraftMeta.uncertainFields.length > 0 && (
            <div className="text-xs text-amber-900 dark:text-amber-200">
              Uncertain / Missing fields to verify: {aiDraftMeta.uncertainFields.join(", ")}
            </div>
          )}
          {aiDraftMeta.warnings.length > 0 && (
            <div className="text-xs text-amber-900 dark:text-amber-200">
              Warnings: {aiDraftMeta.warnings.join(" • ")}
            </div>
          )}
        </Card>
      )}

      {syncResult && (
        <Card className="flex flex-wrap items-center justify-between gap-3 border-teal-200 bg-teal-50/70 dark:border-teal-800 dark:bg-teal-950/30">
          <div className="space-y-1 text-sm">
            <div className="flex items-center gap-2 font-semibold">
              <CheckCircle2 className="h-4 w-4 text-[#16A34A]" />
              <span>Visit Saved • Geniffy Status:</span>
              <Badge tone={syncResult.status === "synced" ? "emerald" : "amber"}>
                {syncResult.status}
              </Badge>
            </div>
            {syncResult.sourceId && (
              <div className="text-xs text-slate-600 dark:text-slate-400">
                Source ID: {syncResult.sourceId}
              </div>
            )}
            {syncResult.error && <div className="text-xs text-rose-700">{syncResult.error}</div>}
          </div>
          <div className="flex gap-2">
            {syncResult.status !== "synced" && (
              <Button
                variant="outline"
                size="sm"
                onClick={() => retryMutation.mutate()}
                disabled={retryMutation.isPending}
              >
                <RefreshCw className="h-3.5 w-3.5" />
                {t("common.retry")}
              </Button>
            )}
            <Button size="sm" onClick={() => navigate("/timeline")}>
              View Timeline
            </Button>
          </div>
        </Card>
      )}

      {/* Unified Editable Clinical Form */}
      <form
        onSubmit={handleSubmit}
        onChange={(e) => {
          if (e.target instanceof HTMLInputElement && e.target.type === "checkbox") {
            return;
          }
          resetConfirmationIfAiDraft();
        }}
        className="space-y-5"
      >
        <Card className="grid gap-4 sm:grid-cols-2">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Hospital
            </label>
            <select
              value={hospitalName}
              onChange={(e) => setHospitalName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            >
              {/* Include AI-extracted hospital that may not be in the preset list */}
              {!PRESET_HOSPITALS.includes(hospitalName) && (
                <option key={hospitalName} value={hospitalName}>
                  {hospitalName}
                </option>
              )}
              {PRESET_HOSPITALS.map((h) => (
                <option key={h} value={h}>
                  {h}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Visit Date
            </label>
            <input
              type="date"
              value={visitDate}
              onChange={(e) => setVisitDate(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Department
            </label>
            <input
              value={department}
              onChange={(e) => setDepartment(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Doctor (Synthetic)
            </label>
            <input
              value={doctorName}
              onChange={(e) => setDoctorName(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Diagnosis / Reason for Visit *
            </label>
            <input
              value={diagnosis}
              onChange={(e) => setDiagnosis(e.target.value)}
              placeholder="e.g., Acute upper respiratory infection"
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-slate-700 dark:text-slate-300">
              Clinical Notes
            </label>
            <textarea
              rows={2}
              value={clinicalNotes}
              onChange={(e) => setClinicalNotes(e.target.value)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
            />
          </div>
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Medications</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setMedications([...medications, { drugName: "", dosage: "", frequency: "once daily" }])
              }
            >
              <Plus className="h-3.5 w-3.5" /> Add Medication
            </Button>
          </div>
          {medications.map((m, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-4">
              <input
                placeholder="Drug name"
                value={m.drugName}
                onChange={(e) => {
                  const next = [...medications];
                  next[i].drugName = e.target.value;
                  setMedications(next);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                placeholder="Dosage (e.g. 500 mg)"
                value={m.dosage}
                onChange={(e) => {
                  const next = [...medications];
                  next[i].dosage = e.target.value;
                  setMedications(next);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                placeholder="Frequency"
                value={m.frequency}
                onChange={(e) => {
                  const next = [...medications];
                  next[i].frequency = e.target.value;
                  setMedications(next);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setMedications(medications.filter((_, idx) => idx !== i))}
              >
                <Trash2 className="h-4 w-4 text-rose-600" />
              </Button>
            </div>
          ))}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Allergies</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() =>
                setAllergies([...allergies, { allergen: "", severity: "severe", reaction: "" }])
              }
            >
              <Plus className="h-3.5 w-3.5" /> Add Allergy
            </Button>
          </div>
          {allergies.map((a, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-4">
              <input
                placeholder="Allergen (e.g. Penicillin)"
                value={a.allergen}
                onChange={(e) => {
                  const next = [...allergies];
                  next[i].allergen = e.target.value;
                  setAllergies(next);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <select
                value={a.severity}
                onChange={(e) => {
                  const next = [...allergies];
                  next[i].severity = e.target.value as "mild" | "moderate" | "severe";
                  setAllergies(next);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              >
                <option value="mild">mild</option>
                <option value="moderate">moderate</option>
                <option value="severe">severe</option>
              </select>
              <input
                placeholder="Reaction (e.g. Anaphylaxis)"
                value={a.reaction}
                onChange={(e) => {
                  const next = [...allergies];
                  next[i].reaction = e.target.value;
                  setAllergies(next);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setAllergies(allergies.filter((_, idx) => idx !== i))}
              >
                <Trash2 className="h-4 w-4 text-rose-600" />
              </Button>
            </div>
          ))}
        </Card>

        <Card className="space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Medical Tests</h2>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={() => setLabTests([...labTests, { testName: "", resultSummary: "" }])}
            >
              <Plus className="h-3.5 w-3.5" /> Add Test
            </Button>
          </div>
          {labTests.map((l, i) => (
            <div key={i} className="grid gap-2 sm:grid-cols-3">
              <input
                placeholder="Test name (e.g. CBC)"
                value={l.testName}
                onChange={(e) => {
                  const next = [...labTests];
                  next[i].testName = e.target.value;
                  setLabTests(next);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <input
                placeholder="Result summary"
                value={l.resultSummary}
                onChange={(e) => {
                  const next = [...labTests];
                  next[i].resultSummary = e.target.value;
                  setLabTests(next);
                }}
                className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm dark:border-slate-700 dark:bg-slate-800"
              />
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setLabTests(labTests.filter((_, idx) => idx !== i))}
              >
                <Trash2 className="h-4 w-4 text-rose-600" />
              </Button>
            </div>
          ))}
        </Card>

        {aiDraftMeta && (
          <label className="flex items-start gap-2.5 rounded-lg border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-100">
            <input
              type="checkbox"
              checked={aiConfirmed}
              onChange={(e) => setAiConfirmed(e.target.checked)}
              className="mt-0.5"
            />
            <span>
              I have reviewed and edited the AI-extracted draft and confirm these clinical details
              are accurate to save to PostgreSQL and Geniffy memory.
            </span>
          </label>
        )}

        {errorMsg && (
          <div className="rounded-lg border border-rose-200 bg-rose-50 px-4 py-2 text-xs text-rose-800 dark:border-rose-800 dark:bg-rose-950 dark:text-rose-200">
            {errorMsg}
          </div>
        )}

        <Button
          type="submit"
          variant="cta"
          disabled={createMutation.isPending || (Boolean(aiDraftMeta) && !aiConfirmed)}
        >
          {createMutation.isPending ? "Saving & Syncing to Geniffy..." : t("common.save")}
        </Button>
      </form>
    </div>
  );
}
