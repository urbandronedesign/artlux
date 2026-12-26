//! Resolving what the latest published ArtLux is.
//!
//! TWO SOURCES, ONE TRUTH. The GitHub releases API says which tag is latest and where its assets
//! live; `latest.yml` -- the file electron-updater itself consumes -- carries the version, the asset
//! filename and its **sha512**. Taking the hash from anywhere else would create a second source of
//! truth that can disagree with the app's own updater, so the asset URL is built from the filename
//! `latest.yml` names, not from whatever the API listed first.
//!
//! ⚠ `latest.yml`'s sha512 is **base64**, not hex (`y2JIiu71ozboGUBvb01TI5Rm...Vg==`). Comparing a
//! hex digest against it fails every download, which reads as "the network is broken" rather than
//! "the check is wrong".
//!
//! The repo is public, so no token is needed. Unauthenticated GitHub allows 60 requests/hour/IP:
//! that is plenty for a launcher, but it means a rate-limit response is a REAL state the UI has to
//! name rather than spin on.

use serde::{Deserialize, Serialize};

const OWNER_REPO: &str = "urbandronedesign/artlux";
/// Windows only, and electron-builder's `artifactName` renders the arch as `x64` (not `x86_64`).
const WIN_ARCH: &str = "x64";
/// Launcher releases carry their own tag prefix so the two products never contend for "latest".
const LAUNCHER_TAG_PREFIX: &str = "launcher-v";
/// ArtLux Interactive has a version and releases of its own since 0.40.0 (plans/artlux-interactive/own-release.md).
const INTERACTIVE_TAG_PREFIX: &str = "interactive-v";
/// GitHub's maximum page size for the releases list.
const RELEASES_PER_PAGE: u32 = 100;
/// How far back `newest_release` will walk before giving up — 500 releases, far past anything this
/// repo will hold. A cap rather than "until the list ends" so a feed that keeps answering (a proxy,
/// a mangled response) cannot turn a missing tag into an unbounded request loop.
const MAX_RELEASE_PAGES: u32 = 5;

#[derive(Debug, Clone, Serialize)]
pub struct ReleaseInfo {
    /// Semver from latest.yml, e.g. `0.25.0`.
    pub version: String,
    /// Release tag, e.g. `v0.25.0`.
    pub tag: String,
    /// Installer filename, e.g. `ArtLux-0.25.0-x64.exe`.
    pub file: String,
    /// Direct download URL for that file.
    pub url: String,
    /// BASE64-encoded SHA-512 as published. Compare base64 to base64.
    pub sha512_b64: String,
    /// Expected byte size, so a truncated download is caught before hashing 238 MB.
    pub size: u64,
    /// Release notes URL, for the "what changed" link.
    pub notes_url: String,
}

#[derive(Deserialize)]
struct GhRelease {
    tag_name: String,
    html_url: String,
    #[serde(default)]
    draft: bool,
    #[serde(default)]
    prerelease: bool,
    /// The names of the files in it.
    #[serde(default)]
    assets: Vec<GhAsset>,
}

#[derive(Deserialize)]
struct GhAsset {
    name: String,
}

/// Does this tag name an ARTLUX APP release — `v0.25.0` — rather than something else in the same
/// repo?
///
/// ⚠ WHY THIS IS NOT `/releases/latest`. Two products publish into one repo now, and
/// `/releases/latest` returns whichever was published most recently, whatever it is. A launcher
/// release would therefore be handed back as "the latest ArtLux", and fetching `latest.yml` from its
/// tag 404s. Worse, ArtLux's OWN electron-updater keys off the same endpoint, so a launcher release
/// published as a normal release would break the shipped app's update check. Launcher releases are
/// published as PRE-RELEASES for that reason (GitHub excludes those from `latest`), and this filter
/// is the second line of defence: match the tag shape, never trust the ordering.
fn is_app_tag(tag: &str) -> bool {
    let rest = match tag.strip_prefix('v') {
        Some(r) => r,
        None => return false,
    };
    rest.chars().next().map(|c| c.is_ascii_digit()).unwrap_or(false)
}

