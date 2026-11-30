use serde::{Deserialize, Serialize};

#[derive(Serialize, Deserialize, Clone, Debug)]
pub struct NativeDriveInfo {
    pub id: String,
    pub drive_letter: String,
    pub volume_name: String,
    pub drive_type: String,
    pub filesystem: String,
    pub total_bytes: u64,
    pub used_bytes: u64,
    pub free_bytes: u64,
    pub available_bytes: u64,
    pub used_percent: f64,
    pub is_accessible: bool,
    pub is_system_drive: bool,
    pub status: String,
}

#[cfg(target_os = "windows")]
mod win32_drives {
    use super::NativeDriveInfo;
    use std::ffi::OsString;
    use std::os::windows::ffi::OsStringExt;

    extern "system" {
        fn GetLogicalDrives() -> u32;
        fn GetDriveTypeW(lp_root_path_name: *const u16) -> u32;
        fn GetDiskFreeSpaceExW(
            lp_directory_name: *const u16,
            lp_free_bytes_available: *mut u64,
            lp_total_number_of_bytes: *mut u64,
            lp_total_number_of_free_bytes: *mut u64,
        ) -> i32;
        fn GetVolumeInformationW(
            lp_root_path_name: *const u16,
            lp_volume_name_buffer: *mut u16,
            n_volume_name_size: u32,
            lp_volume_serial_number: *mut u32,
            lp_maximum_component_length: *mut u32,
            lp_file_system_flags: *mut u32,
            lp_file_system_name_buffer: *mut u16,
            n_file_system_name_size: u32,
        ) -> i32;
        fn SetErrorMode(u_mode: u32) -> u32;
    }

    const SEM_FAILCRITICALERRORS: u32 = 0x0001;
    const SEM_NOOPENFILEERRORBOX: u32 = 0x8000;

    pub fn discover_drives() -> Vec<NativeDriveInfo> {
        let mut list = Vec::new();
        unsafe {
            let prev_mode = SetErrorMode(SEM_FAILCRITICALERRORS | SEM_NOOPENFILEERRORBOX);
            let bitmask = GetLogicalDrives();
            let sys_drive = std::env::var("SYSTEMDRIVE")
                .unwrap_or_else(|_| "C:".to_string())
                .to_uppercase();

            for i in 0..26 {
                if (bitmask & (1 << i)) != 0 {
                    let letter = format!("{}:", (b'A' + i) as char);
                    let root_str = format!("{}:\\\0", (b'A' + i) as char);
                    let wide_root: Vec<u16> = root_str.encode_utf16().collect();

                    let raw_type = GetDriveTypeW(wide_root.as_ptr());
                    if raw_type == 1 {
                        // DRIVE_NO_ROOT_DIR
                        continue;
                    }

                    let drive_type = match raw_type {
                        2 => "REMOVABLE",
                        3 => "FIXED",
                        4 => "REMOTE",
                        5 => "CDROM",
                        6 => "RAMDISK",
                        _ => "UNKNOWN",
                    };

                    let mut free_caller: u64 = 0;
                    let mut total: u64 = 0;
                    let mut total_free: u64 = 0;

                    let has_space = GetDiskFreeSpaceExW(
                        wide_root.as_ptr(),
                        &mut free_caller,
                        &mut total,
                        &mut total_free,
                    ) != 0;

                    let mut vol_buf = [0u16; 261];
                    let mut fs_buf = [0u16; 261];
                    let mut vol_name = String::new();
                    let mut fs_name = String::new();

                    if has_space {
                        let ok_vol = GetVolumeInformationW(
                            wide_root.as_ptr(),
                            vol_buf.as_mut_ptr(),
                            260,
                            std::ptr::null_mut(),
                            std::ptr::null_mut(),
                            std::ptr::null_mut(),
                            fs_buf.as_mut_ptr(),
                            260,
                        ) != 0;

                        if ok_vol {
                            let len_vol = vol_buf.iter().position(|&c| c == 0).unwrap_or(0);
                            vol_name = OsString::from_wide(&vol_buf[..len_vol])
                                .to_string_lossy()
                                .to_string();

                            let len_fs = fs_buf.iter().position(|&c| c == 0).unwrap_or(0);
                            fs_name = OsString::from_wide(&fs_buf[..len_fs])
                                .to_string_lossy()
                                .to_string();
                        }
                    }

                    if vol_name.is_empty() {
                        vol_name = if letter == sys_drive {
                            "OS".to_string()
                        } else if drive_type == "FIXED" {
                            format!("Local Disk ({})", letter)
                        } else if drive_type == "REMOVABLE" {
                            format!("Removable Drive ({})", letter)
                        } else {
                            format!("Drive ({})", letter)
                        };
                    }

                    let used = if has_space && total >= total_free {
                        total - total_free
                    } else {
                        0
                    };
                    let pct = if total > 0 {
                        ((used as f64 / total as f64) * 1000.0).round() / 10.0
                    } else {
                        0.0
                    };

                    let status = if has_space {
                        "active"
                    } else if raw_type == 2 || raw_type == 5 {
                        "no_media"
                    } else {
                        "inaccessible"
                    };

                    list.push(NativeDriveInfo {
                        id: letter.clone(),
                        drive_letter: letter.clone(),
                        volume_name: vol_name,
                        drive_type: drive_type.to_string(),
                        filesystem: if fs_name.is_empty() {
                            "NTFS".to_string()
                        } else {
                            fs_name
                        },
                        total_bytes: total,
                        used_bytes: used,
                        free_bytes: total_free,
                        available_bytes: free_caller,
                        used_percent: pct,
                        is_accessible: has_space,
                        is_system_drive: letter == sys_drive,
                        status: status.to_string(),
                    });
                }
            }

            SetErrorMode(prev_mode);
        }
        list
    }
}

#[cfg(not(target_os = "windows"))]
mod win32_drives {
    use super::NativeDriveInfo;
    pub fn discover_drives() -> Vec<NativeDriveInfo> {
        vec![NativeDriveInfo {
            id: "/".to_string(),
            drive_letter: "/".to_string(),
            volume_name: "Root".to_string(),
            drive_type: "FIXED".to_string(),
            filesystem: "ext4".to_string(),
            total_bytes: 512 * 1024 * 1024 * 1024,
            used_bytes: 300 * 1024 * 1024 * 1024,
            free_bytes: 212 * 1024 * 1024 * 1024,
            available_bytes: 212 * 1024 * 1024 * 1024,
            used_percent: 58.5,
            is_accessible: true,
            is_system_drive: true,
            status: "active".to_string(),
        }]
    }
}

#[tauri::command]
fn greet(name: &str) -> String {
    format!("Hello, {}! You've been greeted from Rust!", name)
}

#[tauri::command]
fn select_folder() -> Option<String> {
    rfd::FileDialog::new()
        .set_title("FileMind - Select Folder to Scan")
        .pick_folder()
        .map(|path| path.to_string_lossy().to_string())
}

#[tauri::command]
fn get_system_drives() -> Vec<NativeDriveInfo> {
    win32_drives::discover_drives()
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            greet,
            select_folder,
            get_system_drives
        ])
        .run(tauri::generate_context!())
        .expect("error while running FileMind tauri application");
}
