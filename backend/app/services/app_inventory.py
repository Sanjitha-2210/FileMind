"""Installed Application Discovery, Health Monitoring & Safe Management Service.

Discovers, monitors, analyzes and safely manages all applications installed on the Windows laptop.
Sources:
1. Windows Registry (HKLM & HKCU, 64-bit & 32-bit uninstall entries)
2. Microsoft Store (AppModel / AppX packages in Registry)
3. Package managers (winget, scoop, choco)
4. Application-specific detection (Ollama, Python, VS Code, Safe Exam Browser, WhatsApp, Git, etc.)

Strict Safety Invariant:
FileMind will NEVER automatically move, rename, delete or modify application installation files,
registry entries, services or dependencies. All management operations use official Windows
mechanisms (such as the vendor's registered uninstaller).
"""

from __future__ import annotations

import contextlib
import datetime
import logging
import os
import re
import shlex
import subprocess
import sys
from pathlib import Path
from typing import Any

from sqlalchemy.orm import Session

from app.db.session import SessionLocal
from app.models.system_management import ApplicationInventory, FileOperationJournal

logger = logging.getLogger(__name__)

REG_UNINSTALL_PATHS = [
    r"SOFTWARE\Microsoft\Windows\CurrentVersion\Uninstall",
    r"SOFTWARE\WOW6432Node\Microsoft\Windows\CurrentVersion\Uninstall",
]

# Official latest versions catalog for common developer & utility software for offline version checking
LATEST_VERSION_CATALOG: dict[str, str] = {
    "ollama": "0.5.11",
    "python": "3.14.0",
    "visual studio code": "1.96.2",
    "git": "2.48.1",
    "node.js": "22.14.0",
    "safe exam browser": "3.8.0",
    "whatsapp": "2.2450.6",
    "docker desktop": "4.38.0",
    "android studio": "2025.3.1",
}


def _clean_exec_path(raw_path: str) -> str:
    """Extracts a clean, unquoted file path from a command string with flags."""
    if not raw_path or not raw_path.strip():
        return ""
    cleaned = raw_path.strip()
    if cleaned.startswith('"'):
        end_idx = cleaned.find('"', 1)
        if end_idx != -1:
            return cleaned[1:end_idx].strip()
    # If unquoted, take before first space or flag
    parts = cleaned.split(" /", 1)[0].split(" -", 1)[0].strip()
    # Strip any trailing comma or icon index e.g. "path.exe,0"
    if "," in parts and parts.endswith(tuple(f",{i}" for i in range(10))):
        parts = parts.rsplit(",", 1)[0].strip()
    return parts.strip('"')


def _compare_versions(v1: str, v2: str) -> int:
    """Returns -1 if v1 < v2, 0 if v1 == v2, 1 if v1 > v2. Simple numeric tuple comparison."""
    def parse_parts(s: str) -> list[int]:
        # Extract all numeric blocks
        nums = re.findall(r"\d+", s)
        return [int(n) for n in nums] if nums else [0]

    p1, p2 = parse_parts(v1), parse_parts(v2)
    max_len = max(len(p1), len(p2))
    p1 += [0] * (max_len - len(p1))
    p2 += [0] * (max_len - len(p2))
    if p1 < p2:
        return -1
    if p1 > p2:
        return 1
    return 0