/// Is this actually a base64 SHA-512? Always 88 characters, base64 alphabet, ending `==`.
///
/// Checked where the metadata is PARSED, not where the download is compared. An empty or truncated
/// value would otherwise sail through and surface as "the download does not match the checksum" —
/// which sends the user to re-download a file that was never the problem. And a value that is empty
/// on both sides would compare EQUAL, printing a cheerful match having proved nothing, which is
/// strictly worse than not checking at all because it ends the conversation.
fn is_base64_sha512(s: &str) -> bool {
    s.len() == 88
        && s.ends_with("==")
        && s[..86]
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '+' || c == '/')
}

/// Minimal reader for the handful of top-level scalars electron-builder writes.
///
/// Deliberately not a YAML dependency: this file is machine-generated with a fixed shape, and the
/// three values wanted (`version`, `path`, `sha512`) are top-level `key: value` lines. Indented
/// lines are skipped so the nested `files:` list -- which repeats `sha512` -- can never be mistaken
/// for the top-level one.
fn yaml_top_level(src: &str, key: &str) -> Option<String> {
    for line in src.lines() {
        if line.starts_with(char::is_whitespace) || line.starts_with('-') {
            continue; // nested; the top-level scalars are what we want
        }
        let (k, v) = line.split_once(':')?;
        if k.trim() == key {
            return Some(v.trim().trim_matches('\'').trim_matches('"').to_string());
        }
    }
    None
}

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        // GitHub rejects requests with no User-Agent with a 403 that looks like rate limiting.
        .user_agent(concat!("ArtLuxLauncher/", env!("CARGO_PKG_VERSION")))
        .build()
        .map_err(|e| format!("could not create an HTTP client: {e}"))
}

/// Turn a non-success response into a message that says what actually happened.
async fn check(resp: reqwest::Response, what: &str) -> Result<reqwest::Response, String> {
    if resp.status().is_success() {
        return Ok(resp);
    }
    let status = resp.status();
    // 403 with the rate-limit header is the one failure a user can simply wait out, so say so
    // instead of reporting a generic HTTP error.
    let remaining = resp.headers().get("x-ratelimit-remaining").and_then(|v| v.to_str().ok()).unwrap_or("");
    if status.as_u16() == 403 && remaining == "0" {
        return Err("GitHub is rate-limiting this machine (60 requests/hour for anonymous access). Wait an hour, or download the installer manually from the releases page.".into());
    }
    Err(format!("{what} failed: HTTP {status}"))
}

/// The newest release whose tag satisfies `want`. Lists rather than asking for "latest" — see
/// `is_app_tag` for why that endpoint cannot be trusted in a repo shipping two products.
///
/// ⚠ IT PAGINATES, and that is not tidiness. One page was enough while the repo held one product;
/// two products publishing into the same list changed the arithmetic. App releases land roughly ten
/// times as often as launcher ones, so the newest `launcher-v*` marches steadily down the list and
/// eventually off the first page — at which point `resolve_launcher_latest` reports "no published
/// launcher release was found" on every installed launcher at once. Nothing local changes, no build
/// fails, and CI cannot see it: the break is remote, and it lands on the product whose entire job is
/// installing things. A single page of 30 left twelve app releases of headroom when this was found.
async fn newest_release(
    http: &reqwest::Client,
    want: impl Fn(&GhRelease) -> bool,
    what: &str,
) -> Result<GhRelease, String> {
    for page in 1..=MAX_RELEASE_PAGES {
        let all = fetch_page(http, page).await?;
        // A short page is the last page, and an empty one is past the end. Either way, stop here
        // rather than spending an anonymous 60-requests-per-hour budget on pages that cannot exist.
        let last_page = all.len() < RELEASES_PER_PAGE as usize;
        // GitHub returns newest first, within the page and across pages.
        if let Some(found) = all.into_iter().find(|r| !r.draft && want(r)) {
            return Ok(found);
        }
        if last_page {
            break;
        }
    }
    Err(format!("no published {what} was found in this repository"))
}

