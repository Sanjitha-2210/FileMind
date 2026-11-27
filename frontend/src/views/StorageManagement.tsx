import React from "react";
import { HardDrive, PieChart, FileText, FileWarning, Sparkles } from "lucide-react";

export const StorageManagement: React.FC = () => {
  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 select-none">
      {/* Top Banner */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-100 text-primary-700 text-xs font-semibold border border-primary-200 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-primary-600" />
            <span>Disk Space & Treemap Analytics</span>
          </div>
          <h2 className="text-xl font-bold text-text-main">Storage Management</h2>
          <p className="text-xs text-text-muted mt-1 leading-relaxed max-w-xl">
            Interactive breakdown of volume utilization, folder footprints, and large file threshold tracking.
          </p>
        </div>

        <span className="text-[10px] font-mono font-semibold bg-surface-200 text-text-muted px-2.5 py-1 rounded-md border border-surface-300 uppercase">
          MOCKUP INTERFACE
        </span>
      </div>

      {/* Drive Capacity Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="bg-surface-50 border border-surface-300 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-primary-600" />
              <div>
                <h4 className="text-xs font-bold text-text-main">Local Disk (C:)</h4>
                <p className="text-[11px] text-text-muted">System & Applications</p>
              </div>
            </div>
            <span className="text-xs font-semibold text-text-main">185 GB / 512 GB</span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-surface-200 overflow-hidden">
            <div className="h-full bg-primary-600 rounded-full w-[36%]" />
          </div>
          <div className="flex justify-between text-[11px] text-text-muted mt-2">
            <span>36% in use</span>
            <span>327 GB Free</span>
          </div>
        </div>

        <div className="bg-surface-50 border border-surface-300 rounded-xl p-5 shadow-xs">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-2">
              <HardDrive className="w-5 h-5 text-accent-600" />
              <div>
                <h4 className="text-xs font-bold text-text-main">Secondary Storage (D:)</h4>
                <p className="text-[11px] text-text-muted">Data & Backups</p>
              </div>
            </div>
            <span className="text-xs font-semibold text-text-main">410 GB / 1024 GB</span>
          </div>

          <div className="w-full h-2.5 rounded-full bg-surface-200 overflow-hidden">
            <div className="h-full bg-accent-500 rounded-full w-[40%]" />
          </div>
          <div className="flex justify-between text-[11px] text-text-muted mt-2">
            <span>40% in use</span>
            <span>614 GB Free</span>
          </div>
        </div>
      </div>

      {/* Visual Treemap Placeholder */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-surface-200">
          <div>
            <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
              <PieChart className="w-4 h-4 text-primary-600" />
              <span>Hierarchical Folder Footprint (Visual Treemap Model)</span>
            </h4>
            <p className="text-xs text-text-muted">High-density proportion view of folder sizes</p>
          </div>
          <span className="text-[10px] font-mono bg-surface-200 text-text-muted px-2 py-0.5 rounded border border-surface-300">
            PREVIEW
          </span>
        </div>

        <div className="grid grid-cols-12 gap-2 h-48 text-white text-xs font-semibold">
          <div className="col-span-6 bg-primary-700 rounded-xl p-3 flex flex-col justify-between shadow-xs">
            <span>Documents & Work (48.5 GB)</span>
            <span className="text-[10px] text-primary-200">45% of inspected</span>
          </div>
          <div className="col-span-4 bg-accent-600 rounded-xl p-3 flex flex-col justify-between shadow-xs">
            <span>Videos & Media (28.2 GB)</span>
            <span className="text-[10px] text-accent-100">26%</span>
          </div>
          <div className="col-span-2 flex flex-col gap-2">
            <div className="flex-1 bg-emerald-700 rounded-xl p-2 flex flex-col justify-between text-[11px]">
              <span>Archives (12 GB)</span>
            </div>
            <div className="flex-1 bg-stone-600 rounded-xl p-2 flex flex-col justify-between text-[11px]">
              <span>Code (6 GB)</span>
            </div>
          </div>
        </div>
      </div>

      {/* Largest Files Table */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-surface-200">
          <div>
            <h4 className="text-sm font-bold text-text-main flex items-center gap-2">
              <FileWarning className="w-4 h-4 text-accent-600" />
              <span>Largest Detected Files (&gt;100 MB)</span>
            </h4>
            <p className="text-xs text-text-muted">Candidates for review or archival</p>
          </div>
        </div>

        <div className="divide-y divide-surface-200 text-xs">
          {[
            { name: "virtual_machine_win11.vdi", size: "18.4 GB", path: "C:/Users/VirtualMachines", type: "Virtual Disk" },
            { name: "raw_footage_conference_2026.mp4", size: "4.8 GB", path: "C:/Users/Media/Raw", type: "Video" },
            { name: "quarterly_database_dump.sql.gz", size: "1.2 GB", path: "C:/Users/Backups", type: "Database" },
            { name: "model_weights_llama_1b.bin", size: "950 MB", path: "C:/Users/Models", type: "Weights" },
          ].map((item, idx) => (
            <div key={idx} className="py-2.5 flex items-center justify-between hover:bg-surface-100 px-2 rounded-lg transition-colors">
              <div className="flex items-center gap-3">
                <FileText className="w-4 h-4 text-primary-600 shrink-0" />
                <div>
                  <p className="font-semibold text-text-main">{item.name}</p>
                  <p className="text-[11px] text-text-muted font-mono">{item.path}</p>
                </div>
              </div>
              <div className="text-right">
                <span className="font-mono font-bold text-text-main">{item.size}</span>
                <span className="block text-[10px] text-text-muted uppercase">{item.type}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
