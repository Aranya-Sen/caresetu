import { ArrowLeft, Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { CareSetuLogo } from "@/components/CareSetuLogo";
import { Card } from "@/components/ui";

export function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-[var(--cs-bg)] p-4 text-[var(--cs-text)]">
      <div className="mb-6">
        <CareSetuLogo subtitle="Your History. Every Hospital. Better Care." />
      </div>
      <Card className="w-full max-w-md space-y-4 p-7 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-teal-50 text-[#0D9488] dark:bg-teal-950/50">
          <Compass className="h-6 w-6" />
        </div>
        <div className="space-y-1">
          <p className="text-xs font-semibold tracking-wider text-[#0D9488] uppercase tabular-nums">
            404
          </p>
          <h1 className="font-heading text-xl font-bold">Page not found</h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            The page you requested does not exist or may have been moved.
          </p>
        </div>
        <Link
          to="/"
          className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#0D9488] px-4 py-2 text-sm font-medium text-white transition-all hover:bg-[#115E59] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0D9488]"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to CareSetu
        </Link>
      </Card>
    </div>
  );
}

