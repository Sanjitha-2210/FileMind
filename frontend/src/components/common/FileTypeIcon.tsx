import React from "react";
import {
  FileText,
  FileImage,
  FileVideo,
  FileAudio,
  FileArchive,
  FileCode,
  Folder,
  File,
} from "lucide-react";

interface FileTypeIconProps {
  type: string;
  className?: string;
}

export const FileTypeIcon: React.FC<FileTypeIconProps> = ({ type, className = "w-4 h-4" }) => {
  const normalized = type.toLowerCase();

  if (normalized === "folder" || normalized === "directory") {
    return <Folder className={`${className} text-accent-600`} />;
  }
  if (["pdf", "doc", "docx", "txt", "rtf", "odt", "document"].includes(normalized)) {
    return <FileText className={`${className} text-primary-600`} />;
  }
  if (["png", "jpg", "jpeg", "gif", "svg", "webp", "image"].includes(normalized)) {
    return <FileImage className={`${className} text-emerald-600`} />;
  }
  if (["mp4", "mkv", "mov", "avi", "webm", "video"].includes(normalized)) {
    return <FileVideo className={`${className} text-amber-600`} />;
  }
  if (["mp3", "wav", "flac", "aac", "audio"].includes(normalized)) {
    return <FileAudio className={`${className} text-purple-600`} />;
  }
  if (["zip", "rar", "7z", "tar", "gz", "archive"].includes(normalized)) {
    return <FileArchive className={`${className} text-stone-600`} />;
  }
  if (["ts", "tsx", "js", "py", "rs", "html", "css", "json", "code"].includes(normalized)) {
    return <FileCode className={`${className} text-primary-700`} />;
  }

  return <File className={`${className} text-text-muted`} />;
};
