//! Finding the operator's ArtLux projects on disk.
//!
//! ROOTS, NOT DRIVES. Desktop / Documents / Videos by default, plus any folder the user adds. A
//! whole-drive sweep sounds thorough and is mostly a way to spend twenty seconds walking
//! `Windows\WinSxS`; an explicit "scan this folder" covers the rest.
//!
//! THE ONE DE-DUP RULE, ported from plugins/show-control/src/projectScanner.ts rather than invented
//! again: a directory containing `project.artlux` IS a portable project -- emit it once and do not
//! descend, because its `assets/` holds nothing worth listing and a nested `.artlux` there is a
//! working copy. Otherwise emit each loose `*.artlux` and recurse. Without it every example set
//! appears twice, once as a folder and once as its contents.
//!
//! DELIBERATE DIVERGENCE from that scanner: it also accepts `.json`, which is right for a single
//! directory the operator pointed at, and wrong here. This walks whole home directories, where
//! `.json` files are overwhelmingly not ArtLux projects, and a project list padded with `tsconfig`
//! and `package.json` is worse than a short one.

use serde::{Deserialize, Serialize};
use std::collections::HashSet;
use std::fs;
use std::io::Read;
use std::path::{Path, PathBuf};
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{Instant, UNIX_EPOCH};

pub const PROJECT_FILENAME: &str = "project.artlux";
const EXT: &str = "artlux";

/// How deep to walk from each root. Six is enough for `Documents/Shows/2026/VenueName/project/` and
/// stops well short of a node_modules-shaped tarpit. NOT the constants projectFolder.ts uses -- that
/// walks a single project's own assets, this walks a home directory.
const MAX_DEPTH: usize = 6;
/// Caps. Whichever hits first stops the walk, and the reason is REPORTED -- a silently truncated
/// library reads as "you have no projects", which is a lie the user cannot see.
const MAX_ENTRIES: usize = 4000;
const MAX_SECONDS: u64 = 20;

/// Directory names never worth descending into. Case-insensitive; anything dot-prefixed is skipped
/// too. `Windows\WinSxS` alone can hold hundreds of thousands of files and contains no projects.
const IGNORE: &[&str] = &[
    "node_modules", "$recycle.bin", "system volume information", "windows",
    "program files", "program files (x86)", "programdata", "appdata",
    "application data", "onedrivetemp", "release", "out", "dist", "build",
    "target", "venv", "__pycache__", "library", ".git", ".svn",
];

#[derive(Debug, Clone, Serialize)]
pub struct ProjectEntry {
    /// The loadable `.artlux` file -- exactly the string `ArtLux.exe --project=` expects.
    pub path: String,
    /// The project folder, when this is a portable folder project.
    pub root: Option<String>,
    pub name: String,
    /// Whose project it is: "artlux" (Show and Calibrator) | "interactive"
    pub app: String,
    /// "file" | "folder"
    pub kind: String,
    pub mtime_ms: u64,
    pub size: u64,
    /// From a 4 KiB head read, not a full parse. Absent when the head did not carry it.
    pub version: Option<String>,
    pub saved_at: Option<String>,
    /// "root" (found by the walk) | "recent" (from ArtLux's own recents, outside every root)
    pub source: String,
}

#[derive(Debug, Clone, Serialize)]
pub struct ScanProgress {
    pub scanned: u64,
    pub found: u64,
    pub current: String,
    pub done: bool,
}

#[derive(Debug, Clone, Serialize)]
pub struct ScanResult {
    pub entries: Vec<ProjectEntry>,
    pub roots: Vec<String>,
    /// None = the walk finished. Some("cap"|"budget"|"cancelled") = it did NOT, and the UI says so.
    pub stopped: Option<String>,
    pub scanned: u64,
}

/// The launcher's own config. Kept HERE and never in artlux-prefs.json: that file belongs to a
/// running ArtLux, is rewritten wholesale on every save, and a malformed write makes the app
/// silently reset every preference it holds.
#[derive(Debug, Clone, Default, Serialize, Deserialize)]
pub struct Config {
    /// Absent = the three OS defaults. Empty = the user removed them all, which is a real and
    /// different state, so it must not be confused with absent.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub library_roots: Option<Vec<String>>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub workspace_dir: Option<String>,
    /// Which ArtLux a project opens in. REMEMBERED rather than reset per session, because the
    /// machine that needs the calibration workbench needs it every time somebody sits down at it —
    /// re-picking on each launch is how an operator ends up aligning in the ordinary editor and
    /// wondering where the Calib rail entry went. Absent = Normal, so an existing config file means
    /// exactly what it did before this field existed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub launch_mode: Option<crate::runner::LaunchMode>,
    /// Offer release candidates as well as finished releases (Install tab). Absent = NO, so a venue
    /// machine is never offered a test build unless somebody there asked for them.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub test_builds: Option<bool>,
}

