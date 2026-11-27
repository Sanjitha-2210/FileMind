import React, { useState } from "react";
import {
  FileText,
  FileImage,
  FileVideo,
  FileAudio,
  FileArchive,
  FileCode,
  Layers,
  Sparkles,
  CheckCircle,
  Eye,
  SlidersHorizontal,
} from "lucide-react";

interface CategoryCardProps {
  name: string;
  count: number;
  size: string;
  icon: React.ComponentType<{ className?: string }>;
  color: string;
}

const CategoryCard: React.FC<CategoryCardProps> = ({ name, count, size, icon: Icon, color }) => (
  <div className="bg-surface-50 border border-surface-300 rounded-xl p-4 shadow-xs flex items-center justify-between hover:border-primary-400 transition-colors">
    <div className="flex items-center gap-3">
      <div className={`w-10 h-10 rounded-xl ${color} flex items-center justify-center text-white shrink-0 shadow-xs`}>
        <Icon className="w-5 h-5" />
      </div>
      <div>
        <h4 className="text-xs font-bold text-text-main">{name}</h4>
        <p className="text-[11px] text-text-muted">{count} items detected</p>
      </div>
    </div>
    <span className="text-xs font-mono font-semibold text-text-main bg-surface-100 px-2 py-1 rounded border border-surface-200">
      {size}
    </span>
  </div>
);

