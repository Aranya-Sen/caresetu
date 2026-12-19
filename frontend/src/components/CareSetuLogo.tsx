import { cn } from "@/lib/utils";

interface CareSetuLogoProps {
  compact?: boolean;
  subtitle?: string;
  className?: string;
}

export function CareSetuLogo({ compact = false, subtitle, className }: CareSetuLogoProps) {
  return (
    <div className={cn("inline-flex items-center gap-2.5", className)}>
      <svg
        width="34"
        height="34"
        viewBox="0 0 40 40"
        fill="none"
        aria-hidden="true"
        className="shrink-0"
      >
        <rect width="40" height="40" rx="10" fill="#0D9488" />
        <path
          d="M9 22.5C9 18.358 13.925 15 20 15C26.075 15 31 18.358 31 22.5"
          stroke="white"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M20 19.5V27.5M16 23.5H24"
          stroke="white"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <circle cx="9" cy="24.5" r="2.2" fill="#F97360" />
        <circle cx="31" cy="24.5" r="2.2" fill="#F97360" />
      </svg>
      {!compact && (
        <div className="min-w-0 leading-tight">
          <div className="font-heading text-base font-bold tracking-tight text-slate-900 dark:text-white">
            Care<span className="text-[#0D9488]">Setu</span>
          </div>
          {subtitle && (
            <div className="truncate text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {subtitle}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