pub fn config_path() -> PathBuf {
    let base = std::env::var("APPDATA").unwrap_or_else(|_| ".".into());
    PathBuf::from(base).join("ArtLuxLauncher").join("config.json")
}

pub fn load_config() -> Config {
    fs::read_to_string(config_path())
        .ok()
        .and_then(|s| serde_json::from_str(&s).ok())
        .unwrap_or_default()
}

pub fn save_config(c: &Config) -> Result<(), String> {
    let p = config_path();
    if let Some(d) = p.parent() {
        fs::create_dir_all(d).map_err(|e| format!("could not create the config folder: {e}"))?;
    }
    let json = serde_json::to_string_pretty(c).map_err(|e| e.to_string())?;
    // Plain UTF-8, no BOM. A BOM is what makes a JSON file unreadable to the next program that
    // opens it -- ArtLux's own prefs loader falls back to defaults when it meets one.
    fs::write(&p, json).map_err(|e| format!("could not write the config: {e}"))
}

/// Desktop / Documents / Videos, resolved through the shell rather than by joining %USERPROFILE%.
/// Those folders are routinely REDIRECTED (OneDrive, roaming profiles, a relocated Documents), and a
/// hardcoded `%USERPROFILE%\Documents` then points at a directory that does not exist -- the scan
/// finds nothing and looks broken.
fn default_roots() -> Vec<String> {
    use windows::Win32::UI::Shell::{
        FOLDERID_Desktop, FOLDERID_Documents, FOLDERID_Videos, SHGetKnownFolderPath, KF_FLAG_DEFAULT,
    };
    let mut out = Vec::new();
    for id in [FOLDERID_Desktop, FOLDERID_Documents, FOLDERID_Videos] {
        unsafe {
            if let Ok(pwstr) = SHGetKnownFolderPath(&id, KF_FLAG_DEFAULT, None) {
                if let Ok(s) = pwstr.to_string() {
                    if !s.is_empty() && Path::new(&s).is_dir() {
                        out.push(s);
                    }
                }
                windows::Win32::System::Com::CoTaskMemFree(Some(pwstr.0 as *const _));
            }
        }
    }
    out
}

/// The roots actually in effect: configured, or the OS defaults when never configured.
pub fn effective_roots(c: &Config) -> Vec<String> {
    match &c.library_roots {
        Some(v) => v.clone(),
        None => default_roots(),
    }
}

/// Bumped by `request_cancel`; the walk checks it at every directory boundary.
static SCAN_TOKEN: AtomicU64 = AtomicU64::new(0);

pub fn request_cancel() {
    SCAN_TOKEN.fetch_add(1, Ordering::SeqCst);
}

fn ignored(name: &str) -> bool {
    let lower = name.to_ascii_lowercase();
    lower.starts_with('.') || IGNORE.contains(&lower.as_str())
}

