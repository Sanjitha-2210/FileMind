import React, { useState } from "react";
import { Bot, Send, ShieldCheck, User } from "lucide-react";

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
    text: "Hello! I am your FileMind Assistant. In future releases, I will run completely on-device using a local Ollama model (such as Llama 3.2 1B). No conversations or file data will ever leave your computer. How can I assist you today?",
    timestamp: "Just now",
  },
];

const SUGGESTED_PROMPTS = [
  "Find my largest files over 500 MB",
  "Help me organize my Downloads folder",
  "Find duplicate documents across projects",
  "Summarize my storage breakdown",
];

export const AIAssistant: React.FC = () => {
  const [messages, setMessages] = useState<ChatMessage[]>(INITIAL_MESSAGES);
  const [inputQuery, setInputQuery] = useState("");

  const handleSend = () => {
    if (!inputQuery.trim()) return;

    const userMsg: ChatMessage = {
      id: Date.now().toString(),
      sender: "user",
      text: inputQuery,
      timestamp: "Just now",
    };

    const assistantReply: ChatMessage = {
      id: (Date.now() + 1).toString(),
      sender: "assistant",
      text: `[Local Simulation] Received request: "${inputQuery}". When Module 07 is connected, this prompt will be interpreted by your local Ollama daemon to produce safe, read-only suggestions.`,
      timestamp: "Just now",
    };

    setMessages((prev) => [...prev, userMsg, assistantReply]);
    setInputQuery("");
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
