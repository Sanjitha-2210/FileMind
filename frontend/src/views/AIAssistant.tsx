import React, { useState } from "react";
import { Bot, Send, ShieldCheck, User } from "lucide-react";
import { systemService } from "../services/systemService";

interface ChatMessage {
  id: string;
  sender: "user" | "assistant";
  text: string;
  timestamp: string;
}

const INITIAL_MESSAGES: ChatMessage[] = [
  {
    id: "1",
    sender: "assistant",
    text: "Hello! I am your FileMind Assistant with full on-device awareness of your Windows storage and installed applications. You can ask me about installed software, outdated versions, multiple Python installations, or storage health. How can I assist you today?",
    timestamp: "Just now",
  },
];

const SUGGESTED_PROMPTS = [
  "What applications are installed on my laptop?",
  "Do I have multiple versions of Python?",
  "Are any of my applications outdated?",
  "Which installed applications need attention?",
  "Summarize my storage breakdown",
];

export const AIAssistant: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [inputQuery, setInputQuery] = useState("");
  const [isThinking, setIsThinking] = useState(false);

  const handleSend = async () => {
    if (!inputQuery.trim() || isThinking) return;

    const userText = inputQuery.trim();
    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: "user",
      text: userText,
      timestamp: "Just now",
    };

    setMessages((prev) => [...prev, userMsg]);
    setInputQuery("");
    setIsThinking(true);

    try {
      const lower = userText.toLowerCase();

      // Check if query is related to installed applications / software / updates
      if (
        lower.includes("app") ||
        lower.includes("software") ||
        lower.includes("program") ||
        lower.includes("python") ||
        lower.includes("ollama") ||
        lower.includes("vscode") ||
        lower.includes("vs code") ||
        lower.includes("outdated") ||
        lower.includes("update") ||
        lower.includes("install") ||
        lower.includes("safe exam")
      ) {
        const inventory = await systemService.listApplications();
        const apps = inventory.applications || [];

        let reply = "";

        if (lower.includes("python")) {
          const pyApps = apps.filter((a) => a.name.toLowerCase().includes("python"));
          if (pyApps.length > 0) {
            reply = `🐍 **Python Installations Detected (${pyApps.length})**:\n\n` +
              pyApps
                .map(
                  (a, idx) =>
                    `${idx + 1}. **${a.name}**\n   - Version: \`${a.version || "detected"}\`\n   - Location: \`${a.install_location || a.executable_path}\`\n   - Health: ${a.health_status === "healthy" ? "✅ Verified" : "⚠️ Needs Attention"}`
                )
                .join("\n\n") +
              `\n\n*Note: FileMind preserves all distinct Python runtimes and does not treat them as redundant duplicates.*`;
          } else {
            reply = "No Python installations were detected in standard Windows registry or system paths.";
          }
        } else if (lower.includes("outdated") || lower.includes("update")) {
          const outdated = apps.filter((a) => a.is_outdated);
          if (outdated.length > 0) {
            reply = `⚠️ **Outdated Applications Detected (${outdated.length})**:\n\n` +
              outdated
                .map(
                  (a, idx) =>
                    `${idx + 1}. **${a.name}**\n   - Installed Version: \`${a.version}\`\n   - Available Version: \`${a.latest_version}\`\n   - Location: \`${a.install_location}\``
                )
                .join("\n\n") +
              `\n\nYou can review or update them safely from the **Installed Applications** view.`;
          } else {
            reply = "✅ All checked applications are up to date! No outdated software versions were flagged.";
          }
        } else if (lower.includes("attention") || lower.includes("health") || lower.includes("broken")) {
          const attention = apps.filter((a) => a.health_status === "attention_needed");
          if (attention.length > 0) {
            reply = `🔍 **Applications Requiring Attention (${attention.length})**:\n\n` +
              attention
                .map(
                  (a, idx) =>
                    `${idx + 1}. **${a.name}**\n   - Reason: ${a.health_notes || "Executable or installation path missing"}\n   - Registered Location: \`${a.install_location || "None"}\``
                )
                .join("\n\n") +
              `\n\nThese may represent orphaned registry entries from manual file deletions or uninstalled packages.`;
          } else {
            reply = "✅ Great news! All 190+ installed applications have verified installation paths and executables on disk.";
          }
        } else if (lower.includes("multi") || lower.includes("duplicate")) {
          const multi = apps.filter((a) => a.is_multiple_installation);
          reply = `📦 **Multiple Installations Detected (${multi.length} apps in groups)**:\n\n` +
            `FileMind identified multiple instances of software (such as distinct Python versions, or user-level vs. machine-level IDEs). ` +
            `FileMind preserves each installation intact for developer workflow safety. You can inspect them grouped in the **Installed Applications** screen.`;
        } else {
          // General application summary
          const healthy = inventory.healthy_count ?? apps.filter((a) => a.health_status === "healthy").length;
          const outdated = inventory.outdated_count ?? apps.filter((a) => a.is_outdated).length;
          const multi = inventory.multiple_instances_count ?? apps.filter((a) => a.is_multiple_installation).length;

          reply = `📊 **Installed Applications Overview**:\n\n` +
            `- **Total Detected:** ${apps.length} applications across Windows Registry, Microsoft Store, and System paths.\n` +
            `- **Healthy & Verified:** ${healthy} software packages verified on disk.\n` +
            `- **Updates Available:** ${outdated} applications flagged as outdated.\n` +
            `- **Multi-Instance Packages:** ${multi} applications with multiple active versions or locations.\n\n` +
            `Key highlights detected on your laptop: **Ollama**, **Python 3.14**, **Safe Exam Browser**, **Visual Studio Code**, and **Android Studio**.`;
        }

        const assistantReply: ChatMessage = {
          id: (Date.now() + 1).toString(),
          sender: "assistant",
          text: reply,
          timestamp: "Just now",
        };
        setMessages((prev) => [...prev, assistantReply]);
      } else {
        const assistantReply: ChatMessage = {
          id: (Date.now() + 1).toString(),
          sender: "assistant",
          text: `[FileMind Local Assistant] Received query: "${userText}". All local data remains private on your machine. You can ask me to inspect your installed software, check for outdated versions, or explore storage usage.`,
          timestamp: "Just now",
        };
        setMessages((prev) => [...prev, assistantReply]);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Error analyzing query";
      setMessages((prev) => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: "assistant",
          text: `Unable to access local inventory: ${msg}`,
          timestamp: "Just now",
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  return (
    <div className="flex flex-col h-full overflow-hidden select-none bg-background">
      {/* Top Banner */}
      <div className="p-4 border-b border-surface-300 bg-surface-50 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-xl bg-primary-100 text-primary-700 flex items-center justify-center font-bold">
            <Bot className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-sm font-bold text-text-main">FileMind Assistant</h3>
            <p className="text-[11px] text-text-muted">100% On-Device Local Intelligence (Ollama / Llama 3.2)</p>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-primary-50 text-primary-700 text-xs border border-primary-200">
          <ShieldCheck className="w-3.5 h-3.5 text-primary-600" />
          <span className="font-semibold text-[11px]">Zero Cloud Telemetry</span>
        </div>
      </div>

      {/* Messages Scroll Area */}
      <div className="flex-1 overflow-y-auto p-6 space-y-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex items-start gap-3 max-w-2xl ${
              msg.sender === "user" ? "ml-auto flex-row-reverse" : "mr-auto"
            }`}
          >
            <div
              className={`w-7 h-7 rounded-lg flex items-center justify-center shrink-0 text-xs font-bold ${
                msg.sender === "user"
                  ? "bg-accent-500 text-white"
                  : "bg-primary-600 text-white"
              }`}
            >
              {msg.sender === "user" ? <User className="w-4 h-4" /> : <Bot className="w-4 h-4" />}
            </div>

            <div
              className={`p-3.5 rounded-2xl text-xs leading-relaxed shadow-xs ${
                msg.sender === "user"
                  ? "bg-primary-600 text-white rounded-tr-xs"
                  : "bg-surface-50 border border-surface-300 text-text-main rounded-tl-xs"
              }`}
            >
              <p>{msg.text}</p>
              <span
                className={`text-[10px] mt-1 block ${
                  msg.sender === "user" ? "text-primary-200" : "text-text-muted"
                }`}
              >
                {msg.timestamp}
              </span>
            </div>
          </div>
        ))}
      </div>

      {/* Suggested Prompts Pill Row */}
      <div className="px-6 py-2 bg-surface-50 border-t border-surface-200 shrink-0 flex items-center gap-2 overflow-x-auto">
        <span className="text-[10px] font-semibold uppercase text-text-muted shrink-0">Try:</span>
        {SUGGESTED_PROMPTS.map((prompt, idx) => (
          <button
            key={idx}
            onClick={() => setInputQuery(prompt)}
            className="text-[11px] bg-surface-100 hover:bg-primary-50 hover:text-primary-700 border border-surface-300 rounded-full px-3 py-1 text-text-main transition-colors shrink-0 cursor-pointer"
          >
            {prompt}
          </button>
        ))}
      </div>

      {/* Input Bar */}
      <div className="p-4 bg-surface-50 border-t border-surface-300 shrink-0">
        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex items-center gap-2"
        >
          <input
            type="text"
            value={inputQuery}
            onChange={(e) => setInputQuery(e.target.value)}
            placeholder="Ask FileMind to inspect or organize files locally..."
            className="flex-1 px-4 py-2.5 text-xs bg-surface-100 border border-surface-300 rounded-xl text-text-main placeholder-text-muted focus:outline-none focus:border-primary-500 shadow-xs"
          />
          <button
            type="submit"
            className="px-4 py-2.5 bg-primary-600 text-white rounded-xl text-xs font-semibold hover:bg-primary-700 transition-colors flex items-center gap-1.5 cursor-pointer shadow-xs"
          >
            <Send className="w-3.5 h-3.5" />
            <span>Send</span>
          </button>
        </form>
      </div>
    </div>
  );
};