fn mtime_ms(md: &fs::Metadata) -> u64 {
    md.modified()
        .ok()
        .and_then(|t| t.duration_since(UNIX_EPOCH).ok())
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Pull a top-level `"key": "value"` out of the first 4 KiB of a project file.
///
/// A HEAD READ, not a parse. Projects run to tens of KiB and may sit on a network share or a
/// OneDrive placeholder, where reading the whole file triggers a hydration DOWNLOAD -- per project,
/// during a scan the user is watching. Missing the value costs a blank column; the alternative costs
/// the scan.
fn head_scalar(head: &str, key: &str) -> Option<String> {
    let needle = format!("\"{key}\"");
    let at = head.find(&needle)? + needle.len();
    let rest = &head[at..];
    let colon = rest.find(':')?;
    let after = &rest[colon + 1..];
    let open = after.find('"')?;
    let tail = &after[open + 1..];
    let close = tail.find('"')?;
    Some(tail[..close].to_string())
}

fn read_head(path: &Path) -> Option<String> {
    let mut f = fs::File::open(path).ok()?;
    let mut buf = vec![0u8; 4096];
    let n = f.read(&mut buf).ok()?;
    Some(String::from_utf8_lossy(&buf[..n]).into_owned())
}

fn entry_for(path: &Path, root: Option<&Path>, source: &str) -> Option<ProjectEntry> {
    let md = fs::metadata(path).ok()?;
    let head = read_head(path).unwrap_or_default();
    // A folder project's NAME is the folder's -- the folder is what the operator named;
    // `project.artlux` is a filename nobody chose. No prettification: rendering `01-the-bed` as
    // "01 The Bed" while the title bar says `01-the-bed.artlux` is a lie.
    let name = match root {
        Some(r) => r.file_name()?.to_string_lossy().into_owned(),
        None => path.file_stem()?.to_string_lossy().into_owned(),
    };
    Some(ProjectEntry {
        app: "artlux".into(),
        path: path.to_string_lossy().into_owned(),
        root: root.map(|r| r.to_string_lossy().into_owned()),
        name,
        kind: if root.is_some() { "folder".into() } else { "file".into() },
        mtime_ms: mtime_ms(&md),
        size: md.len(),
        version: head_scalar(&head, "version"),
        saved_at: head_scalar(&head, "timestamp"),
        source: source.to_string(),
    })
}

/// Is this folder a project of ArtLux Interactive (packages/ix-project/src/files.ts)? `project.json`
/// alone is a name many programs use, so it takes the three files every such project has, and the
/// `format` number the first one starts with. The app itself still decides when it opens it.
pub fn is_interactive(dir: &Path) -> bool {
    let main = dir.join("project.json");
    if !main.is_file() || !dir.join("channels.json").is_file() || !dir.join("room.json").is_file() {
        return false;
    }
    let head = read_head(&main).unwrap_or_default();
    let number = head.trim_start_matches('\u{feff}').trim_start().strip_prefix('{')
        .and_then(|s| s.trim_start().strip_prefix("\"format\""))
        .and_then(|s| s.trim_start().strip_prefix(':'));
    number.is_some_and(|s| s.trim_start().starts_with(|c: char| c.is_ascii_digit()))
}

/// Walk `roots` for projects, reporting progress and honouring cancellation.
pub fn scan<F: Fn(ScanProgress)>(roots: &[String], on_progress: F) -> ScanResult {
    let token = SCAN_TOKEN.load(Ordering::SeqCst);
    let started = Instant::now();
    let mut entries: Vec<ProjectEntry> = Vec::new();
    let mut seen: HashSet<String> = HashSet::new();
    let mut stopped: Option<String> = None;
    let mut scanned: u64 = 0;
    let mut last_emit = Instant::now();

    // (dir, depth). Explicit stack rather than recursion: cancellation and the caps are checked in
    // one place, and a pathological tree cannot blow the call stack.
    let mut stack: Vec<(PathBuf, usize)> = roots.iter().map(|r| (PathBuf::from(r), 0)).collect();

    'walk: while let Some((dir, depth)) = stack.pop() {
        if SCAN_TOKEN.load(Ordering::SeqCst) != token {
            stopped = Some("cancelled".into());
            break;
        }
        if entries.len() >= MAX_ENTRIES {
            stopped = Some("cap".into());
            break;
        }
        if started.elapsed().as_secs() >= MAX_SECONDS {
            stopped = Some("budget".into());
            break;
        }

        let Ok(rd) = fs::read_dir(&dir) else { continue };
        scanned += 1;
        if last_emit.elapsed().as_millis() > 250 {
            last_emit = Instant::now();
            on_progress(ScanProgress {
                scanned,
                found: entries.len() as u64,
                current: dir.to_string_lossy().into_owned(),
                done: false,
            });
        }

        // A portable project short-circuits its whole directory.
        let pf = dir.join(PROJECT_FILENAME);
        if pf.is_file() {
            if let Some(e) = entry_for(&pf, Some(&dir), "root") {
                if seen.insert(e.path.to_ascii_lowercase()) {
                    entries.push(e);
                }
            }
            continue; // do NOT descend: assets/ holds no projects, and a nested .artlux is a copy
        }
        if is_interactive(&dir) {
            if let Some(mut e) = entry_for(&dir.join("project.json"), Some(&dir), "root") {
                e.app = "interactive".into();
                // Its files carry neither: what the head reader finds there belongs to something else.
                e.version = None;
                e.saved_at = None;
                if seen.insert(e.path.to_ascii_lowercase()) {
                    entries.push(e);
                }
            }
            continue;
        }

        let mut subdirs: Vec<PathBuf> = Vec::new();
        for de in rd.flatten() {
            let path = de.path();
            let Ok(ft) = de.file_type() else { continue };
            // Symlinks and junctions are skipped outright: loop protection, and it sidesteps
            // OneDrive placeholder trees that materialise on touch.
            if ft.is_symlink() {
                continue;
            }
            let name = de.file_name().to_string_lossy().into_owned();
            if ft.is_dir() {
                if depth + 1 <= MAX_DEPTH && !ignored(&name) {
                    subdirs.push(path);
                }
            } else if path.extension().map(|e| e.eq_ignore_ascii_case(EXT)).unwrap_or(false) {
                // A bare project.artlux loose here belongs to a folder handled above.
                if name.eq_ignore_ascii_case(PROJECT_FILENAME) {
                    continue;
                }
                if let Some(e) = entry_for(&path, None, "root") {
                    if seen.insert(e.path.to_ascii_lowercase()) {
                        entries.push(e);
                        if entries.len() >= MAX_ENTRIES {
                            stopped = Some("cap".into());
                            break 'walk;
                        }
                    }
                }
            }
        }
        for d in subdirs {
            stack.push((d, depth + 1));
        }
    }

    entries.sort_by(|a, b| a.name.to_lowercase().cmp(&b.name.to_lowercase()));
    on_progress(ScanProgress {
        scanned,
        found: entries.len() as u64,
        current: String::new(),
        done: true,
    });
    ScanResult { entries, roots: roots.to_vec(), stopped, scanned }
}