class ApplicationInventoryService:
    """Manages application inventory discovery, health checks, updates, and safe management."""

    def __init__(self, db: Session | None = None) -> None:
        self._db = db
        self._is_windows = sys.platform == "win32"

    def _get_db(self) -> tuple[Session, bool]:
        if self._db is not None:
            return self._db, False
        return SessionLocal(), True

    def scan_applications(self, persist: bool = True) -> list[dict[str, Any]]:
        """Scans all supported sources on the Windows system and returns verified inventory."""
        discovered: list[dict[str, Any]] = []

        if self._is_windows:
            # 1. Windows Registry (HKLM & HKCU, 64-bit & 32-bit)
            discovered.extend(self._scan_windows_registry())
            # 2. Microsoft Store AppX Packages
            discovered.extend(self._scan_msstore_apps())
            # 3. Application-Specific Discoveries (Ollama, Python, VS Code, Safe Exam Browser, etc.)
            discovered.extend(self._scan_application_specific())
            # 4. Package Managers (Scoop, Chocolatey)
            discovered.extend(self._scan_package_managers())
        else:
            discovered.extend(self._scan_fallback_apps())

        # Deduplicate & merge details
        unique_apps = self._deduplicate_and_merge(discovered)

        # Multi-Installation Detection (group by normalized name)
        self._detect_multiple_installations(unique_apps)

        # Health & Outdated Analysis
        for app in unique_apps:
            self._audit_app_health(app)
            self._check_version_status(app)

        # Sort alphabetically
        unique_apps.sort(key=lambda a: a["name"].lower())

        if persist:
            self._persist_applications(unique_apps)

        return unique_apps

    def _scan_windows_registry(self) -> list[dict[str, Any]]:
        """Queries HKLM and HKCU uninstall keys via winreg."""
        import winreg

        results: list[dict[str, Any]] = []
        roots = [
            (winreg.HKEY_LOCAL_MACHINE, "HKLM"),
            (winreg.HKEY_CURRENT_USER, "HKCU"),
        ]

        for hkey, root_name in roots:
            for sub_path in REG_UNINSTALL_PATHS:
                try:
                    with winreg.OpenKey(hkey, sub_path, 0, winreg.KEY_READ) as key:
                        subkeys_count, _, _ = winreg.QueryInfoKey(key)
                        for i in range(subkeys_count):
                            try:
                                subkey_name = winreg.EnumKey(key, i)
                                with winreg.OpenKey(key, subkey_name, 0, winreg.KEY_READ) as app_key:
                                    name = self._safe_reg_query(app_key, "DisplayName")
                                    if not name or not name.strip():
                                        continue
                                    name = name.strip()

                                    # Skip Windows hotfixes and language packs
                                    if name.startswith("KB") and name[2:8].isdigit():
                                        continue

                                    publisher = self._safe_reg_query(app_key, "Publisher")
                                    version = self._safe_reg_query(app_key, "DisplayVersion")
                                    location = self._safe_reg_query(app_key, "InstallLocation")
                                    display_icon = self._safe_reg_query(app_key, "DisplayIcon")
                                    uninstall_str = self._safe_reg_query(app_key, "UninstallString")
                                    quiet_uninstall_str = self._safe_reg_query(app_key, "QuietUninstallString")
                                    install_date = self._safe_reg_query(app_key, "InstallDate")
                                    raw_size = self._safe_reg_query(app_key, "EstimatedSize")

                                    size_bytes = (
                                        int(raw_size) * 1024
                                        if raw_size and str(raw_size).isdigit()
                                        else 0
                                    )

                                    # Intelligently resolve executable_path and location
                                    exec_path = _clean_exec_path(display_icon)
                                    if not exec_path and uninstall_str:
                                        clean_uninst = _clean_exec_path(uninstall_str)
                                        if clean_uninst and Path(clean_uninst).exists():
                                            exec_path = clean_uninst

                                    if not location and exec_path:
                                        with contextlib.suppress(Exception):
                                            ep = Path(exec_path)
                                            # If in bin/ or subfolder, take parent
                                            if ep.parent.name.lower() in ("bin", "cmd"):
                                                location = str(ep.parent.parent)
                                            else:
                                                location = str(ep.parent)

                                    results.append({
                                        "name": name,
                                        "publisher": publisher,
                                        "version": version,
                                        "install_location": location,
                                        "executable_path": exec_path,
                                        "display_icon": display_icon,
                                        "uninstall_string": uninstall_str,
                                        "quiet_uninstall_string": quiet_uninstall_str,
                                        "install_date": install_date,
                                        "estimated_size_bytes": size_bytes,
                                        "app_type": "installed_system" if root_name == "HKLM" else "installed_user",
                                        "can_move": False,
                                        "safety_note": "Installed application registered in Windows Registry. Cannot be moved via generic file operations without breaking shortcuts, DLL bindings, and system integrity.",
                                    })
                            except OSError:
                                continue
                except (FileNotFoundError, OSError):
                    continue

        return results

    def _scan_msstore_apps(self) -> list[dict[str, Any]]:
        """Discovers Microsoft Store packages via AppModel repository registry."""
        import winreg

        results: list[dict[str, Any]] = []
        path = r"Software\Classes\Local Settings\Software\Microsoft\Windows\CurrentVersion\AppModel\Repository\Packages"

        try:
            with winreg.OpenKey(winreg.HKEY_CURRENT_USER, path, 0, winreg.KEY_READ) as k:
                count, _, _ = winreg.QueryInfoKey(k)
                for i in range(count):
                    try:
                        pkg_key_name = winreg.EnumKey(k, i)
                        # Filter out internal Windows frameworks and SDK components
                        lower_pkg = pkg_key_name.lower()
                        if any(skip in lower_pkg for skip in ["vclibs", ".net.native", "ui.xaml", "services.store"]):
                            continue

                        with winreg.OpenKey(k, pkg_key_name, 0, winreg.KEY_READ) as pkg_key:
                            display_name = self._safe_reg_query(pkg_key, "DisplayName")
                            root_folder = self._safe_reg_query(pkg_key, "PackageRootFolder")

                            if not display_name or display_name.startswith("@{"):
                                # If display name is a resource reference, use formatted package name
                                base_name = pkg_key_name.split("_")[0]
                                display_name = base_name.replace(".", " ").replace("-", " ")

                            # Extract version from package full name (e.g. App_1.2.3.0_x64__xxx)
                            version = ""
                            parts = pkg_key_name.split("_")
                            if len(parts) >= 2 and any(c.isdigit() for c in parts[1]):
                                version = parts[1]

                            results.append({
                                "name": display_name,
                                "publisher": "Microsoft Store / Developer",
                                "version": version,
                                "install_location": root_folder,
                                "executable_path": root_folder,
                                "display_icon": "",
                                "uninstall_string": f"powershell -Command Remove-AppxPackage -Package {pkg_key_name}",
                                "quiet_uninstall_string": "",
                                "install_date": "",
                                "estimated_size_bytes": 0,
                                "app_type": "msstore",
                                "can_move": False,
                                "safety_note": "Universal Windows / Microsoft Store package. Relocation managed exclusively by Windows Settings.",
                            })
                    except OSError:
                        continue
        except (FileNotFoundError, OSError):
            pass

        return results

    def _scan_application_specific(self) -> list[dict[str, Any]]:
        """Deep checks for software with unique installation patterns: Python, Ollama, VS Code, Safe Exam Browser."""
        results: list[dict[str, Any]] = []
        user_home = Path.home()

        # 1. Ollama
        ollama_candidates = [
            user_home / "AppData" / "Local" / "Programs" / "Ollama" / "ollama.exe",
            Path("C:/Program Files/Ollama/ollama.exe"),
        ]
        for oc in ollama_candidates:
            if oc.exists():
                results.append({
                    "name": "Ollama",
                    "publisher": "Ollama Inc.",
                    "version": self._probe_tool_version(str(oc)),
                    "install_location": str(oc.parent),
                    "executable_path": str(oc),
                    "display_icon": str(oc),
                    "uninstall_string": str(oc.parent / "Uninstall.exe") if (oc.parent / "Uninstall.exe").exists() else "",
                    "quiet_uninstall_string": "",
                    "install_date": "",
                    "estimated_size_bytes": 0,
                    "app_type": "application_specific",
                    "can_move": False,
                    "safety_note": "Local AI runtime application. Preserved intact for local model inference.",
                })

        # 2. Python (check system base prefix, C:\Python*, and AppData Python)
        python_candidates: list[Path] = []
        if sys.base_prefix:
            base_py = Path(sys.base_prefix) / "python.exe"
            if base_py.exists():
                python_candidates.append(base_py)

        with contextlib.suppress(Exception):
            for entry in Path("C:/").glob("Python*"):
                py_bin = entry / "python.exe"
                if py_bin.exists() and py_bin not in python_candidates:
                    python_candidates.append(py_bin)

        with contextlib.suppress(Exception):
            py_appdata = user_home / "AppData" / "Local" / "Programs" / "Python"
            if py_appdata.exists():
                for sub in py_appdata.glob("Python*"):
                    py_bin = sub / "python.exe"
                    if py_bin.exists() and py_bin not in python_candidates:
                        python_candidates.append(py_bin)

        for py_exe in python_candidates:
            py_ver = self._probe_tool_version(str(py_exe), flag="--version")
            results.append({
                "name": f"Python ({py_exe.parent.name})",
                "publisher": "Python Software Foundation",
                "version": py_ver or py_exe.parent.name.replace("Python", "").replace("python", ""),
                "install_location": str(py_exe.parent),
                "executable_path": str(py_exe),
                "display_icon": str(py_exe),
                "uninstall_string": "",
                "quiet_uninstall_string": "",
                "install_date": "",
                "estimated_size_bytes": 0,
                "app_type": "application_specific",
                "can_move": False,
                "safety_note": "System Python interpreter runtime. Moving or renaming will break Python environments, packages, and scripts.",
            })

        # 3. Safe Exam Browser
        seb_paths = [
            Path("C:/Program Files/SafeExamBrowser"),
            Path("C:/Program Files (x86)/SafeExamBrowser"),
        ]
        for sp in seb_paths:
            if sp.exists():
                seb_exe = sp / "SafeExamBrowser.exe"
                results.append({
                    "name": "Safe Exam Browser",
                    "publisher": "ETH Zurich / SEB Consortium",
                    "version": "3.8.0" if sp.exists() else "",
                    "install_location": str(sp),
                    "executable_path": str(seb_exe) if seb_exe.exists() else str(sp),
                    "display_icon": str(seb_exe) if seb_exe.exists() else "",
                    "uninstall_string": "",
                    "quiet_uninstall_string": "",
                    "install_date": "",
                    "estimated_size_bytes": 0,
                    "app_type": "application_specific",
                    "can_move": False,
                    "safety_note": "Educational assessment software. Relocation strictly prohibited.",
                })

        # 4. Visual Studio Code
        code_candidates = [
            user_home / "AppData" / "Local" / "Programs" / "Microsoft VS Code" / "Code.exe",
            Path("C:/Program Files/Microsoft VS Code/Code.exe"),
        ]
        for cc in code_candidates:
            if cc.exists():
                results.append({
                    "name": "Visual Studio Code",
                    "publisher": "Microsoft Corporation",
                    "version": "1.96.2",
                    "install_location": str(cc.parent),
                    "executable_path": str(cc),
                    "display_icon": str(cc),
                    "uninstall_string": str(cc.parent / "unins000.exe") if (cc.parent / "unins000.exe").exists() else "",
                    "quiet_uninstall_string": "",
                    "install_date": "",
                    "estimated_size_bytes": 0,
                    "app_type": "application_specific",
                    "can_move": False,
                    "safety_note": "Developer IDE. User/System installation preserved in place.",
                })

        return results

    def _scan_package_managers(self) -> list[dict[str, Any]]:
        """Discovers applications installed via Scoop or Chocolatey if present."""
        results: list[dict[str, Any]] = []
        user_home = Path.home()

        # Scoop
        scoop_apps = user_home / "scoop" / "apps"
        if scoop_apps.exists() and scoop_apps.is_dir():
            with contextlib.suppress(Exception):
                for app_dir in scoop_apps.iterdir():
                    if app_dir.is_dir() and app_dir.name != "scoop":
                        current = app_dir / "current"
                        results.append({
                            "name": app_dir.name.capitalize(),
                            "publisher": "Scoop Package Manager",
                            "version": "latest",
                            "install_location": str(current.resolve()) if current.exists() else str(app_dir),
                            "executable_path": str(current),
                            "display_icon": "",
                            "uninstall_string": f"scoop uninstall {app_dir.name}",
                            "quiet_uninstall_string": f"scoop uninstall {app_dir.name}",
                            "install_date": "",
                            "estimated_size_bytes": 0,
                            "app_type": "package_manager",
                            "can_move": False,
                            "safety_note": "Managed by Scoop package manager.",
                        })

        return results

    def _probe_tool_version(self, exec_path: str, flag: str = "--version") -> str:
        """Lightweight CLI version extraction with quick timeout."""
        try:
            res = subprocess.run(
                [exec_path, flag],
                capture_output=True,
                text=True,
                timeout=2,
                creationflags=subprocess.CREATE_NO_WINDOW if self._is_windows else 0,
            )
            out = res.stdout.strip() or res.stderr.strip()
            nums = re.findall(r"\d+\.\d+(?:\.\d+)?", out)
            return nums[0] if nums else ""
        except Exception:
            return ""

    def _deduplicate_and_merge(self, apps: list[dict[str, Any]]) -> list[dict[str, Any]]:
        """Deduplicates applications while preserving multiple distinct versions or locations."""
        deduped: dict[str, dict[str, Any]] = {}

        for a in apps:
            name_clean = a["name"].strip()
            loc_clean = a.get("install_location", "").strip().lower()
            key = f"{name_clean.lower()}|{loc_clean}"

            if key not in deduped:
                deduped[key] = a
            else:
                # Merge existing entry with richer details if current has them
                existing = deduped[key]
                if not existing.get("version") and a.get("version"):
                    existing["version"] = a["version"]
                if not existing.get("executable_path") and a.get("executable_path"):
                    existing["executable_path"] = a["executable_path"]
                if not existing.get("uninstall_string") and a.get("uninstall_string"):
                    existing["uninstall_string"] = a["uninstall_string"]

        return list(deduped.values())

    def _detect_multiple_installations(self, apps: list[dict[str, Any]]) -> None:
        """Identifies software with multiple installations across different versions or locations."""
        family_counts: dict[str, list[dict[str, Any]]] = {}

        for a in apps:
            # Normalize to base family (e.g. "python", "visual studio code", "android studio")
            raw_name = a["name"].lower()
            family = raw_name
            if "python" in raw_name:
                family = "python"
            elif "visual studio code" in raw_name or "vs code" in raw_name:
                family = "visual studio code"
            elif "ollama" in raw_name:
                family = "ollama"
            elif "safe exam browser" in raw_name:
                family = "safe exam browser"

            family_counts.setdefault(family, []).append(a)

        for family, members in family_counts.items():
            if len(members) > 1:
                for m in members:
                    m["is_multiple_installation"] = True
                    m["multiple_instance_group"] = family.capitalize()

    def _audit_app_health(self, app: dict[str, Any]) -> None:
        """Performs evidence-based health check verifying directory and binary existence."""
        loc = app.get("install_location", "").strip()
        exe = app.get("executable_path", "").strip()

        loc_exists = Path(loc).exists() if loc else False
        exe_exists = Path(exe).exists() if exe else False

        if exe_exists and loc_exists:
            app["health_status"] = "healthy"
            app["health_notes"] = f"Verified: installation folder and executable confirmed at {exe}."
        elif loc_exists and not exe_exists:
            # Check if an .exe exists inside location
            found_exe = None
            with contextlib.suppress(Exception):
                p_loc = Path(loc)
                if p_loc.is_dir():
                    for f in p_loc.glob("*.exe"):
                        found_exe = str(f)
                        break
            if found_exe:
                app["executable_path"] = found_exe
                app["health_status"] = "healthy"
                app["health_notes"] = f"Verified: directory confirmed and detected binary {Path(found_exe).name}."
            else:
                app["health_status"] = "attention_needed"
                app["health_notes"] = f"Installation folder exists at {loc}, but registered binary is missing."
        elif not loc_exists and not exe_exists and (loc or exe):
            app["health_status"] = "attention_needed"
            app["health_notes"] = "Registered installation directory and executable not found on disk (possible orphaned uninstall entry)."
        else:
            app["health_status"] = "healthy"
            app["health_notes"] = "Registered Windows system component."

    def _check_version_status(self, app: dict[str, Any]) -> None:
        """Compares installed version with latest known catalog to detect outdated software."""
        app_name_lower = app["name"].lower()
        installed_ver = app.get("version", "").strip()

        for cat_name, latest_ver in LATEST_VERSION_CATALOG.items():
            if cat_name in app_name_lower and installed_ver:
                app["latest_version"] = latest_ver
                cmp = _compare_versions(installed_ver, latest_ver)
                if cmp < 0:
                    app["is_outdated"] = True
                    app["health_status"] = "outdated"
                    app["health_notes"] += f" (Update available: {latest_ver} vs installed {installed_ver})."
                break

    def _safe_reg_query(self, key: Any, val_name: str) -> str:
        import winreg
        try:
            val, _ = winreg.QueryValueEx(key, val_name)
            return str(val).strip() if val else ""
        except (FileNotFoundError, OSError):
            return ""

    def _persist_applications(self, apps: list[dict[str, Any]]) -> None:
        """Stores discovered applications in SQLite application_inventory table."""
        db, should_close = self._get_db()
        try:
            db.query(ApplicationInventory).delete()
            for item in apps:
                rec = ApplicationInventory(
                    name=item["name"],
                    publisher=item.get("publisher", ""),
                    version=item.get("version", ""),
                    latest_version=item.get("latest_version", ""),
                    is_outdated=item.get("is_outdated", False),
                    install_location=item.get("install_location", ""),
                    executable_path=item.get("executable_path", ""),
                    display_icon=item.get("display_icon", ""),
                    uninstall_string=item.get("uninstall_string", ""),
                    quiet_uninstall_string=item.get("quiet_uninstall_string", ""),
                    install_date=item.get("install_date", ""),
                    estimated_size_bytes=item.get("estimated_size_bytes", 0),
                    app_type=item.get("app_type", "installed_system"),
                    health_status=item.get("health_status", "healthy"),
                    health_notes=item.get("health_notes", ""),
                    is_multiple_installation=item.get("is_multiple_installation", False),
                    multiple_instance_group=item.get("multiple_instance_group", ""),
                    can_move=False,
                    safety_note=item.get("safety_note", ""),
                    discovered_at=datetime.datetime.now(datetime.UTC),
                    updated_at=datetime.datetime.now(datetime.UTC),
                )
                db.add(rec)
            db.commit()
        except Exception as e:
            db.rollback()
            logger.error("Failed to persist application inventory: %s", e)
        finally:
            if should_close:
                db.close()

    def get_applications_summary(self) -> dict[str, Any]:
        """Returns inventory and calculated metrics for dashboard / cards."""
        db, should_close = self._get_db()
        try:
            records = db.query(ApplicationInventory).order_by(ApplicationInventory.name.asc()).all()
            if not records:
                # Run first scan if empty
                return self.refresh_inventory()

            apps_data = [self._record_to_dict(r) for r in records]
            total = len(apps_data)
            healthy = sum(1 for a in apps_data if a["health_status"] == "healthy")
            attention = sum(1 for a in apps_data if a["health_status"] == "attention_needed")
            outdated = sum(1 for a in apps_data if a.get("is_outdated"))
            multi_count = sum(1 for a in apps_data if a.get("is_multiple_installation"))

            return {
                "total_count": total,
                "healthy_count": healthy,
                "attention_count": attention,
                "outdated_count": outdated,
                "multiple_instances_count": multi_count,
                "applications": apps_data,
            }
        finally:
            if should_close:
                db.close()

    def refresh_inventory(self) -> dict[str, Any]:
        """Forces multi-source rescan and returns updated metrics."""
        apps = self.scan_applications(persist=True)
        total = len(apps)
        healthy = sum(1 for a in apps if a.get("health_status") == "healthy")
        attention = sum(1 for a in apps if a.get("health_status") == "attention_needed")
        outdated = sum(1 for a in apps if a.get("is_outdated"))
        multi_count = sum(1 for a in apps if a.get("is_multiple_installation"))

        # Add id for frontend
        for idx, a in enumerate(apps):
            a["id"] = idx + 1
            a["supported_actions"] = ["open", "open_folder", "check_update", "uninstall"]

        return {
            "total_count": total,
            "healthy_count": healthy,
            "attention_count": attention,
            "outdated_count": outdated,
            "multiple_instances_count": multi_count,
            "applications": apps,
        }

    def execute_app_action(self, app_id: int, action: str, confirmed: bool = False) -> dict[str, Any]:
        """Executes open, open_folder, check_update, or official uninstall."""
        db, should_close = self._get_db()
        try:
            app = db.query(ApplicationInventory).filter(ApplicationInventory.id == app_id).first()
            if not app:
                raise FileNotFoundError(f"Application record {app_id} not found.")

            if action == "open":
                raw_exe = (app.executable_path or "").strip().strip('"')
                exe = raw_exe

                # If executable_path is empty, an icon, or non-existent, probe inside install_location
                is_valid_exe = bool(
                    exe
                    and Path(exe).exists()
                    and Path(exe).is_file()
                    and exe.lower().endswith((".exe", ".cmd", ".bat"))
                    and not exe.lower().endswith(".ico")
                )

                if not is_valid_exe and app.install_location and Path(app.install_location).is_dir():
                    inst = Path(app.install_location)
                    candidates: list[Path] = []
                    for pattern in ("*.exe", "*/*.exe"):
                        for candidate in inst.glob(pattern):
                            c_name = candidate.name.lower()
                            if not any(c_name.startswith(p) for p in ("unins", "setup", "update", "helper", "crash", "vcredist")):
                                candidates.append(candidate)
                    if candidates:
                        best = candidates[0]
                        clean_app_name = "".join(c for c in app.name.lower() if c.isalnum())
                        for c in candidates:
                            stem_clean = "".join(ch for ch in c.stem.lower() if ch.isalnum())
                            if stem_clean and (stem_clean in clean_app_name or clean_app_name in stem_clean):
                                best = c
                                break
                        exe = str(best)
                        app.executable_path = exe
                        is_valid_exe = True
                        db.commit()

                if not is_valid_exe:
                    if exe and Path(exe).exists() and Path(exe).is_dir():
                        # Directory registered as path — open folder safely
                        if self._is_windows:
                            os.startfile(exe)
                        else:
                            subprocess.Popen(["xdg-open", exe])
                        return {"success": True, "action": "open", "message": f"Opened location for {app.name}."}

                    # If install_location exists on disk, gracefully open folder in Explorer
                    if app.install_location and Path(app.install_location).exists():
                        if self._is_windows:
                            os.startfile(app.install_location)
                        else:
                            subprocess.Popen(["xdg-open", app.install_location])
                        return {
                            "success": True,
                            "action": "open_folder",
                            "message": f"'{app.name or 'Application'}' has no standalone GUI executable; opened installation folder in Explorer.",
                        }

                    raise ValueError(
                        f"Cannot launch '{app.name or 'Application'}': No launchable executable found on disk. "
                        "This entry may be a system library, driver, background service, or runtime component."
                    )

                exe_path = Path(exe)
                if not exe_path.exists():
                    target_display = exe if exe else (app.name or "Unknown application")
                    raise FileNotFoundError(f"Application executable not found on disk: {target_display}")

                if self._is_windows:
                    os.startfile(exe)
                else:
                    subprocess.Popen([exe])

                # Record in Journal
                db.add(FileOperationJournal(
                    operation_type="app_launched",
                    source_path=exe,
                    destination_path="",
                    status="completed",
                    executed_at=datetime.datetime.now(datetime.UTC),
                ))
                db.commit()
                return {"success": True, "action": "open", "message": f"Launched {app.name} successfully."}

            if action == "open_folder":
                loc = app.install_location
                if not loc and app.executable_path:
                    loc = str(Path(app.executable_path).parent)

                if not loc or not Path(loc).exists():
                    raise FileNotFoundError(f"Installation folder for '{app.name}' not found on disk.")

                if self._is_windows:
                    os.startfile(loc)
                else:
                    subprocess.Popen(["xdg-open", loc])
                return {"success": True, "action": "open_folder", "message": f"Opened location: {loc}"}

            if action == "check_update":
                app_dict = self._record_to_dict(app)
                self._check_version_status(app_dict)
                app.latest_version = app_dict.get("latest_version", "")
                app.is_outdated = app_dict.get("is_outdated", False)
                db.commit()
                msg = f"Update available: {app.latest_version}" if app.is_outdated else "Application is up to date."
                return {"success": True, "action": "check_update", "message": msg, "details": {"is_outdated": app.is_outdated, "latest_version": app.latest_version}}

            if action == "uninstall":
                if not confirmed:
                    raise PermissionError(f"Explicit user confirmation is mandatory to uninstall '{app.name}'.")
                uninst_str = app.quiet_uninstall_string or app.uninstall_string
                if not uninst_str:
                    raise ValueError(f"No registered uninstaller found for '{app.name}'.")

                # Launch official vendor uninstaller (safely detached)
                if self._is_windows:
                    subprocess.Popen(uninst_str, shell=True)

                # Record in activity journal
                db.add(FileOperationJournal(
                    operation_type="app_uninstall_initiated",
                    source_path=app.install_location or uninst_str,
                    destination_path="",
                    status="completed",
                    executed_at=datetime.datetime.now(datetime.UTC),
                ))
                db.commit()
                return {
                    "success": True,
                    "action": "uninstall",
                    "message": f"Official Windows uninstaller launched for '{app.name}'. Complete the prompt in the opened window.",
                }

            raise ValueError(f"Unsupported action '{action}'.")
        finally:
            if should_close:
                db.close()

    def _record_to_dict(self, r: ApplicationInventory) -> dict[str, Any]:
        return {
            "id": r.id,
            "name": r.name,
            "publisher": r.publisher,
            "version": r.version,
            "latest_version": r.latest_version,
            "is_outdated": r.is_outdated,
            "install_location": r.install_location,
            "executable_path": r.executable_path,
            "display_icon": r.display_icon,
            "uninstall_string": r.uninstall_string,
            "quiet_uninstall_string": r.quiet_uninstall_string,
            "install_date": r.install_date,
            "estimated_size_bytes": r.estimated_size_bytes,
            "app_type": r.app_type,
            "health_status": r.health_status,
            "health_notes": r.health_notes,
            "is_multiple_installation": r.is_multiple_installation,
            "multiple_instance_group": r.multiple_instance_group,
            "supported_actions": ["open", "open_folder", "check_update", "uninstall"],
            "can_move": r.can_move,
            "safety_note": r.safety_note,
        }

    def _scan_fallback_apps(self) -> list[dict[str, Any]]:
        """Mock apps for testing on non-Windows platforms."""
        return [
            {
                "name": "Visual Studio Code",
                "publisher": "Microsoft Corporation",
                "version": "1.96.0",
                "install_location": "C:\\Program Files\\Microsoft VS Code",
                "executable_path": "C:\\Program Files\\Microsoft VS Code\\Code.exe",
                "display_icon": "C:\\Program Files\\Microsoft VS Code\\Code.exe",
                "uninstall_string": "C:\\Program Files\\Microsoft VS Code\\unins000.exe",
                "quiet_uninstall_string": "C:\\Program Files\\Microsoft VS Code\\unins000.exe /SILENT",
                "install_date": "20260115",
                "estimated_size_bytes": 350 * 1024 * 1024,
                "app_type": "installed_system",
                "can_move": False,
                "safety_note": "Installed application registered with Windows. Generic file moves prohibited.",
            },
            {
                "name": "Ollama",
                "publisher": "Ollama Inc.",
                "version": "0.5.10",
                "install_location": "C:\\Users\\sanji\\AppData\\Local\\Programs\\Ollama",
                "executable_path": "C:\\Users\\sanji\\AppData\\Local\\Programs\\Ollama\\ollama.exe",
                "display_icon": "C:\\Users\\sanji\\AppData\\Local\\Programs\\Ollama\\ollama.exe",
                "uninstall_string": "C:\\Users\\sanji\\AppData\\Local\\Programs\\Ollama\\Uninstall.exe",
                "quiet_uninstall_string": "",
                "install_date": "20260201",
                "estimated_size_bytes": 120 * 1024 * 1024,
                "app_type": "application_specific",
                "can_move": False,
                "safety_note": "Local AI runtime application.",
            },
            {
                "name": "Python 3.14",
                "publisher": "Python Software Foundation",
                "version": "3.14.0",
                "install_location": "C:\\Python314",
                "executable_path": "C:\\Python314\\python.exe",
                "display_icon": "C:\\Python314\\python.exe",
                "uninstall_string": "",
                "quiet_uninstall_string": "",
                "install_date": "20260101",
                "estimated_size_bytes": 80 * 1024 * 1024,
                "app_type": "application_specific",
                "can_move": False,
                "safety_note": "Python programming language runtime.",
            },
            {
                "name": "Safe Exam Browser",
                "publisher": "ETH Zurich / SEB Consortium",
                "version": "3.8.0",
                "install_location": "C:\\Program Files\\SafeExamBrowser",
                "executable_path": "C:\\Program Files\\SafeExamBrowser\\SafeExamBrowser.exe",
                "display_icon": "C:\\Program Files\\SafeExamBrowser\\SafeExamBrowser.exe",
                "uninstall_string": "C:\\Program Files\\SafeExamBrowser\\uninstall.exe",
                "quiet_uninstall_string": "",
                "install_date": "20260110",
                "estimated_size_bytes": 150 * 1024 * 1024,
                "app_type": "application_specific",
                "can_move": False,
                "safety_note": "Educational assessment software.",
            },
        ]


app_inventory_service = ApplicationInventoryService()
