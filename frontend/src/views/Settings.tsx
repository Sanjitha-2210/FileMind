import React, { useState } from "react";
import { Settings, Shield, HardDrive, Bot, Info, Lock, Database } from "lucide-react";
import { HealthResponse } from "../types/api";

interface SettingsViewProps {
  health: HealthResponse | null;
}

export const SettingsView: React.FC<SettingsViewProps> = ({ health }) => {
  const [activeSection, setActiveSection] = useState<"general" | "privacy" | "files" | "ai" | "about">("general");

  return (
    <div className="flex h-full overflow-hidden select-none bg-background">
      {/* Left Settings Navigation */}
      <div className="w-56 border-r border-surface-300 bg-surface-50 p-4 space-y-1 shrink-0">
        <span className="text-xs font-bold uppercase text-text-muted px-2 block mb-2 tracking-wider">
          Settings
        </span>

        {[
          { id: "general", label: "General", icon: Settings },
          { id: "privacy", label: "Privacy & Security", icon: Shield },
          { id: "files", label: "File Management", icon: HardDrive },
          { id: "ai", label: "Local AI (Ollama)", icon: Bot },
          { id: "about", label: "About FileMind", icon: Info },
        ].map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setActiveSection(item.id as any)}
              className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-lg text-xs font-medium cursor-pointer transition-colors text-left ${
                isActive
                  ? "bg-primary-100 text-primary-800 font-semibold"
                  : "text-text-main hover:bg-surface-200"
              }`}
            >
              <Icon className={`w-4 h-4 ${isActive ? "text-primary-600" : "text-text-muted"}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* Main Settings Content */}
      <div className="flex-1 overflow-y-auto p-8 max-w-4xl">
        {activeSection === "general" && (
          <div className="space-y-6">
            <h3 className="text-lg font-bold text-text-main">General Preferences</h3>

            <div className="bg-surface-50 border border-surface-300 rounded-xl p-5 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-text-main">Desktop Theme</h4>
                  <p className="text-[11px] text-text-muted">FileMind Warm Palette (Forest Green + Champagne Gold)</p>
                </div>
                <span className="text-xs font-semibold px-2.5 py-1 rounded bg-surface-200 text-text-main border border-surface-300">
                  Light Theme (Active)
                </span>
              </div>

              <div className="flex items-center justify-between border-t border-surface-200 pt-3">
                <div>
                  <h4 className="text-xs font-bold text-text-main">Confirmations</h4>
                  <p className="text-[11px] text-text-muted">Always prompt before executing any filesystem operation</p>
                </div>
                <span className="text-xs font-semibold text-primary-700 bg-primary-50 px-2 py-0.5 rounded border border-primary-200">
                  Enforced
                </span>
              </div>
            </div>
          </div>
        )}

        {activeSection === "privacy" && (
          <div className="space-y-6">
            <h3 className="text-lg font-bold text-text-main">Privacy & Security Guarantees</h3>

            <div className="bg-surface-50 border border-surface-300 rounded-xl p-5 space-y-4 shadow-xs">
              <div className="flex items-start gap-3">
                <Shield className="w-5 h-5 text-primary-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-text-main">100% Local-First Operation</h4>
                  <p className="text-xs text-text-muted leading-relaxed mt-1">
                    No files, filenames, or metrics are ever sent to remote cloud servers. All analytics and models execute on your local machine.
                  </p>
                </div>
              </div>

              <div className="border-t border-surface-200 pt-3 flex items-start gap-3">
                <Lock className="w-5 h-5 text-primary-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-text-main">Localhost Loopback Isolation</h4>
                  <p className="text-xs text-text-muted leading-relaxed mt-1">
                    The backend strictly binds to <code className="bg-surface-200 px-1 py-0.5 rounded font-mono text-[11px]">127.0.0.1:8000</code>. It will not listen on 0.0.0.0.
                  </p>
                </div>
              </div>

              <div className="border-t border-surface-200 pt-3 flex items-start gap-3">
                <Database className="w-5 h-5 text-primary-600 shrink-0 mt-0.5" />
                <div>
                  <h4 className="text-xs font-bold text-text-main">Local Database</h4>
                  <p className="text-xs text-text-muted leading-relaxed mt-1">
                    Index data is stored exclusively in your local SQLite database (<code className="bg-surface-200 px-1 py-0.5 rounded font-mono text-[11px]">filemind.db</code>).
                  </p>
                </div>
              </div>
            </div>
          </div>
        )}

        {activeSection === "files" && (
          <div className="space-y-6">
            <h3 className="text-lg font-bold text-text-main">File Management Boundaries</h3>

            <div className="bg-surface-50 border border-surface-300 rounded-xl p-5 space-y-4 shadow-xs">
              <div>
                <h4 className="text-xs font-bold text-text-main">Scanning Policy</h4>
                <p className="text-xs text-text-muted leading-relaxed mt-1">
                  FileMind operates solely on user-selected directory targets. It does not scan system folders (<code className="font-mono text-[11px]">C:\Windows</code>, Program Files) automatically.
                </p>
              </div>

              <div className="border-t border-surface-200 pt-3">
                <h4 className="text-xs font-bold text-text-main">Safety Threshold</h4>
                <p className="text-xs text-text-muted leading-relaxed mt-1">
                  Large file warnings trigger for files exceeding 100 MB.
                </p>
              </div>
            </div>
          </div>
        )}

        {activeSection === "ai" && (
          <div className="space-y-6">
            <h3 className="text-lg font-bold text-text-main">Local AI Configuration</h3>

            <div className="bg-surface-50 border border-surface-300 rounded-xl p-5 space-y-4 shadow-xs">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-text-main">Local Ollama Runtime</h4>
                  <p className="text-[11px] text-text-muted">Target endpoint: http://localhost:11434</p>
                </div>
                <span className="text-xs font-semibold px-2 py-0.5 rounded bg-surface-200 text-text-muted border border-surface-300">
                  Ready for Module 07
                </span>
              </div>

              <div className="border-t border-surface-200 pt-3 flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold text-text-main">Default Local Model</h4>
                  <p className="text-[11px] text-text-muted">Llama 3.2 1B (Local benchmark model)</p>
                </div>
                <span className="text-xs font-mono font-medium text-text-muted">llama3.2:1b</span>
              </div>
            </div>
          </div>
        )}

        {activeSection === "about" && (
          <div className="space-y-6">
            <h3 className="text-lg font-bold text-text-main">About FileMind</h3>

            <div className="bg-surface-50 border border-surface-300 rounded-xl p-5 space-y-3 shadow-xs text-xs">
              <div className="flex items-center gap-3 pb-3 border-b border-surface-200">
                <div className="w-10 h-10 rounded-xl bg-primary-600 text-white font-bold flex items-center justify-center text-sm shadow-xs">
                  FM
                </div>
                <div>
                  <h4 className="text-sm font-bold text-text-main">FileMind Desktop</h4>
                  <p className="text-[11px] text-text-muted">Your Intelligent Local File System Manager</p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 pt-2 text-text-muted">
                <div>
                  <span className="block text-[10px] uppercase font-bold text-text-muted">Version</span>
                  <span className="text-text-main font-semibold">0.1.0 (Module 02 UI/UX)</span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-text-muted">Desktop Runtime</span>
                  <span className="text-text-main font-semibold">Tauri 2 + Edge WebView2</span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-text-muted">Frontend</span>
                  <span className="text-text-main font-semibold">React 19 + TypeScript + Vite</span>
                </div>
                <div>
                  <span className="block text-[10px] uppercase font-bold text-text-muted">Backend Service</span>
                  <span className="text-text-main font-semibold">
                    {health?.status === "ok" ? `Python ${health.python_version} (FastAPI)` : "Standby"}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