/// Characters Windows will not accept in a folder name, plus the ones that would make a path
/// argument ambiguous. Rejected rather than silently stripped: a user who typed `Show: A` and got a
/// folder called `Show A` has been quietly corrected, and will look for the name they typed.
const ILLEGAL_NAME: &[char] = &['<', '>', ':', '"', '/', '\\', '|', '?', '*'];

/// Reserved DOS device names. Creating `CON` or `NUL` as a directory fails in ways that read as a
/// permissions problem rather than as "that name is special".
const RESERVED: &[&str] = &[
    "con", "prn", "aux", "nul", "com1", "com2", "com3", "com4", "com5", "com6", "com7", "com8",
    "com9", "lpt1", "lpt2", "lpt3", "lpt4", "lpt5", "lpt6", "lpt7", "lpt8", "lpt9",
];

#[derive(Debug, Clone, Serialize)]
pub struct NewProject {
    pub dir: String,
    /// Where the project file WILL be. ArtLux writes it; the launcher never does.
    pub project_file: String,
    /// True when the requested name was taken and a numbered one was used instead.
    pub renamed: bool,
    pub message: String,
}

/// Create the FOLDER for a new project. Deliberately not the project file.
///
/// What a project *contains* is defined once, in the renderer's `resetToNewProject()` — a list whose
/// own comment records it drifting three times while it existed twice inside the app. Writing a
/// fourth copy here, in another language, in a separate product, with nothing tying them together,
/// would be strictly worse. So the launcher owns WHERE a project goes and ArtLux owns WHAT one is:
/// this makes the directory and hands the path to `ArtLux.exe --new-project=`.
pub fn create_project_folder(workspace: &Path, name: &str) -> Result<NewProject, String> {
    let trimmed = name.trim();
    if trimmed.is_empty() {
        return Err("give the project a name".into());
    }
    if let Some(bad) = trimmed.chars().find(|c| ILLEGAL_NAME.contains(c) || (*c as u32) < 0x20) {
        return Err(format!("a folder name cannot contain {bad:?}"));
    }
    // WHITESPACE IS TRIMMED, NOT REFUSED, and the difference from the rule above is deliberate.
    // A trailing space is invisible, always accidental, and trimmed by every name field in every
    // program — refusing it would be pedantry. An illegal character is something the user can SEE
    // and meant to type, so silently rewriting `Show: A` to `Show A` would be overruling them.
    //
    // A trailing DOT is its own case: Windows strips it when creating the directory, so `Show.`
    // becomes `Show` on disk and stops matching what was typed. That one is refused, because the
    // alternative is a folder the user cannot find by the name they gave it.
    if trimmed.ends_with('.') {
        return Err("a folder name cannot end with a dot".into());
    }
    if RESERVED.contains(&trimmed.to_ascii_lowercase().as_str()) {
        return Err(format!("'{trimmed}' is a name Windows reserves for a device"));
    }

    fs::create_dir_all(workspace)
        .map_err(|e| format!("could not create {}: {e}", workspace.display()))?;

    // Numbered from what is TAKEN, never from a count: with "Show" and "Show 3" present, counting
    // proposes "Show 3" again and the new project merges into an existing one.
    let mut dir = workspace.join(trimmed);
    let mut renamed = false;
    if dir.exists() {
        renamed = true;
        let mut n = 2;
        loop {
            let candidate = workspace.join(format!("{trimmed} {n}"));
            if !candidate.exists() {
                dir = candidate;
                break;
            }
            n += 1;
            if n > 999 {
                return Err(format!("there are already too many projects called '{trimmed}'"));
            }
        }
    }
    fs::create_dir_all(&dir).map_err(|e| format!("could not create {}: {e}", dir.display()))?;

    // Fail here rather than at the operator's first Save. The workspace can be a network share or a
    // folder they do not own, and a project they cannot save into is worse than one never made.
    let probe = dir.join(".artlux-write-test");
    fs::write(&probe, b"")
        .map_err(|e| format!("created {} but cannot write into it ({e}) - choose a different workspace", dir.display()))?;
    let _ = fs::remove_file(&probe);

    let final_name = dir.file_name().unwrap_or_default().to_string_lossy().into_owned();
    Ok(NewProject {
        message: if renamed {
            format!("A project called '{trimmed}' already existed, so this one is '{final_name}'.")
        } else {
            format!("Created '{final_name}'.")
        },
        project_file: dir.join(PROJECT_FILENAME).to_string_lossy().into_owned(),
        dir: dir.to_string_lossy().into_owned(),
        renamed,
    })
}

