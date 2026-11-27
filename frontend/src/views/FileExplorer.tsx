import React, { useState } from "react";
import { Folder, FolderOpen, ChevronRight, Search, HardDrive } from "lucide-react";
import { FileTypeIcon } from "../components/common/FileTypeIcon";

interface MockFile {
  id: string;
  name: string;
  type: string;
  size: string;
  modified: string;
  location: string;
}

const SAMPLE_FILES: MockFile[] = [
  { id: "1", name: "Annual_Report_2026.pdf", type: "pdf", size: "3.4 MB", modified: "2026-11-20 14:32", location: "C:/Users/Documents" },
  { id: "2", name: "Financial_Model.xlsx", type: "document", size: "1.2 MB", modified: "2026-11-22 09:15", location: "C:/Users/Documents" },
  { id: "3", name: "Brand_Identity_Guidelines.png", type: "png", size: "8.5 MB", modified: "2026-11-18 16:45", location: "C:/Users/Documents/Media" },
  { id: "4", name: "Client_Presentation_v3.mp4", type: "mp4", size: "48.2 MB", modified: "2026-11-25 11:20", location: "C:/Users/Documents/Media" },
  { id: "5", name: "source_archive_backup.zip", type: "zip", size: "124.0 MB", modified: "2026-11-10 18:00", location: "C:/Users/Documents/Archives" },
  { id: "6", name: "app_configuration.json", type: "code", size: "4 KB", modified: "2026-11-26 13:10", location: "C:/Users/Documents/Dev" },
];