/// One page of the release list, newest first.
async fn fetch_page(http: &reqwest::Client, page: u32) -> Result<Vec<GhRelease>, String> {
    let api = format!(
        "https://api.github.com/repos/{OWNER_REPO}/releases?per_page={RELEASES_PER_PAGE}&page={page}"
    );
    let resp = check(
        http.get(&api).header("Accept", "application/vnd.github+json").send().await
            .map_err(|e| format!("could not reach GitHub: {e}"))?,
        "listing releases",
    )
    .await?;
    resp.json().await.map_err(|e| format!("could not read GitHub's answer: {e}"))
}

/// Every published release tag the feed returns, newest first — a diagnostic for the self-test, not
/// a resolution path. It exists so the self-test can report HOW DEEP the newest launcher release
/// sits: that depth is the number that silently crossed a page boundary and took self-update with
/// it, and a depth is only alarming when you can see it growing.
pub async fn list_tags() -> Result<Vec<String>, String> {
    let http = client()?;
    let mut tags = Vec::new();
    for page in 1..=MAX_RELEASE_PAGES {
        let all = fetch_page(&http, page).await?;
        let last_page = all.len() < RELEASES_PER_PAGE as usize;
        tags.extend(all.into_iter().filter(|r| !r.draft).map(|r| r.tag_name));
        if last_page {
            break;
        }
    }
    Ok(tags)
}

/// TEST BUILDS. A hyphenated tag (`v0.39.0-rc.9`) is published as a pre-release, and by default the
/// resolver skips those: that is what keeps a test build off every venue. The operator can ask for
/// them on the Install tab (remembered in the launcher's config), and `ARTLUX_LAUNCHER_PRERELEASE=1`
/// asks for them for one process only. Launcher releases are not affected: they are pre-releases by
/// design and matched by their own prefix.
fn allow_prerelease() -> bool {
    std::env::var("ARTLUX_LAUNCHER_PRERELEASE").map(|v| v == "1").unwrap_or(false)
        || crate::projects::load_config().test_builds.unwrap_or(false)
}

/// The HIGHEST VERSION among these tags, not the first. GitHub lists by date, and two lines publish
/// here: a 0.38.1 fix cut after 0.39.0-rc.9 sits above it in the list, and is not the newer app.
fn highest_app_version(releases: Vec<GhRelease>) -> Option<GhRelease> {
    releases
        .into_iter()
        .filter(|r| !r.draft && is_app_tag(&r.tag_name))
        .filter_map(|r| semver::Version::parse(&r.tag_name[1..]).ok().map(|v| (v, r)))
        .max_by(|a, b| a.0.cmp(&b.0))
        .map(|(_, r)| r)
}

/// The newest app release, test builds included. The first page is enough: it holds the newest
/// releases by date, and an rc older than all of them is not one anybody should be offered.
async fn newest_with_test_builds(http: &reqwest::Client) -> Result<GhRelease, String> {
    highest_app_version(fetch_page(http, 1).await?)
        .ok_or_else(|| "no published ArtLux release was found in this repository".to_string())
}

/// The newest release of ArtLux SHOW (or, before the suite, of the one ArtLux) — `latest.yml`.
pub async fn resolve_latest() -> Result<ReleaseInfo, String> {
    resolve_latest_product("show").await
}

/// Which update-metadata file a product publishes (plans/artlux-suite-show-calibrator.md, Phase 3):
/// ArtLux Show keeps `latest.yml` — every installed ArtLux and this launcher already read it — and
/// ArtLux Calibrator publishes `calibrator.yml` beside it. ArtLux Interactive has `interactive.yml`, in its own releases.
pub fn meta_file(product: &str) -> &'static str {
    match product {
        "calibrator" => "calibrator.yml",
        "interactive" => "interactive.yml",
        _ => "latest.yml",
    }
}

