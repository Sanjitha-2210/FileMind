import React, { useState, useEffect, useCallback } from "react";
import { NavigationTab } from "./types/navigation";
import { HealthResponse } from "./types/api";
import { checkBackendHealth } from "./services/healthService";
import { Sidebar } from "./components/layout/Sidebar";
import { Header } from "./components/layout/Header";
import { Overview } from "./views/Overview";
import { ProjectIntelligence } from "./views/ProjectIntelligence";
import { InstalledApplications } from "./views/InstalledApplications";
import { FileExplorer } from "./views/FileExplorer";
import { FileOrganization } from "./views/FileOrganization";
import { StorageManagement } from "./views/StorageManagement";
import { DuplicateFinder } from "./views/DuplicateFinder";
import { SmartSearch } from "./views/SmartSearch";
import { FileHealth } from "./views/FileHealth";
import { AIAssistant } from "./views/AIAssistant";
import { ActivityHistory } from "./views/ActivityHistory";
import { SettingsView } from "./views/Settings";

import { ErrorBoundary } from "./components/common/ErrorBoundary";

export const App: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<NavigationTab>("overview");
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState<boolean>(false);
  const [health, setHealth] = useState<HealthResponse | null>(null);
  const [isLoadingHealth, setIsLoadingHealth] = useState<boolean>(false);

  const fetchHealth = useCallback(async () => {
    setIsLoadingHealth(true);
    try {
      const data = await checkBackendHealth();
      setHealth(data);
    } catch {
      setHealth(null);
    } finally {
      setIsLoadingHealth(false);
    }
  }, []);

  useEffect(() => {
    fetchHealth();
  }, [fetchHealth]);

  const getTabTitle = (tab: NavigationTab): { title: string; subtitle?: string } => {
    switch (tab) {
      case "overview":
        return { title: "Dashboard Overview", subtitle: "System status, metrics and quick actions" };
      case "project-intelligence":
        return { title: "Project Intelligence", subtitle: "Whole-system project discovery, structure inspection, and safe consolidation" };
      case "installed-apps":
        return { title: "Installed Applications", subtitle: "Multi-source software discovery, health checks, updates and safe management" };
      case "file-explorer":
        return { title: "File Explorer", subtitle: "Inspect directory hierarchy and file attributes" };
      case "file-organization":
        return { title: "File Organization", subtitle: "Categorization targets and dry-run preview" };
      case "storage-management":
        return { title: "Storage Management", subtitle: "Drive allocation and high-density size analysis" };
      case "duplicate-finder":
        return { title: "Duplicate Finder", subtitle: "Progressive SHA-256 cluster detection" };
      case "smart-search":
        return { title: "Smart Search", subtitle: "Metadata filtering and keyword queries" };
      case "file-health":
        return { title: "File Health & Monitoring", subtitle: "Integrity audits and directory watching" };
      case "ai-assistant":
        return { title: "FileMind Assistant", subtitle: "Local on-device assistance via Ollama" };
      case "activity-history":
        return { title: "Activity History", subtitle: "Audit journal of operations" };
      case "settings":
        return { title: "Settings", subtitle: "Preferences, privacy guarantees, and local AI" };
    }
  };

  const renderContent = () => {
    switch (currentTab) {
      case "overview":
        return <Overview health={health} onNavigate={setCurrentTab} />;
      case "project-intelligence":
        return <ProjectIntelligence />;
      case "installed-apps":
        return <InstalledApplications />;
      case "file-explorer":
        return <FileExplorer health={health} onRefreshHealth={fetchHealth} />;
      case "file-organization":
        return <FileOrganization />;
      case "storage-management":
        return <StorageManagement />;
      case "duplicate-finder":
        return <DuplicateFinder />;
      case "smart-search":
        return <SmartSearch />;
      case "file-health":
        return <FileHealth />;
      case "ai-assistant":
        return <AIAssistant />;
      case "activity-history":
        return <ActivityHistory />;
      case "settings":
        return <SettingsView health={health} />;
    }
  };

  const { title, subtitle } = getTabTitle(currentTab);

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      <Sidebar
        currentTab={currentTab}
        onSelectTab={setCurrentTab}
        isCollapsed={isSidebarCollapsed}
        onToggleCollapse={() => setIsSidebarCollapsed((prev) => !prev)}
      />
      <div className="flex-1 flex flex-col h-full overflow-hidden min-w-0">
        <Header
          health={health}
          isLoading={isLoadingHealth}
          onRefreshHealth={fetchHealth}
          title={title}
          subtitle={subtitle}
        />
        <main className="flex-1 overflow-y-auto">
          <ErrorBoundary fallbackTitle="Could not load view">
            {renderContent()}
          </ErrorBoundary>
        </main>
      </div>
    </div>
  );
};

export default App;