export const FileExplorer: React.FC = () => {
  const [selectedFolder, setSelectedFolder] = useState<string | null>("C:/Users/Documents");
  const [selectedFile, setSelectedFile] = useState<MockFile | null>(SAMPLE_FILES[0]);
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("all");

  const filteredFiles = SAMPLE_FILES.filter((file) => {
    const matchesSearch = file.name.toLowerCase().includes(searchQuery.toLowerCase());
    const matchesType = typeFilter === "all" || file.type === typeFilter;
    return matchesSearch && matchesType;
  });

  return (
    <div className="flex h-full overflow-hidden select-none">
      {/* Left folder navigator */}
      <div className="w-64 border-r border-surface-300 bg-surface-50 p-4 flex flex-col justify-between shrink-0">
        <div>
          <div className="flex items-center justify-between mb-3 pb-2 border-b border-surface-200">
            <span className="text-xs font-bold uppercase text-text-muted tracking-wider">Folders</span>
            <span className="text-[10px] text-text-muted font-mono bg-surface-200 px-1.5 py-0.5 rounded">
              READ-ONLY
            </span>
          </div>

          <div className="space-y-1 text-xs">
            <button
              onClick={() => setSelectedFolder("C:/Users/Documents")}
              className={`w-full flex items-center gap-2 px-2.5 py-2 rounded-lg transition-colors text-left ${
                selectedFolder === "C:/Users/Documents"
                  ? "bg-primary-100 text-primary-800 font-semibold"
                  : "text-text-main hover:bg-surface-200"
              }`}
            >
              <FolderOpen className="w-4 h-4 text-primary-600 shrink-0" />
              <span className="truncate">Documents</span>
            </button>

            <div className="pl-4 space-y-1 border-l border-surface-200 ml-3 mt-1">
              <button
                onClick={() => setSelectedFolder("C:/Users/Documents/Media")}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md transition-colors text-left text-xs ${
                  selectedFolder === "C:/Users/Documents/Media"
                    ? "bg-primary-100 text-primary-800 font-semibold"
                    : "text-text-muted hover:text-text-main hover:bg-surface-200"
                }`}
              >
                <Folder className="w-3.5 h-3.5 text-accent-600 shrink-0" />
                <span className="truncate">Media</span>
              </button>
              <button
                onClick={() => setSelectedFolder("C:/Users/Documents/Archives")}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md transition-colors text-left text-xs ${
                  selectedFolder === "C:/Users/Documents/Archives"
                    ? "bg-primary-100 text-primary-800 font-semibold"
                    : "text-text-muted hover:text-text-main hover:bg-surface-200"
                }`}
              >
                <Folder className="w-3.5 h-3.5 text-accent-600 shrink-0" />
                <span className="truncate">Archives</span>
              </button>
              <button
                onClick={() => setSelectedFolder("C:/Users/Documents/Dev")}
                className={`w-full flex items-center gap-2 px-2 py-1.5 rounded-md transition-colors text-left text-xs ${
                  selectedFolder === "C:/Users/Documents/Dev"
                    ? "bg-primary-100 text-primary-800 font-semibold"
                    : "text-text-muted hover:text-text-main hover:bg-surface-200"
                }`}
              >
                <Folder className="w-3.5 h-3.5 text-accent-600 shrink-0" />
                <span className="truncate">Dev</span>
              </button>
            </div>
          </div>
        </div>

        <div className="p-3 bg-surface-100 rounded-xl border border-surface-200 text-[11px] text-text-muted leading-tight">
          <p className="font-semibold text-text-main mb-1">Folder Picker Hook</p>
          Native Windows folder picker will connect here in Module 03.
        </div>
      </div>

      {/* Main File Table Area */}
      <div className="flex-1 flex flex-col overflow-hidden bg-background">
        {/* Top Controls */}
        <div className="p-4 border-b border-surface-300 bg-surface-50 flex flex-wrap items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-1.5 text-xs text-text-muted">
            <HardDrive className="w-3.5 h-3.5 text-primary-600" />
            <span>Local Storage</span>
            <ChevronRight className="w-3 h-3 text-surface-400" />
            <span className="text-text-main font-semibold">{selectedFolder || "No folder selected"}</span>
          </div>

          <div className="flex items-center gap-2">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-text-muted absolute left-2.5 top-2.5" />
              <input
                type="text"
                placeholder="Filter current view..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-8 pr-3 py-1.5 text-xs bg-surface-100 border border-surface-300 rounded-lg text-text-main placeholder-text-muted focus:outline-none focus:border-primary-500 w-44"
              />
            </div>

            <select
              value={typeFilter}
              onChange={(e) => setTypeFilter(e.target.value)}
              className="text-xs bg-surface-100 border border-surface-300 rounded-lg px-2.5 py-1.5 text-text-main focus:outline-none focus:border-primary-500"
            >
              <option value="all">All File Types</option>
              <option value="pdf">PDF Documents</option>
              <option value="document">Spreadsheets/Docs</option>
              <option value="png">Images</option>
              <option value="mp4">Videos</option>
              <option value="zip">Archives</option>
              <option value="code">Code Files</option>
            </select>
          </div>
        </div>

        {/* Content Table */}
        <div className="flex-1 overflow-y-auto p-4">
          <div className="bg-surface-50 border border-surface-300 rounded-xl overflow-hidden shadow-xs">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-surface-100 border-b border-surface-300 text-text-muted font-semibold text-[11px] uppercase tracking-wider">
                  <th className="py-2.5 px-4">Name</th>
                  <th className="py-2.5 px-3">Type</th>
                  <th className="py-2.5 px-3">Size</th>
                  <th className="py-2.5 px-3">Date Modified</th>
                  <th className="py-2.5 px-3">Path</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-surface-200">
                {filteredFiles.map((file) => (
                  <tr
                    key={file.id}
                    onClick={() => setSelectedFile(file)}
                    className={`hover:bg-primary-50/40 cursor-pointer transition-colors ${
                      selectedFile?.id === file.id ? "bg-primary-50/80 font-medium" : ""
                    }`}
                  >
                    <td className="py-2.5 px-4 flex items-center gap-2.5 text-text-main">
                      <FileTypeIcon type={file.type} className="w-4 h-4 shrink-0" />
                      <span className="truncate max-w-[200px] sm:max-w-xs">{file.name}</span>
                    </td>
                    <td className="py-2.5 px-3 text-text-muted uppercase text-[10px] font-mono">
                      {file.type}
                    </td>
                    <td className="py-2.5 px-3 text-text-muted">{file.size}</td>
                    <td className="py-2.5 px-3 text-text-muted">{file.modified}</td>
                    <td className="py-2.5 px-3 text-text-muted font-mono text-[10px] truncate max-w-[140px]">
                      {file.location}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 text-[11px] text-text-muted flex items-center justify-between px-1">
            <span>Showing {filteredFiles.length} items (Illustrative Mockup Data)</span>
            <span className="text-primary-700 font-medium">Read-Only Safe State</span>
          </div>
        </div>
      </div>

      {/* Right File Detail Panel */}
      {selectedFile && (
        <div className="w-72 border-l border-surface-300 bg-surface-50 p-5 flex flex-col justify-between shrink-0 overflow-y-auto">
          <div>
            <div className="w-14 h-14 rounded-2xl bg-primary-50 border border-primary-100 flex items-center justify-center mb-4 mx-auto shadow-xs">
              <FileTypeIcon type={selectedFile.type} className="w-7 h-7 text-primary-700" />
            </div>

            <h3 className="text-sm font-bold text-text-main text-center break-all mb-1">
              {selectedFile.name}
            </h3>
            <p className="text-center text-[11px] text-text-muted uppercase tracking-wider mb-5">
              {selectedFile.type} File
            </p>

            <div className="space-y-3 text-xs border-t border-surface-200 pt-4">
              <div>
                <span className="text-[10px] text-text-muted uppercase font-semibold">File Size</span>
                <p className="text-text-main font-medium">{selectedFile.size}</p>
              </div>
              <div>
                <span className="text-[10px] text-text-muted uppercase font-semibold">Last Modified</span>
                <p className="text-text-main font-medium">{selectedFile.modified}</p>
              </div>
              <div>
                <span className="text-[10px] text-text-muted uppercase font-semibold">Directory</span>
                <p className="text-text-main font-mono text-[11px] break-all">{selectedFile.location}</p>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
