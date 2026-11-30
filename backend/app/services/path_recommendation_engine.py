"""Intelligent Recommended Path Engine (Feature D).

Recommends optimal storage paths across available logical drives based on file purpose,
project identity, storage capacity, and user accessibility.
Never recommends moving Windows-managed files or installed Program Files applications.
"""

import os
from pathlib import Path
from typing import Any

from app.services.context.project_detector import project_detector
from app.services.drive_service import drive_service


class PathRecommendationEngine:
    """Computes intelligent target paths based on project context, file type, and drive capacity."""

    def recommend_path(
        self,
        current_path_str: str,
        is_directory: bool = False,
        file_size_bytes: int = 0,
        available_drives: list[dict[str, Any]] | None = None,
    ) -> dict[str, Any]:
        """Calculates recommended storage destination for a file or directory."""
        current_path = Path(current_path_str)
        fn = current_path.name
        fn_lower = fn.lower()
        drives = available_drives or drive_service.discover_drives(persist=False)

        # Determine target drive: prefer secondary drive (e.g. D:) for large archives/datasets if available & has >10GB free
        system_drive = drive_service.system_drive
        secondary_drive = None
        for d in drives:
            if (
                d["drive_letter"].upper() != system_drive
                and d["is_accessible"]
                and d["free_bytes"] > 10 * 1024 * 1024 * 1024
            ):
                secondary_drive = d["drive_letter"]
                break

        # Check safety: Never recommend moving Windows or Program Files
        parts_lower = [p.lower() for p in current_path.parts]
        if any(
            p in {"windows", "program files", "program files (x86)", "system volume information"}
            for p in parts_lower
        ):
            return {
                "current_path": str(current_path),
                "recommended_path": str(current_path),
                "reason": "Protected Windows system or application location. Modification prohibited.",
                "related_project": "Windows OS",
                "confidence": "High",
                "estimated_storage_impact": 0,
                "risk_level": "High",
                "can_move": False,
            }

        # 1. Directory Project Analysis
        if is_directory:
            # Check for project signatures
            sub_files = []
            try:
                if current_path.exists() and current_path.is_dir():
                    sub_files = [e.name for e in os.scandir(current_path)]
            except PermissionError, OSError:
                pass

            sig = project_detector.detect_project_in_directory(current_path, sub_files)
            if sig:
                target_base = f"{system_drive}\\Users\\{os.environ.get('USERNAME', 'User')}"
                rec_path = f"{target_base}\\{sig.recommended_parent_folder}"
                return {
                    "current_path": str(current_path),
                    "recommended_path": rec_path,
                    "reason": sig.reason,
                    "related_project": sig.project_type,
                    "confidence": sig.confidence,
                    "estimated_storage_impact": file_size_bytes,
                    "risk_level": "Low",
                    "can_move": True,
                }

        # 2. Individual File Analysis
        classification = project_detector.classify_file_nature(fn, str(current_path))
        nature = classification["nature"]
        ext = fn_lower.split(".")[-1] if "." in fn_lower else ""

        user_home = f"{system_drive}\\Users\\{os.environ.get('USERNAME', 'User')}"

        if nature == "installer":
            # Downloads / Software Installers
            rec_path = f"{user_home}\\Downloads\\Installers\\{fn}"
            reason = "Executable installer detected. Centralizing into Downloads/Installers."
            confidence = "High"
            risk = "Low"

        elif nature == "dataset":
            # If secondary drive is available with space, recommend there; otherwise in Documents/Data
            target_drive = (
                secondary_drive
                if (secondary_drive and file_size_bytes > 50 * 1024 * 1024)
                else system_drive
            )
            rec_path = f"{target_drive}\\Data\\{fn}"
            reason = "Structured data asset detected. Recommending dedicated data repository."
            confidence = "High"
            risk = "Low"

        elif nature == "temporary":
            rec_path = str(current_path)
            reason = "Temporary or residual cache file. Recommended for review and cleanup."
            confidence = "High"
            risk = "Low"

        elif ext in {"pdf", "docx", "pptx", "xlsx", "txt"}:
            if any(k in fn_lower for k in {"certificate", "diploma", "cert"}):
                rec_path = f"{user_home}\\Documents\\Certificates\\{fn}"
                reason = "Credential document detected. Moving to Certificates collection."
                confidence = "High"
                risk = "Low"
            else:
                rec_path = f"{user_home}\\Documents\\{fn}"
                reason = "Standard user document. Organizing into Documents."
                confidence = "Medium"
                risk = "Low"

        elif ext in {"jpg", "jpeg", "png", "svg", "webp"}:
            rec_path = f"{user_home}\\Pictures\\{fn}"
            reason = "Image media asset. Consolidating into Pictures."
            confidence = "Medium"
            risk = "Low"

        elif ext in {"mp4", "mkv", "avi", "mov"}:
            target_drive = secondary_drive if secondary_drive else system_drive
            rec_path = f"{target_drive}\\Videos\\{fn}"
            reason = "High-definition video media. Placing in Videos repository."
            confidence = "Medium"
            risk = "Low"

        else:
            rec_path = str(current_path)
            reason = "General file. Kept in current relative structure."
            confidence = "Low"
            risk = "Low"

        return {
            "current_path": str(current_path),
            "recommended_path": rec_path,
            "reason": reason,
            "related_project": nature,
            "confidence": confidence,
            "estimated_storage_impact": file_size_bytes,
            "risk_level": risk,
            "can_move": True,
        }


path_recommendation_engine = PathRecommendationEngine()
