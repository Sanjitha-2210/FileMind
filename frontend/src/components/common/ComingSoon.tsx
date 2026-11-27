import React from "react";
import { Sparkles, ArrowRight, Shield } from "lucide-react";

interface ComingSoonProps {
  moduleName: string;
  description: string;
  plannedModuleNumber: number;
}

export const ComingSoon: React.FC<ComingSoonProps> = ({
  moduleName,
  description,
  plannedModuleNumber,
}) => {
  return (
    <div className="p-8 max-w-4xl mx-auto flex flex-col items-center text-center justify-center min-h-[60vh]">
      <div className="w-14 h-14 rounded-2xl bg-accent-50 border border-accent-200 flex items-center justify-center text-accent-600 mb-6 shadow-sm">
        <Sparkles className="w-7 h-7" />
      </div>

      <span className="inline-block text-xs uppercase tracking-wider font-semibold px-2.5 py-1 rounded-full bg-primary-50 text-primary-700 border border-primary-200 mb-3">
        Module {String(plannedModuleNumber).padStart(2, "0")} Planned
      </span>

      <h3 className="text-2xl font-bold text-neutral-900 mb-2">{moduleName}</h3>
      <p className="text-neutral-600 max-w-lg mb-8 leading-relaxed text-sm">
        {description}
      </p>

      <div className="bg-surface-50 border border-surface-300 rounded-xl p-5 max-w-md w-full text-left shadow-sm">
        <div className="flex items-center gap-2 text-xs font-semibold text-neutral-900 mb-2">
          <Shield className="w-4 h-4 text-primary-600" />
          <span>Architectural Guarantee</span>
        </div>
        <p className="text-xs text-neutral-500 leading-normal">
          This capability will operate strictly locally on explicit user-selected folders with pre-execution safety confirmations. No unannounced scans or automatic file alterations will ever occur.
        </p>
      </div>

      <div className="mt-8 flex items-center gap-2 text-xs text-neutral-400">
        <span>Foundation phase active</span>
        <ArrowRight className="w-3 h-3" />
        <span className="text-neutral-600 font-medium">Ready for execution in upcoming sprint</span>
      </div>
    </div>
  );
};
