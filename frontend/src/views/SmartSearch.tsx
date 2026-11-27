import React, { useState } from "react";
import { Search, Filter, Sparkles, Info } from "lucide-react";
import { FileTypeIcon } from "../components/common/FileTypeIcon";

export const SmartSearch: React.FC = () => {
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedType, setSelectedType] = useState("all");

  return (
    <div className="p-6 max-w-7xl mx-auto space-y-6 select-none">
      {/* Banner */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs">
        <div className="max-w-2xl mb-5">
          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-primary-100 text-primary-700 text-xs font-semibold border border-primary-200 mb-2">
            <Sparkles className="w-3.5 h-3.5 text-primary-600" />
            <span>Fast Metadata & Keyword Query</span>
          </div>
          <h2 className="text-xl font-bold text-text-main">Smart Search</h2>
          <p className="text-xs text-text-muted mt-1 leading-relaxed">
            Instant search across cataloged filenames, formats, and metadata. Local vector semantic queries will be activated in Module 06.
          </p>
        </div>

        {/* Prominent Search Bar */}
        <div className="relative">
          <Search className="w-5 h-5 text-primary-600 absolute left-3.5 top-3.5" />
          <input
            type="text"
            placeholder="Search by filename, extension, or keyword (e.g. 'tax 2026', '*.pdf')..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-11 pr-4 py-3 bg-surface-100 border border-surface-300 rounded-xl text-xs sm:text-sm text-text-main placeholder-text-muted focus:outline-none focus:border-primary-500 shadow-xs"
          />
        </div>

        {/* Filters Row */}
        <div className="flex flex-wrap items-center gap-2 mt-4 text-xs">
          <span className="text-text-muted font-semibold mr-1 flex items-center gap-1 text-[11px]">
            <Filter className="w-3.5 h-3.5" /> Filter by:
          </span>
          {["all", "documents", "images", "videos", "archives", "code"].map((type) => (
            <button
              key={type}
              onClick={() => setSelectedType(type)}
              className={`px-3 py-1 rounded-lg text-xs capitalize cursor-pointer transition-colors ${
                selectedType === type
                  ? "bg-primary-600 text-white font-semibold shadow-xs"
                  : "bg-surface-100 text-text-muted hover:text-text-main border border-surface-300"
              }`}
            >
              {type}
            </button>
          ))}
        </div>
      </div>

      {/* Results Area */}
      <div className="bg-surface-50 border border-surface-300 rounded-2xl p-6 shadow-xs space-y-4">
        <div className="flex items-center justify-between pb-3 border-b border-surface-200 text-xs">
          <span className="font-bold text-text-main">
            {searchQuery ? `Search Results for "${searchQuery}"` : "Recent Indexed Files (Sample Preview)"}
          </span>
          <span className="text-[10px] text-text-muted font-mono bg-surface-100 px-2 py-0.5 rounded border border-surface-200">
            METADATA INDEX
          </span>
        </div>

        <div className="divide-y divide-surface-200 text-xs">
          {[
            { name: "Tax_Returns_2026.pdf", type: "pdf", size: "2.1 MB", path: "C:/Users/Documents/Finance", match: "Matched filename: 'Tax'" },
            { name: "Property_Tax_Assessment.pdf", type: "pdf", size: "1.8 MB", path: "C:/Users/Documents/Finance", match: "Matched filename: 'Tax'" },
            { name: "Contract_Services_Agreement.docx", type: "document", size: "450 KB", path: "C:/Users/Documents/Legal", match: "Matched tag: 'Legal'" },
          ].map((res, idx) => (
            <div key={idx} className="py-3 flex items-center justify-between hover:bg-surface-100 px-3 rounded-lg transition-colors">
              <div className="flex items-center gap-3">
                <FileTypeIcon type={res.type} className="w-4 h-4 shrink-0" />
                <div>
                  <p className="font-semibold text-text-main">{res.name}</p>
                  <p className="text-[11px] text-text-muted font-mono">{res.path}</p>
                </div>
              </div>
              <div className="text-right">
                <span className="text-[10px] text-primary-700 bg-primary-50 px-2 py-0.5 rounded border border-primary-200 font-medium">
                  {res.match}
                </span>
                <span className="block font-mono text-[11px] text-text-muted mt-0.5">{res.size}</span>
              </div>
            </div>
          ))}
        </div>
      </div>

      <div className="p-4 bg-surface-100 rounded-xl border border-surface-200 text-xs text-text-muted flex items-center gap-2">
        <Info className="w-4 h-4 text-primary-600 shrink-0" />
        <span>Semantic natural-language embeddings (nomic-embed-text) will integrate into this interface in Module 06.</span>
      </div>
    </div>
  );
};