export const FileOrganization: React.FC = () => {
  const [selectedPlanTab, setSelectedPlanTab] = useState<"preview" | "rules">("preview");

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 select-none">
      {/* Header Banner */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-100 text-primary-700 text-xs font-semibold border border-primary-200 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-primary-600" />
            <span>Intelligent Rule-Based Layout</span>
          </div>
          <h2 className="text-xl font-bold text-text-main">File Organization Engine</h2>
          <p className="text-xs text-text-muted mt-1 leading-relaxed max-w-xl">
            Preview simulated categorization plans before executing. FileMind will never touch, rename, or reorganize your files without explicit dry-run verification.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={() => setSelectedPlanTab("preview")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              selectedPlanTab === "preview"
                ? "bg-primary-600 text-white shadow-xs"
                : "bg-surface-100 text-text-main border border-surface-300 hover:bg-surface-200"
            }`}
          >
            Dry-Run Layout Preview
          </button>
          <button
            onClick={() => setSelectedPlanTab("rules")}
            className={`px-3 py-1.5 rounded-lg text-xs font-semibold cursor-pointer transition-colors ${
              selectedPlanTab === "rules"
                ? "bg-primary-600 text-white shadow-xs"
                : "bg-surface-100 text-text-main border border-surface-300 hover:bg-surface-200"
            }`}
          >
            Organization Rules
          </button>
        </div>
      </div>

      {/* 7 Recognized Categories Grid */}
      <div>
        <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted mb-3">
          Categorization Targets (Sample Profile)
        </h3>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <CategoryCard name="Documents" count={128} size="420 MB" icon={FileText} color="bg-primary-600" />
          <CategoryCard name="Images" count={450} size="1.8 GB" icon={FileImage} color="bg-emerald-600" />
          <CategoryCard name="Videos" count={18} size="4.2 GB" icon={FileVideo} color="bg-amber-600" />
          <CategoryCard name="Audio" count={32} size="310 MB" icon={FileAudio} color="bg-purple-600" />
          <CategoryCard name="Archives" count={14} size="850 MB" icon={FileArchive} color="bg-stone-600" />
          <CategoryCard name="Development" count={89} size="145 MB" icon={FileCode} color="bg-primary-800" />
          <CategoryCard name="Others" count={22} size="95 MB" icon={Layers} color="bg-surface-400" />
        </div>
      </div>

      {/* Dry Run Preview Visualization */}
      {selectedPlanTab === "preview" ? (
        <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-surface-200">
            <div>
              <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
                <Eye className="w-4 h-4 text-primary-600" />
                <span>Simulated Before vs After Reorganization Layout</span>
              </h4>
              <p className="text-xs text-text-muted">Target Directory: C:\Users\Downloads (Illustrative Blueprint)</p>
            </div>
            <span className="text-[10px] font-mono bg-accent-100 text-accent-700 px-2.5 py-1 rounded-md font-semibold border border-accent-200">
              SIMULATED DRY-RUN
            </span>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 pt-2">
            {/* Current State (Before) */}
            <div className="p-4 rounded-xl border border-surface-300 bg-surface-100/60">
              <span className="text-xs font-bold text-text-main flex items-center gap-1.5 mb-3 text-red-700">
                <span className="w-2 h-2 rounded-full bg-red-500" />
                Current Unorganized State
              </span>
              <div className="space-y-1.5 font-mono text-[11px] text-text-muted bg-surface-50 p-3 rounded-lg border border-surface-200">
                <p>📄 invoice_oct_2026.pdf</p>
                <p>🖼️ screenshot_20261120.png</p>
                <p>📦 release_v1.0.zip</p>
                <p>📄 contract_signed_final.pdf</p>
                <p>🎥 screen_recording_demo.mp4</p>
                <p>💻 index.tsx</p>
              </div>
            </div>

            {/* Proposed State (After) */}
            <div className="p-4 rounded-xl border border-primary-200 bg-primary-50/30">
              <span className="text-xs font-bold text-primary-800 flex items-center gap-1.5 mb-3">
                <span className="w-2 h-2 rounded-full bg-primary-600" />
                Proposed Clean Structure (Rule: By Extension & Year)
              </span>
              <div className="space-y-1.5 font-mono text-[11px] text-text-main bg-surface-50 p-3 rounded-lg border border-primary-200">
                <p className="font-semibold text-primary-700">📁 Documents/2026/</p>
                <p className="pl-4 text-text-muted">↳ invoice_oct_2026.pdf</p>
                <p className="pl-4 text-text-muted">↳ contract_signed_final.pdf</p>
                <p className="font-semibold text-primary-700">📁 Images/</p>
                <p className="pl-4 text-text-muted">↳ screenshot_20261120.png</p>
                <p className="font-semibold text-primary-700">📁 Archives/</p>
                <p className="pl-4 text-text-muted">↳ release_v1.0.zip</p>
              </div>
            </div>
          </div>

          <div className="p-4 bg-accent-50/60 border border-accent-200 rounded-xl flex items-center justify-between text-xs text-text-main">
            <div className="flex items-center gap-2">
              <CheckCircle className="w-4 h-4 text-primary-600 shrink-0" />
              <span>Full user confirmation and rollback journal will be required before applying any plan in Module 03.</span>
            </div>
          </div>
        </div>
      ) : (
        <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs space-y-4">
          <div className="flex items-center justify-between pb-3 border-b border-surface-200">
            <div>
              <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
                <SlidersHorizontal className="w-4 h-4 text-primary-600" />
                <span>Configured Organization Rules</span>
              </h4>
              <p className="text-xs text-text-muted">Rules governing file distribution</p>
            </div>
          </div>

          <div className="space-y-2">
            {[
              { rule: "Group PDF, DOCX, XLSX into 'Documents' with subfolders by Year", active: true },
              { rule: "Group PNG, JPG, WEBP into 'Images' with subfolders by Camera/Month", active: true },
              { rule: "Group MP4, MKV into 'Videos'", active: true },
              { rule: "Flag 0-byte corrupt files and orphaned shortcuts", active: true },
            ].map((item, idx) => (
              <div key={idx} className="flex items-center justify-between p-3 rounded-xl bg-surface-100 border border-surface-200 text-xs">
                <span className="font-medium text-text-main">{item.rule}</span>
                <span className="text-[10px] uppercase font-semibold bg-primary-100 text-primary-700 px-2 py-0.5 rounded border border-primary-200">
                  Default Rule
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