/// Why a release has no installer of a product: a note on its card, not a failure.
fn not_published(product: &str, tag: &str) -> Option<String> {
    match product {
        "calibrator" => Some(format!("ArtLux Calibrator is not published in {tag} — it arrives with the first release of the suite")),
        _ => None,
    }
}

/// The same for Interactive, which is looked for in all releases. On *Releases* the way to a test build is that choice.
fn no_interactive(test_builds: bool) -> String {
    if test_builds {
        "ArtLux Interactive is not published yet.".into()
    } else {
        "Not released yet. For now it comes as a test build: choose Test builds above.".into()
    }
}

/// The newest ArtLux Interactive: from its own releases (`interactive-v…`), and from the older ones it shared with
/// Show (`v0.39.0-rc.10`). The higher number wins, and a release counts only when `interactive.yml` is in it: Show
/// goes on counting, and a later `v0.41.0-rc.1` has no Interactive.
///
/// ⚠ GITHUB'S PRE-RELEASE MARK SAYS NOTHING HERE. Every release of Interactive carries it, so that no installed Show
/// takes one for its update (interactive.yml). A test build is told by its version: `-rc.`.
fn highest_interactive(releases: Vec<GhRelease>, test_builds: bool) -> Option<GhRelease> {
    let number = |tag: &str| {
        let v = tag.strip_prefix(INTERACTIVE_TAG_PREFIX).or_else(|| tag.strip_prefix('v'))?;
        semver::Version::parse(v).ok()
    };
    releases
        .into_iter()
        .filter(|r| !r.draft && r.assets.iter().any(|a| a.name == meta_file("interactive")))
        .filter_map(|r| number(&r.tag_name).map(|v| (v, r)))
        .filter(|(v, _)| test_builds || v.pre.is_empty())
        .max_by(|a, b| a.0.cmp(&b.0))
        .map(|(_, r)| r)
}

/// Page by page until one has it: releases of Show may push it off the first (see `newest_release`).
async fn newest_interactive(http: &reqwest::Client, test_builds: bool) -> Result<GhRelease, String> {
    for page in 1..=MAX_RELEASE_PAGES {
        let all = fetch_page(http, page).await?;
        let last_page = all.len() < RELEASES_PER_PAGE as usize;
        if let Some(found) = highest_interactive(all, test_builds) {
            return Ok(found);
        }
        if last_page {
            break;
        }
    }
    Err(no_interactive(test_builds))
}

