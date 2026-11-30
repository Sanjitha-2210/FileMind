import React from "react";
import { NavigationTab } from "../../types/navigation";
import {
  LayoutDashboard,
  FolderTree,
  FolderSearch,
  HardDrive,
  Copy,
  Search,
  Activity,
  Bot,
  Boxes,
  AppWindow,
  History,
  Settings,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
} from "lucide-react";

interface SidebarProps {
  currentTab: NavigationTab;
  onSelectTab: (tab: NavigationTab) => void;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
}

interface NavItem {
  id: NavigationTab;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
}

const navItems: NavItem[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "project-intelligence", label: "Project Intelligence", icon: Boxes },
  { id: "installed-apps", label: "Installed Apps", icon: AppWindow },
  { id: "file-explorer", label: "File Explorer", icon: FolderSearch },
  { id: "file-organization", label: "File Organization", icon: FolderTree },
  { id: "storage-management", label: "Storage Management", icon: HardDrive },
  { id: "duplicate-finder", label: "Duplicate Finder", icon: Copy },
  { id: "smart-search", label: "Smart Search", icon: Search },
  { id: "file-health", label: "File Health", icon: Activity },
  { id: "ai-assistant", label: "AI Assistant", icon: Bot },
  { id: "activity-history", label: "Activity History", icon: History },
  { id: "settings", label: "Settings", icon: Settings },
];

export const Sidebar: React.FC<SidebarProps> = ({
  currentTab,
  onSelectTab,
  isCollapsed,
  onToggleCollapse,
}) => {
  return (
    <aside
      className={`${
        isCollapsed ? "w-18" : "w-64"
      } bg-surface-50 border-r border-surface-300 flex flex-col justify-between select-none transition-all duration-200 shrink-0 h-full`}
    >
      <div>
        {/* Brand Header */}
        <div className="p-4 border-b border-surface-200 flex items-center justify-between">
          <div className="flex items-center gap-3 overflow-hidden">
            <div className="w-9 h-9 rounded-xl bg-primary-600 flex items-center justify-center text-white font-bold text-sm shadow-sm shrink-0">
              FM
            </div>
            {!isCollapsed && (
              <div className="truncate">
                <h1 className="text-sm font-bold text-text-main leading-tight tracking-tight">FileMind</h1>
                <p className="text-[11px] text-text-muted font-normal">Local File Manager</p>
              </div>
            )}
          </div>
          <button
            onClick={onToggleCollapse}
            title={isCollapsed ? "Expand sidebar" : "Collapse sidebar"}
            className="p-1 rounded-lg text-text-muted hover:text-text-main hover:bg-surface-200 transition-colors"
          >
            {isCollapsed ? <ChevronRight className="w-4 h-4" /> : <ChevronLeft className="w-4 h-4" />}
          </button>
        </div>

        {/* Navigation List */}
        <nav className="p-2 space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const isActive = currentTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => onSelectTab(item.id)}
                title={isCollapsed ? item.label : undefined}
                className={`w-full flex items-center ${
                  isCollapsed ? "justify-center px-2" : "justify-between px-3"
                } py-2 rounded-lg text-xs font-medium transition-colors ${
                  isActive
                    ? "bg-primary-100 text-primary-700 shadow-xs font-semibold"
                    : "text-text-main hover:bg-surface-200 hover:text-primary-700"
                }`}
              >
                <div className="flex items-center gap-3 truncate">
                  <Icon
                    className={`w-4 h-4 shrink-0 ${
                      isActive ? "text-primary-600" : "text-text-muted"
                    }`}
                  />
                  {!isCollapsed && <span className="truncate">{item.label}</span>}
                </div>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Safety Badge / Footer */}
      <div className="p-3 border-t border-surface-200 bg-surface-100/80">
        <div className={`flex items-center ${isCollapsed ? "justify-center" : "gap-2"} text-xs text-text-main`}>
          <ShieldCheck className="w-4 h-4 text-primary-600 shrink-0" />
          {!isCollapsed && <span className="font-semibold text-[11px]">100% Local-First</span>}
        </div>
        {!isCollapsed && (
          <div className="flex items-center justify-between text-[10px] text-text-muted mt-1 pt-1 border-t border-surface-200/60">
            <span>v0.1.0 (Module 02)</span>
            <span className="font-mono text-primary-700 font-medium">Read-Only</span>
          </div>
        )}
      </div>
    </aside>
  );
};
