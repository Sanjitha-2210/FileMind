# FileMind

> **Your Intelligent Local File System Manager.**

FileMind is a local-first Windows desktop application designed to intelligently analyze, organize, search, monitor, and maintain files on your computer.

---

## Key Principles

- **100% Local-First:** All processing happens on your local machine. No file uploads, no telemetry, no cloud AI API dependencies.
- **Safety First:** Strict read-only defaults. Folders must be explicitly chosen by the user before scanning; no unexpected disk-wide sweeps.
- **Modern Architecture:** Tauri 2 desktop shell, React 19 + TypeScript frontend with Tailwind CSS, and Python 3.14 FastAPI local backend with SQLite.
- **Desktop Security:** Backend binds strictly to `127.0.0.1` and validates all requests with an authenticated session header (`X-FileMind-Auth-Token`).

---

## Project Structure

```text
FileMind/
├── .gitignore                      # Git ignore rules
├── README.md                       # Main documentation
├── docs/
│   ├── ARCHITECTURE.md             # System & security architecture
│   └── DEVELOPMENT_ROADMAP.md      # 11-module phased roadmap
├── backend/
│   ├── .venv/                      # Python 3.14 virtual environment
│   ├── pyproject.toml              # Ruff & pytest configuration (Python >=3.14,<3.15)
│   ├── requirements.txt            # Pinned backend dependencies
│   ├── app/
│   │   ├── main.py                 # FastAPI application entry (bound to 127.0.0.1)
│   │   ├── api/v1/                 # Endpoints (Health, System)
│   │   ├── core/                   # Config, security tokens, logging
│   │   ├── db/                     # SQLite engine & session factory
│   │   └── schemas/                # Pydantic validation models
│   └── tests/                      # Pytest unit tests
├── frontend/
│   ├── package.json
│   ├── vite.config.ts
│   ├── tailwind.config.ts          # Custom warm palette (Forest green + Champagne gold)
│   └── src/
│       ├── App.tsx                 # Root desktop layout
│       ├── components/             # Layout (Sidebar, Header), Common (ComingSoon)
│       ├── services/               # API clients with X-FileMind-Auth-Token
│       └── views/                  # 9 navigation views
└── src-tauri/                      # Tauri 2 Desktop configuration
    ├── Cargo.toml
    └── tauri.conf.json
```

---

## Quick Start & Development

### 1. Backend Setup (Python 3.14)

```powershell
# Navigate to backend and create virtual environment if not already created
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1

# Install dependencies
pip install -r requirements.txt

# Run linting and unit tests
ruff check app tests
pytest

# Start the local development server (binds to 127.0.0.1:8000)
uvicorn app.main:app --host 127.0.0.1 --port 8000 --reload
```

### 2. Frontend Setup (React + Vite)

```powershell
# Navigate to frontend
cd frontend

# Install dependencies
npm install

# Run TypeScript checks
npm run build

# Start the Vite development server (http://127.0.0.1:5173)
npm run dev
```

### 3. Verification

- Open `http://127.0.0.1:5173` in your browser.
- The top-right badge will display **Backend: Connected (Python 3.14.x)** when both services are active.
- Accessing `http://127.0.0.1:8000/api/v1/health` directly without the `X-FileMind-Auth-Token` header returns `401 Unauthorized`.