/// The newest release of a product of the suite: `"show"`, `"calibrator"` or `"interactive"`. Show and Calibrator ship
/// in the SAME `v*` release (one version, one tag); Interactive has its own. This resolves the tag once and reads that
/// product's metadata from it. A release without the product carries no file of it: that is reported as
/// "not published", not as a network failure.
pub async fn resolve_latest_product(product: &str) -> Result<ReleaseInfo, String> {
    let meta = meta_file(product);
    let http = client()?;
    let test_builds = allow_prerelease();
    let rel = if product == "interactive" {
        newest_interactive(&http, test_builds).await?
    } else if test_builds {
        newest_with_test_builds(&http).await?
    } else {
        newest_release(&http, |r| !r.prerelease && is_app_tag(&r.tag_name), "ArtLux release").await?
    };

    // The metadata is fetched from the TAG, not from /latest/download: resolving the tag once and
    // pinning it means the metadata and the installer cannot come from two different releases if a
    // new one is published between the two requests.
    let yml_url = format!("https://github.com/{OWNER_REPO}/releases/download/{}/{meta}", rel.tag_name);
    let resp = http.get(&yml_url).send().await.map_err(|e| format!("could not fetch {meta}: {e}"))?;
    if resp.status().as_u16() == 404 {
        if let Some(why) = not_published(product, &rel.tag_name) {
            return Err(why);
        }
    }
    let yml = check(resp, &format!("fetching {meta}")).await?
        .text().await.map_err(|e| format!("could not read {meta}: {e}"))?;

    let version = yaml_top_level(&yml, "version")
        .ok_or(format!("{meta} carries no version"))?;
    let file = yaml_top_level(&yml, "path")
        .ok_or(format!("{meta} carries no installer filename"))?;
    let sha512_b64 = yaml_top_level(&yml, "sha512")
        .filter(|s| is_base64_sha512(s))
        .ok_or(format!("{meta} carries no usable sha512 — refusing to offer a download that cannot be verified"))?;

    // The launcher is Windows-only, so metadata naming anything else means we are reading the wrong
    // file (latest-mac.yml / latest-linux.yml) and must not proceed. And each product's file must name
    // that product's installer — Show's would otherwise also accept ArtLux-Calibrator-<v>-x64.exe.
    if !file.to_ascii_lowercase().ends_with(".exe") || !file.contains(WIN_ARCH) {
        return Err(format!("{meta} names '{file}', which is not the Windows {WIN_ARCH} installer"));
    }
    if installer_product(&file) != product {
        return Err(format!("{meta} names '{file}', which is not the {product} installer"));
    }

    // `size` lives under the nested `files:` entry, so it is read leniently and only used as an
    // early truncation check -- the sha512 is what actually decides.
    let size = yml
        .lines()
        .find_map(|l| l.trim().strip_prefix("size:").and_then(|v| v.trim().parse::<u64>().ok()))
        .unwrap_or(0);

    Ok(ReleaseInfo {
        version,
        tag: rel.tag_name.clone(),
        url: format!("https://github.com/{OWNER_REPO}/releases/download/{}/{file}", rel.tag_name),
        file,
        sha512_b64,
        size,
        notes_url: rel.html_url,
    })
}

/// The newest LAUNCHER release, if one is published.
///
/// Same metadata shape as the app's (`launcher-latest.yml` beside the installer, carrying a base64
/// sha512), so there is one format in this codebase and the verified-download path is shared rather
/// than reimplemented.
///
/// NOT Tauri's updater plugin, deliberately. That would work, and it would mean a signing keypair
/// whose private half lives in CI secrets and whose public half is baked into the binary — real
/// infrastructure to stand up and keep correct. The launcher already resolves a release, verifies a
/// base64 sha512 and runs an installer, all of it exercised; reusing that gets a verified update
/// with no new secret to manage. If silent background updates are wanted later, the plugin is the
/// upgrade path.
///
/// Launcher releases are PRE-RELEASES on purpose (see `is_app_tag`), so they are matched here
/// explicitly rather than by "latest".
pub async fn resolve_launcher_latest() -> Result<ReleaseInfo, String> {
    let http = client()?;
    let rel = newest_release(&http, |r| r.tag_name.starts_with(LAUNCHER_TAG_PREFIX), "launcher release").await?;

    let yml_url = format!(
        "https://github.com/{OWNER_REPO}/releases/download/{}/launcher-latest.yml",
        rel.tag_name
    );
    let yml = check(
        http.get(&yml_url).send().await.map_err(|e| format!("could not fetch launcher-latest.yml: {e}"))?,
        "fetching launcher-latest.yml",
    )
    .await?
    .text()
    .await
    .map_err(|e| format!("could not read launcher-latest.yml: {e}"))?;

    let version = yaml_top_level(&yml, "version").ok_or("launcher-latest.yml carries no version")?;
    let file = yaml_top_level(&yml, "path").ok_or("launcher-latest.yml carries no installer filename")?;
    let sha512_b64 = yaml_top_level(&yml, "sha512")
        .filter(|s| is_base64_sha512(s))
        .ok_or("launcher-latest.yml carries no usable sha512 — refusing to offer a download that cannot be verified")?;
    let size = yml
        .lines()
        .find_map(|l| l.trim().strip_prefix("size:").and_then(|v| v.trim().parse::<u64>().ok()))
        .unwrap_or(0);

    Ok(ReleaseInfo {
        version,
        tag: rel.tag_name.clone(),
        url: format!("https://github.com/{OWNER_REPO}/releases/download/{}/{file}", rel.tag_name),
        file,
        sha512_b64,
        size,
        notes_url: rel.html_url,
    })
}

