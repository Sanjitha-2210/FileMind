# FileMind Architecture Documentation

## 1. System Overview

**FileMind** is a local-first Windows desktop application architected to intelligently analyze, organize, search, monitor, and maintain local filesystem data without cloud dependencies.

```mermaid
graph TD
    subgraph Frontend["Frontend Layer (Tauri 2 + React 19 + TypeScript)"]
        UI[Desktop UI / Views]
        Tailwind[Tailwind Warm Theme]
        APIService[Frontend API Service Layer]
    end

    subgraph Security["Security & IPC Boundary"]
        TokenCheck[Header: X-FileMind-Auth-Token]
        LoopbackOnly[127.0.0.1 Binding Only]
        CORS[Explicit Origin Check]
    end

    subgraph Backend["Backend Layer (Python 3.14 + FastAPI)"]
        FastAPI[FastAPI Server]
        Router[API v1 Endpoints]
        Pydantic[Pydantic Validation]
        DB[(SQLite Engine / Session)]
    end

    subgraph DesktopRuntime["Desktop Shell"]
        TauriCore[Tauri 2 Core Runtime]
        WebView[Edge WebView2]
    end

    UI --> APIService
    APIService -->|HTTP localhost| TokenCheck
    TokenCheck --> LoopbackOnly
    LoopbackOnly --> CORS
    CORS --> FastAPI
    FastAPI --> Router
    Router --> Pydantic
    Router --> DB
    TauriCore --> WebView
```

---

## 2. Component Architecture

### A. Desktop Runtime & Frontend
- **Tauri 2:** Provides the lightweight desktop window host with secure Edge WebView2 integration, system tray support, and future sidecar management.
- **React 19 + TypeScript (Strict Mode):** Modular component layout with clear separation of views, components, and services.
- **Styling:** Custom Tailwind CSS theme:
  - Background: Warm White (`#FBFBF9`)
  - Primary Accent: Deep Forest Green (`#1E4D38`)
  - Subtle Highlights: Champagne Gold (`#D4AF37`)
  - Neutral/Surfaces: Soft Greys (`#FFFFFF`, `#F3F4F3`)
- **Navigation Shell:** 9 distinct views (Overview, File Organization, Storage Management, Duplicate Finder, Smart Search, File Health, AI Assistant, Activity History, Settings) with verified "Coming soon" state handling.

### B. Local Backend
- **Python 3.14.4:** Modern Python runtime utilizing type hints and standard async libraries.
- **FastAPI:** High-performance REST service providing type-safe endpoint contracts.
- **Pydantic (v2.14+):** Strict validation of incoming and outgoing payloads.
- **SQLAlchemy (v2.1+):** Prepared SQLite engine with session dependency injection.

---

## 3. Security & Safety Model

1. **Localhost Isolation:** The FastAPI server is bound strictly to `127.0.0.1` and will refuse to listen on `0.0.0.0`.
2. **Ephemeral Desktop Token Authentication:** Every API request must supply `X-FileMind-Auth-Token`. Requests without or with an invalid token are rejected with `401 Unauthorized` or `403 Forbidden`.
3. **No Wildcard CORS:** CORS origins are restricted to `localhost:5173`, `127.0.0.1:5173`, and `tauri://localhost`.
4. **Zero Cloud AI / Zero External Uploads:** No external API keys (OpenAI, Gemini, Anthropic) are required or permitted in core architecture.
5. **Read-Only Foundation:** Scanning starts in read-only mode and requires explicit user directory selection before inspection.
