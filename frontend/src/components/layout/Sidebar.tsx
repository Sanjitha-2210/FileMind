import React from "react";
import { NavigationTab } from "../../types/navigation";
import {
  LayoutDashboard,
  FolderTree,
  HardDrive,
  Copy,
  Search,
  Activity,
  Bot,
  History,
  Settings,
  ShieldCheck,
} from "lucide-react";

interface SidebarProps {
  currentTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
}

interface NavItem {
  id: NavigationTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  isReady?: boolean;
}

const navItems: NavItem[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard, isReady: true },
  { id: "file-organization", label: "File Organization", icon: FolderTree },
  { id: "storage-management", label: "Storage Management", icon: HardDrive },
  { id: "duplicate-finder", label: "Duplicate Finder", icon: Copy },
  { id: "smart-search", label: "Smart Search", icon: Search },
  { id: "file-health", label: "File Health", icon: Activity },
  { id: "ai-assistant", label: "AI Assistant", icon: Bot },
  { id: "activity-history", label: "Activity History", icon: History },
  { id: "settings", label: "Settings", icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({ currentTab, onSelectTab }) => {
  return (
    <aside className="w-64 bg-surface-50 border-r border-surface-300 flex flex-col justify-between select-none">
      <div>
        {/* Brand Header */}
        <div className="p-5 border-b border-surface-200 flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-primary-600 flex items-center justify-center text-white font-bold shadow-sm">
            FM
          </div>
          <div>
            <h1 className="text-base font-semibold text-neutral-900 leading-tight">FileMind</h1>
            <p className="text-xs text-neutral-500 font-normal">Local File Manager</p>
          </div>
        </div>

        {/* Navigation List */}
        <nav className="p-3 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                className={`w-full flex items-center justify-between px-3 py-2 rounded-lg text-sm font-medium transition-colors ${
                  isActive
                    ? "bg-primary-50 text-primary-700 shadow-sm"
                    : "text-neutral-600 hover:bg-surface-200 hover:text-neutral-900"
                }`}
              >
                <div className="flex items-center gap-3">
                  <Icon
                    className={`w-4 h-4 ${
                      isActive ? "text-primary-600" : "text-neutral-500"
                    }`}
                  />
                  <span>{item.label}</span>
                </div>
                {!item.isReady && (
                  <span className="text-[10px] uppercase font-semibold tracking-wider px-1.5 py-0.5 rounded bg-surface-200 text-neutral-500 border border-surface-300">
                    Soon
                  </span>
                )}
              </button>
            );
          })}
        </nav>
      </div>

      {/* Safety Badge / Footer */}
      <div className="p-4 border-t border-surface-200 bg-surface-100">
        <div className="flex items-center gap-2 text-xs text-neutral-600">
          <ShieldCheck className="w-4 h-4 text-primary-600 shrink-0" />
          <span className="leading-tight font-medium">100% Local-First & Read-Only</span>
        </div>
        <p className="text-[11px] text-neutral-500 mt-1">
          No cloud uploads. User-selected folders only.
        </p>
      </div>
    </aside>
  );
};