/// ArtLux's own recent files, READ-ONLY.
///
/// Merged in so a project living outside every root -- a USB stick, another drive -- is still one
/// click away, and so "Recent" is never empty just because of where the file happens to live.
/// artlux-prefs.json is owned by a running ArtLux and rewritten wholesale on every save; the
/// launcher must never write it.
pub fn recents() -> Vec<ProjectEntry> {
    let Ok(appdata) = std::env::var("APPDATA") else { return Vec::new() };
    let p = PathBuf::from(appdata).join("artlux").join("artlux-prefs.json");
    let Ok(text) = fs::read_to_string(&p) else { return Vec::new() };
    let Ok(v): Result<serde_json::Value, _> = serde_json::from_str(&text) else { return Vec::new() };
    let Some(list) = v.get("recentFiles").and_then(|r| r.as_array()) else { return Vec::new() };

    let mut out = Vec::new();
    for item in list {
        let Some(s) = item.as_str() else { continue };
        let path = Path::new(s);
        // Prune as we go: dead entries accumulate in that list forever, and showing them would put
        // ArtLux's stale-recents bug on the launcher's front page.
        if !path.is_file() {
            continue;
        }
        let is_folder = path
            .file_name()
            .map(|n| n.eq_ignore_ascii_case(PROJECT_FILENAME))
            .unwrap_or(false);
        let root = if is_folder { path.parent() } else { None };
        if let Some(e) = entry_for(path, root, "recent") {
            out.push(e);
        }
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn interactive_projects_are_told_from_others() {
        let root = std::env::temp_dir().join(format!("artlux-launcher-test-{}", std::process::id()));
        let make = |name: &str, files: &[(&str, &str)]| {
            let dir = root.join(name);
            fs::create_dir_all(&dir).unwrap();
            for (f, text) in files {
                fs::write(dir.join(f), text).unwrap();
            }
        };
        let ours = "{\n  \"format\": 1,\n  \"name\": \"Room\",\n  \"version\": \"x\"\n}\n";
        make("Room", &[("project.json", ours), ("channels.json", "{}"), ("room.json", "{}")]);
        // Some other program's project.json, alone or with files of the same names.
        make("Other", &[("project.json", ours)]);
        make("Another", &[("project.json", "{\"name\": \"format\"}"), ("channels.json", "{}"), ("room.json", "{}")]);
        make("Show", &[(PROJECT_FILENAME, "{\"version\": \"0.39.0\"}")]);
        let found = scan(&[root.to_string_lossy().into_owned()], |_| {});
        fs::remove_dir_all(&root).unwrap();
        let got: Vec<_> = found.entries.iter().map(|e| (e.name.as_str(), e.app.as_str(), e.version.as_deref())).collect();
        assert_eq!(got, [("Room", "interactive", None), ("Show", "artlux", Some("0.39.0"))]);
    }
}