/// Exposed so the self-test can assert the shape rule without duplicating it.
pub fn is_base64_sha512_for_test(s: &str) -> bool {
    is_base64_sha512(s)
}

/// Exposed so the self-test can assert the app/launcher tag split without duplicating the rule.
pub fn is_app_tag_for_test(tag: &str) -> bool {
    is_app_tag(tag)
}

/// The version this launcher was built as.
pub fn own_version() -> &'static str {
    env!("CARGO_PKG_VERSION")
}

/// Is `latest` newer than `installed`? Semver, never string compare: "0.9.0" > "0.25.0" as strings.
pub fn is_newer(latest: &str, installed: &str) -> bool {
    match (semver::Version::parse(latest.trim_start_matches('v')), semver::Version::parse(installed.trim_start_matches('v'))) {
        (Ok(l), Ok(i)) => l > i,
        // An unparseable installed version (an install found by path guess, which carries none)
        // means we cannot claim an update is needed. Say nothing rather than something wrong.
        _ => false,
    }
}

/// Which product an installer file belongs to, by its published name: `ArtLux-Calibrator-<v>-x64.exe`
/// is the Calibrator, `ArtLux-Interactive-<v>-x64.exe` is Interactive, every other `ArtLux-<v>-x64.exe` is ArtLux Show (and was the one ArtLux before
/// the suite). Lower-cased: the name comes from metadata someone may have edited by hand.
pub fn installer_product(file: &str) -> &'static str {
    let file = file.to_ascii_lowercase();
    if file.starts_with("artlux-calibrator-") {
        "calibrator"
    } else if file.starts_with("artlux-interactive-") {
        "interactive"
    } else {
        "show"
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn each_product_reads_its_own_metadata() {
        assert_eq!(meta_file("show"), "latest.yml");
        assert_eq!(meta_file("calibrator"), "calibrator.yml");
        assert_eq!(meta_file("interactive"), "interactive.yml");
        // Anything unknown is Show's, the file every existing install already reads.
        assert_eq!(meta_file(""), "latest.yml");
    }

    #[test]
    fn test_builds_are_ranked_by_version_not_by_date() {
        let r = |tag: &str, draft: bool| GhRelease { tag_name: tag.into(), html_url: String::new(), draft, prerelease: tag.contains('-'), assets: vec![] };
        let pick = |tags: &[(&str, bool)]| highest_app_version(tags.iter().map(|(t, d)| r(t, *d)).collect()).map(|r| r.tag_name);
        // A stable fix published after the rc does not hide it; rc.10 is newer than rc.9.
        assert_eq!(pick(&[("v0.38.1", false), ("v0.39.0-rc.9", false)]).as_deref(), Some("v0.39.0-rc.9"));
        assert_eq!(pick(&[("v0.39.0-rc.9", false), ("v0.39.0-rc.10", false)]).as_deref(), Some("v0.39.0-rc.10"));
        // The finished release wins over its own rcs, and drafts and the launcher never count.
        assert_eq!(pick(&[("v0.39.0-rc.10", false), ("v0.39.0", false)]).as_deref(), Some("v0.39.0"));
        assert_eq!(pick(&[("v0.40.0", true), ("launcher-v9.0.0", false), ("v0.38.0", false)]).as_deref(), Some("v0.38.0"));
    }

    #[test]
    fn an_installer_name_says_which_product_it_is() {
        assert_eq!(installer_product("ArtLux-0.35.0-x64.exe"), "show");
        assert_eq!(installer_product("ArtLux-Calibrator-0.35.0-x64.exe"), "calibrator");
        assert_eq!(installer_product("artlux-calibrator-0.35.0-x64.exe"), "calibrator");
        assert_eq!(installer_product("ArtLux-Interactive-0.39.0-rc.10-x64.exe"), "interactive");
        // Show's metadata must never be satisfied by the Calibrator's installer, nor the reverse.
        assert_ne!(installer_product("ArtLux-Calibrator-0.35.0-x64.exe"), "show");
    }

    /// (tag, draft, carries interactive.yml)
    fn interactive(tags: &[(&str, bool, bool)], test_builds: bool) -> Option<String> {
        let all = tags.iter().map(|(tag, draft, has)| GhRelease {
            tag_name: (*tag).into(),
            html_url: String::new(),
            draft: *draft,
            // As GitHub has them: all of Interactive are marked, a finished one too.
            prerelease: tag.contains('-'),
            assets: if *has { vec![GhAsset { name: "interactive.yml".into() }] } else { vec![GhAsset { name: "latest.yml".into() }] },
        });
        highest_interactive(all.collect(), test_builds).map(|r| r.tag_name)
    }

    #[test]
    fn interactive_is_found_in_its_own_releases_and_in_the_old_ones() {
        let (old, new) = (("v0.39.0-rc.10", false, true), ("interactive-v0.40.0-rc.1", false, true));
        assert_eq!(interactive(&[old], true).as_deref(), Some("v0.39.0-rc.10"));
        assert_eq!(interactive(&[new], true).as_deref(), Some("interactive-v0.40.0-rc.1"));
        // The higher number, wherever it stands in the list.
        assert_eq!(interactive(&[old, new], true).as_deref(), Some("interactive-v0.40.0-rc.1"));
        assert_eq!(interactive(&[new, ("interactive-v0.40.0-rc.10", false, true), old], true).as_deref(), Some("interactive-v0.40.0-rc.10"));
        // A later Show has none, and hides nothing. Drafts and the fixed links never count.
        assert_eq!(interactive(&[("v0.41.0-rc.1", false, false), new], true).as_deref(), Some("interactive-v0.40.0-rc.1"));
        assert_eq!(interactive(&[("interactive-v0.42.0", true, true), ("interactive-latest", false, true), new], true).as_deref(), Some("interactive-v0.40.0-rc.1"));
        assert_eq!(interactive(&[("launcher-v9.0.0", false, true)], true), None);
    }

    #[test]
    fn a_finished_interactive_is_told_by_its_version() {
        let (rc, done) = (("interactive-v0.41.0-rc.1", false, true), ("interactive-v0.40.0", false, true));
        assert_eq!(interactive(&[rc, done], false).as_deref(), Some("interactive-v0.40.0"));
        assert_eq!(interactive(&[rc, done], true).as_deref(), Some("interactive-v0.41.0-rc.1"));
        assert_eq!(interactive(&[("interactive-v0.40.0-rc.9", false, true), done], true).as_deref(), Some("interactive-v0.40.0"));
        assert_eq!(interactive(&[rc], false), None);
    }

    #[test]
    fn its_releases_are_never_those_of_show() {
        for tag in ["interactive-v0.40.0", "interactive-v0.40.0-rc.1", "interactive-latest"] {
            assert!(!is_app_tag(tag) && !tag.starts_with(LAUNCHER_TAG_PREFIX));
        }
    }

    #[test]
    fn without_interactive_the_card_says_how_to_get_it() {
        assert!(no_interactive(false).contains("Test builds"));
        // Already chosen: the hint would send them in a circle.
        assert!(!no_interactive(true).contains("Test builds"));
        // Show is in every release, so its missing file IS a failure.
        assert_eq!(not_published("show", "v0.38.0"), None);
        assert!(not_published("calibrator", "v0.30.0").is_some());
    }
}
