import React, { useState, useEffect, useCallback } from "react";
import { NavigationTab } from "./types/navigation";
import { HealthResponse } from "./types/api";
import { checkBackendHealth } from "./services/healthService";
import { Sidebar } from "./components/layout/Sidebar";
import { Header } from "./components/layout/Header";
import { Overview } from "./views/Overview";
import { ComingSoon } from "./components/common/ComingSoon";

export const App: React.FC = () => {
  const [currentTab, setCurrentTab] = useState<NavigationTab>("overview");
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

  const getTabTitle = (tab: NavigationTab): string => {
    switch (tab) {
      case "overview":
        return "Dashboard Overview";
      case "file-organization":
        return "Intelligent File Organization";
      case "storage-management":
        return "Storage Management";
      case "duplicate-finder":
        return "Duplicate & Redundant Finder";
      case "smart-search":
        return "Smart Search";
      case "file-health":
        return "File Health & Monitoring";
      case "ai-assistant":
        return "Local AI Assistant";
      case "activity-history":
        return "Activity History";
      case "settings":
        return "Application Settings";
    }
  };

  const renderContent = () => {
    switch (currentTab) {
      case "overview":
        return <Overview health={health} />;
      case "file-organization":
        return (
          <ComingSoon
            plannedModuleNumber={2}
            moduleName="Intelligent File Organization"
            description="Categorize documents, media, and archives with dry-run previews and custom categorization rules."
          />
        );
      case "storage-management":
        return (
          <ComingSoon
            plannedModuleNumber={3}
            moduleName="Storage Management"
            description="Interactive storage treemaps, large file analytics, and breakdown of disk usage across your drives."
          />
        );
      case "duplicate-finder":
        return (
          <ComingSoon
            plannedModuleNumber={4}
            moduleName="Duplicate and Redundant File Detection"
            description="Fast SHA-256 and perceptual media hash scanning to surface identical and near-identical files."
          />
        );
      case "smart-search":
        return (
          <ComingSoon
            plannedModuleNumber={5}
            moduleName="Smart Search"
            description="High-speed metadata search and local semantic vector embeddings for natural language querying."
          />
        );
      case "file-health":
        return (
          <ComingSoon
            plannedModuleNumber={6}
            moduleName="File Health & Monitoring"
            description="Zero-byte file cleanup, broken shortcut resolution, and directory change watching."
          />
        );
      case "ai-assistant":
        return (
          <ComingSoon
            plannedModuleNumber={7}
            moduleName="Local AI Assistant"
            description="On-device local LLM execution via Ollama (Llama 3.2 1B) for offline queries and automated recommendations."
          />
        );
      case "activity-history":
        return (
          <ComingSoon
            plannedModuleNumber={8}
            moduleName="Activity History"
            description="Audit log of operations and reversible rollback journal for approved organization actions."
          />
        );
      case "settings":
        return (
          <ComingSoon
            plannedModuleNumber={9}
            moduleName="Application Settings"
            description="Configure scanning boundaries, theme customization, Ollama local model preferences, and security tokens."
          />
        );
    }
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-background">
      <Sidebar currentTab={currentTab} onSelectTab={setCurrentTab} />
      <div className="flex-1 flex flex-col h-full overflow-hidden">
        <Header
          health={health}
          isLoading={isLoadingHealth}
          onRefreshHealth={fetchHealth}
          title={getTabTitle(currentTab)}
        />
        <main className="flex-1 overflow-y-auto">{renderContent()}</main>
      </div>
    </div>
  );
};

export default App;
