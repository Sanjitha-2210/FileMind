import React from "react";
import { Copy, Sparkles, FileText, ShieldCheck } from "lucide-react";

interface DuplicateGroup {
  hash: string;
  size: string;
  potentialSavings: string;
  files: {
    name: string;
    path: string;
    modified: string;
    isOriginal: boolean;
  }[];
}

const SAMPLE_DUPLICATES: DuplicateGroup[] = [
  {
    hash: "a4f891b2c4e5...",
    size: "48.2 MB",
    potentialSavings: "48.2 MB",
    files: [
      { name: "Product_Demo_Video_Final.mp4", path: "C:/Users/Videos", modified: "2026-11-15 10:20", isOriginal: true },
      { name: "Product_Demo_Video_Copy(1).mp4", path: "C:/Users/Downloads", modified: "2026-11-20 16:45", isOriginal: false },
    ],
  },
  {
    hash: "e7d1059bc2a1...",
    size: "14.5 MB",
    potentialSavings: "29.0 MB",
    files: [
      { name: "Presentation_Q3_Financials.pdf", path: "C:/Users/Documents/Presentations", modified: "2026-10-30 09:15", isOriginal: true },
      { name: "Presentation_Q3_Financials.pdf", path: "C:/Users/Desktop", modified: "2026-11-02 11:00", isOriginal: false },
      { name: "Presentation_Q3_Financials_backup.pdf", path: "C:/Users/Documents/Archive", modified: "2026-11-05 14:10", isOriginal: false },
    ],
  },
];

export const DuplicateFinder: React.FC = () => {
  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 select-none">
      {/* Banner */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-100 text-primary-700 text-xs font-semibold border border-primary-200 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-primary-600" />
            <span>SHA-256 Byte Verification</span>
          </div>
          <h2 className="text-xl font-bold text-text-main">Duplicate & Redundant Finder</h2>
          <p className="text-xs text-text-muted mt-1 leading-relaxed max-w-xl">
            Detect byte-identical copies using progressive hashing. Review comparison cards side-by-side with zero automatic deletion.
          </p>
        </div>

        <div className="bg-primary-50 border border-primary-200 rounded-xl p-3 text-right">
          <span className="text-[10px] text-text-muted uppercase font-semibold block">Potential Space Recovery</span>
          <span className="text-lg font-bold text-primary-700">77.2 MB</span>
        </div>
      </div>

      {/* Duplicate Groups */}
      <div className="space-y-4">
        <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">
          Detected Duplicate Clusters (Mockup Demonstration)
        </h3>

        {SAMPLE_DUPLICATES.map((group, idx) => (
          <div key={idx} className="bg-surface-50 border border-surface-300 rounded-2xl p-5 shadow-xs space-y-3">
            <div className="flex items-center justify-between border-b border-surface-200 pb-2.5">
              <div className="flex items-center gap-2">
                <Copy className="w-4 h-4 text-primary-600" />
                <span className="text-xs font-bold text-text-main">Duplicate Set #{idx + 1}</span>
                <span className="text-[10px] font-mono text-text-muted">Hash: {group.hash}</span>
              </div>
              <div className="text-xs text-text-muted">
                <span>File size: </span>
                <span className="font-semibold text-text-main">{group.size}</span>
                <span className="mx-2">•</span>
                <span className="text-accent-700 font-semibold">Saves {group.potentialSavings}</span>
              </div>
            </div>

            {/* List of identical files */}
            <div className="space-y-2">
              {group.files.map((file, fileIdx) => (
                <div
                  key={fileIdx}
                  className={`p-3 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs ${
                    file.isOriginal
                      ? "bg-primary-50/50 border-primary-200"
                      : "bg-surface-100 border-surface-200"
                  }`}
                >
                  <div className="flex items-center gap-3">
                    <FileText className={`w-4 h-4 ${file.isOriginal ? "text-primary-600" : "text-text-muted"}`} />
                    <div>
                      <span className="font-semibold text-text-main">{file.name}</span>
                      <p className="text-[11px] font-mono text-text-muted">{file.path}</p>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span className="text-[11px] text-text-muted">{file.modified}</span>
                    {file.isOriginal ? (
                      <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded bg-primary-100 text-primary-800 border border-primary-200">
                        Preserve (Original)
                      </span>
                    ) : (
                      <span className="text-[10px] uppercase font-semibold px-2 py-0.5 rounded bg-surface-200 text-text-muted border border-surface-300">
                        Redundant Copy
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        ))}
      </div>

      <div className="p-4 bg-accent-50/70 border border-accent-200 rounded-xl text-xs text-text-main flex items-center justify-between">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 text-primary-600 shrink-0" />
          <span>Duplicate resolution requires explicit individual or batch approval before any file is moved to Trash.</span>
        </div>
      </div>
    </div>
  );
};
