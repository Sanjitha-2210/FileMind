import React, { useState } from "react";
import { Search, CheckCircle2, Sparkles } from "lucide-react";

interface ActivityItem {
  id: string;
  category: "Folder Scan" | "Plan Created" | "Duplicate Check" | "Integrity Scan";
  title: string;
  target: string;
  timestamp: string;
  status: "Completed" | "Simulated";
}

const SAMPLE_ACTIVITIES: ActivityItem[] = [
  {
    id: "1",
    category: "Folder Scan",
    title: "Read-only metadata inspection",
    target: "C:/Users/Documents",
    timestamp: "Today at 18:42",
    status: "Completed",
  },
  {
    id: "2",
    category: "Plan Created",
    title: "Dry-run reorganization plan generated",
    target: "C:/Users/Downloads",
    timestamp: "Today at 17:15",
    status: "Simulated",
  },
  {
    id: "3",
    category: "Duplicate Check",
    title: "SHA-256 duplicate clustering test",
    target: "C:/Users/Videos",
    timestamp: "Yesterday at 15:30",
    status: "Completed",
  },
];

export const ActivityHistory: React.FC = () => {
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState("all");

  const filtered = SAMPLE_ACTIVITIES.filter((item) => {
    const matchSearch =
      item.title.toLowerCase().includes(search.toLowerCase()) ||
      item.target.toLowerCase().includes(search.toLowerCase());
    const matchFilter = filter === "all" || item.category === filter;
    return matchSearch && matchFilter;
  });

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 select-none">
      {/* Banner */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
        <div>
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-100 text-primary-700 text-xs font-semibold border border-primary-200 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-primary-600" />
            <span>Audit Trail & Rollback Log</span>
          </div>
          <h2 className="text-xl font-bold text-text-main">Activity History</h2>
          <p className="text-xs text-text-muted mt-1 leading-relaxed max-w-xl">
            Chronological audit record of all folder scans, simulated plans, and user-approved actions with reversible rollback checkpoints.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="text-xs bg-surface-100 border border-surface-300 rounded-lg px-2.5 py-1.5 text-text-main focus:outline-none"
          >
            <option value="all">All Categories</option>
            <option value="Folder Scan">Folder Scan</option>
            <option value="Plan Created">Plan Created</option>
            <option value="Duplicate Check">Duplicate Check</option>
          </select>
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-2.5" />
            <input
              type="text"
              placeholder="Search history..."
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 pr-3 py-1.5 text-xs bg-surface-100 border border-surface-300 rounded-lg text-text-main placeholder-text-muted focus:outline-none focus:border-primary-500 w-48"
            />
          </div>
        </div>
      </div>

      {/* Timeline List */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-surface-200">
          <h3 className="text-xs font-bold uppercase tracking-wider text-text-muted">
            Logged Operations ({filtered.length})
          </h3>
          <span className="text-[10px] text-primary-700 font-semibold bg-primary-50 px-2 py-0.5 rounded border border-primary-200">
            AUDIT JOURNAL ACTIVE
          </span>
        </div>

        <div className="space-y-3">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="p-3.5 rounded-xl border border-surface-200 bg-surface-100/60 hover:bg-surface-100 transition-colors flex items-center justify-between gap-4 text-xs"
            >
              <div className="flex items-center gap-3">
                <div className="w-8 h-8 rounded-lg bg-primary-100 text-primary-700 flex items-center justify-center shrink-0">
                  <CheckCircle2 className="w-4 h-4" />
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="font-bold text-text-main">{item.title}</span>
                    <span className="text-[10px] uppercase font-semibold px-1.5 py-0.2 rounded bg-surface-200 text-text-muted">
                      {item.category}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-text-muted mt-0.5">{item.target}</p>
                </div>
              </div>

              <div className="text-right shrink-0">
                <span className="text-[11px] text-text-muted block">{item.timestamp}</span>
                <span className="text-[10px] font-semibold text-primary-700">{item.status}</span>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
