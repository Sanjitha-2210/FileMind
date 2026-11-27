# FileMind Development Roadmap

This document outlines the sequential phases and 11 modules planned for FileMind.

---

## Module 01: Project Foundation (Current)
- [x] Workspace inspection and Git initialization.
- [x] Python 3.14 dedicated virtual environment (`.venv`).
- [x] FastAPI backend with 127.0.0.1 host binding and token verification (`X-FileMind-Auth-Token`).
- [x] SQLite engine architecture and session factory.
- [x] Backend health endpoint (`/api/v1/health`) and system info (`/api/v1/system/info`).
- [x] Pytest suite and Ruff linting for Python 3.14.
- [x] Tauri 2 + React 19 + TypeScript + Tailwind CSS desktop frontend shell.
- [x] 9-view navigation structure with explicit sample data markers and "Coming soon" states.
- [x] Architecture, roadmap, and setup documentation.

---

## Module 02: Intelligent File Organization
- Explicit user folder selection dialogs (no automatic whole-disk scanning).
- Read-only directory traversing and file categorization (Documents, Media, Code, Archives).
- Visual dry-run diff preview comparing current vs suggested directory layout.
- User confirmation step before any file operations.
- Rollback journal for executed organization runs.

## Module 03: Storage Management & Analytics
- Disk usage breakdown and interactive hierarchical treemaps.
- Large file analysis with configurable threshold filters (>100MB, >1GB).
- File extension and age distribution statistics.

## Module 04: Duplicate and Redundant File Detection
- Multi-tier duplicate identification (fast byte-size match -> partial hash -> full SHA-256).
- Perceptual image hashing for near-duplicate photo detection.
- Safe side-by-side comparison UI with original preservation rules.

## Module 05: Smart Search
- High-speed filename and metadata indexing via SQLite FTS5.
- Local text extraction (PDF, DOCX, TXT, Markdown).
- Semantic search using local on-device embeddings (`nomic-embed-text` via Ollama).

## Module 06: File Health & Monitoring
- Detection of empty folders, 0-byte corrupt files, and orphaned Windows shortcuts (`.lnk`).
- Lightweight local filesystem watcher (`watchdog` / `Notify`) on user-whitelisted directories.

## Module 07: Local AI Assistant
- Local Ollama runtime integration (`http://localhost:11434`).
- Benchmark and support for Llama 3.2 (1B and 3B models).
- Natural language query to file operation translation with mandatory user confirmation.

## Module 08: Windows File Explorer Integration
- Windows Shell context menu integration (`Send to FileMind`, `Organize with FileMind`).
- Standard Windows COM / Registry clean registration and uninstallation scripts.

## Module 09: System Tray and Notifications
- Native Windows system tray icon and background standby mode.
- Local Windows toast notifications for scan completions and health alerts.

## Module 10: Security, Testing and Performance
- End-to-end integration test suite.
- Security audit of file permissions and input sanitization against path traversal (`../`).
- Performance profiling of SQLite indexes and file traversal pipelines.

## Module 11: Windows Installer and Deployment
- PyInstaller sidecar compilation of the FastAPI backend.
- Tauri WiX / NSIS Windows single-executable installer (`.msi` / `.exe`).
- Self-contained offline bundling.
