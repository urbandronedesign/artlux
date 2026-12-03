//! G9-1 (plans/engine-g-gaussian-splats.md §5 G9, §6 "Network streaming") — A SCAN OPENED FROM A URL.
//!
//! A venue hosted once, opened anywhere: the project names `https://…/venue.alsplat` (our own cache, uploaded as it is —
//! the Scan card's "Save for streaming"), and the pager reads it exactly as it reads the file: node by node, coarse
//! first. Only the READER changes — an HTTP range request per node instead of a seek — so G3's streaming (the cut asks,
//! one loader thread fetches, the frame never waits) holds over a network as it does over a disk.
//!
//! **A disk cache of what was fetched** (`ARTLUX_SPLAT_NET_CACHE`, set by the app to userData/splat-net; a temp folder
//! otherwise): the header and each node, one file each under a folder named by the URL and the file's size. A node is
//! fetched once per machine; offline, a scan opens with what was seen before (a node never fetched stays coarse — its
//! parent is drawn). The app's main process reads and writes the SAME files (main/splatNet.ts — the same key, FNV-1a 64
//! of `url|size`), so the editor's cut and the engine's pages share one download.
use std::io::Read;
use std::path::PathBuf;

/// Whether a model's path is a URL (http or https).
pub fn is_url(p: &str) -> bool { let l = p.trim_start().to_ascii_lowercase(); l.starts_with("http://") || l.starts_with("https://") }

/// FNV-1a 64 — the cache folder's key (main computes the same: a stable hash both languages write in a line).
pub fn fnv1a(s: &str) -> u64 { s.bytes().fold(0xcbf2_9ce4_8422_2325u64, |h, b| (h ^ b as u64).wrapping_mul(0x0000_0100_0000_01b3)) }

fn cache_root() -> PathBuf {
    std::env::var_os("ARTLUX_SPLAT_NET_CACHE").map(PathBuf::from).unwrap_or_else(|| std::env::temp_dir().join("artlux-splat-net"))
}
/// The folder of one hosted scan: its URL and its size (a re-uploaded scan of another size is another folder).
pub fn folder(url: &str, size: u64) -> PathBuf { cache_root().join(format!("{:016x}", fnv1a(&format!("{url}|{size}")))) }

/// Written whole or not at all: a half-written node must never be read back as a node.
fn put(path: &std::path::Path, b: &[u8]) {
    if let Some(d) = path.parent() { let _ = std::fs::create_dir_all(d); }
    let tmp = path.with_extension("part");
    if std::fs::write(&tmp, b).is_ok() { let _ = std::fs::rename(&tmp, path); }
}

/// One hosted cache: its URL, its size, and a connection (ureq's agent keeps it alive between nodes).
pub struct UrlReader { pub url: String, pub size: u64, agent: ureq::Agent }
impl UrlReader {
    fn agent() -> ureq::Agent { ureq::AgentBuilder::new().timeout_connect(std::time::Duration::from_secs(8)).timeout_read(std::time::Duration::from_secs(30)).build() }
    /// Bytes `at .. at + len` by an HTTP range request. A server that answers the whole file (200) is refused — every
    /// node would download the venue.
    fn range(agent: &ureq::Agent, url: &str, at: u64, len: u64) -> Result<(Vec<u8>, Option<u64>), String> {
        if len == 0 { return Ok((Vec::new(), None)); }
        let r = agent.get(url).set("Range", &format!("bytes={}-{}", at, at + len - 1)).call().map_err(|e| format!("{url}: {e}"))?;
        if r.status() != 206 { return Err(format!("{url}: the server does not answer byte ranges (HTTP {}) — host the scan where it does", r.status())); }
        // "bytes a-b/TOTAL": the file's size, the cache folder's key.
        let total = r.header("Content-Range").and_then(|c| c.rsplit('/').next()).and_then(|t| t.trim().parse::<u64>().ok());
        let mut b = Vec::with_capacity(len as usize);
        r.into_reader().take(len).read_to_end(&mut b).map_err(|e| format!("{url}: {e}"))?;
        if b.len() as u64 != len { return Err(format!("{url}: {} of {len} bytes", b.len())); }
        Ok((b, total))
    }
    /// The cache's head — magic, JSON length, JSON — from the network, or (offline) from the disk cache of the last
    /// time it was opened. Returns the reader (its size known) and the head's bytes.
    pub fn open(url: &str) -> Result<(UrlReader, Vec<u8>), String> {
        let agent = Self::agent();
        let net = (|| -> Result<(u64, Vec<u8>), String> {
            let (h, total) = Self::range(&agent, url, 0, 12)?;
            let size = total.ok_or_else(|| format!("{url}: no file size in the server's answer"))?;
            if &h[..8] != crate::splatio::CACHE_MAGIC { return Err(format!("{url}: not an ArtLux splat cache (Save for streaming makes one)")); }
            let jl = u32::from_le_bytes(h[8..12].try_into().unwrap()) as u64;
            let (js, _) = Self::range(&agent, url, 12, jl)?;
            Ok((size, [h, js].concat()))
        })();
        match net {
            Ok((size, head)) => {
                put(&folder(url, size).join("head.bin"), &head);
                std::fs::create_dir_all(cache_root()).ok();
                // The last size this URL had — what an offline open looks under.
                put(&cache_root().join(format!("{:016x}.size", fnv1a(url))), size.to_string().as_bytes());
                Ok((UrlReader { url: url.into(), size, agent }, head))
            }
            Err(e) => {
                // OFFLINE: the folder of the last size seen, if its head was kept.
                let size = std::fs::read_to_string(cache_root().join(format!("{:016x}.size", fnv1a(url)))).ok().and_then(|s| s.trim().parse::<u64>().ok());
                match size.and_then(|s| std::fs::read(folder(url, s).join("head.bin")).ok().map(|h| (s, h))) {
                    Some((s, h)) => { eprintln!("artlux-engine: splats {url}: {e} — opened from what this machine fetched before"); Ok((UrlReader { url: url.into(), size: s, agent }, h)) }
                    None => Err(e),
                }
            }
        }
    }
    /// A second reader on the same scan (the loader thread's own connection).
    pub fn again(&self) -> UrlReader { UrlReader { url: self.url.clone(), size: self.size, agent: Self::agent() } }
    /// Node `i`'s bytes — `g_len` of its splats at `g_at`, `h_len` of its SH at `h_at` — from the disk cache, else
    /// fetched (two ranges) and kept.
    pub fn node(&self, i: u32, g_at: u64, g_len: u64, h_at: u64, h_len: u64) -> std::io::Result<(Vec<u8>, Vec<u8>)> {
        let p = folder(&self.url, self.size).join(format!("{i}.bin"));
        if let Ok(b) = std::fs::read(&p) { if b.len() as u64 == g_len + h_len { let h = b[g_len as usize..].to_vec(); let mut g = b; g.truncate(g_len as usize); return Ok((g, h)); } }
        let io = |e: String| std::io::Error::other(e);
        let (g, _) = Self::range(&self.agent, &self.url, g_at, g_len).map_err(io)?;
        let (h, _) = Self::range(&self.agent, &self.url, h_at, h_len).map_err(io)?;
        put(&p, &[g.as_slice(), h.as_slice()].concat());
        Ok((g, h))
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn fnv_matches_the_app() {
        // The same value main/splatNet.ts computes (its test prints it): the two must find one folder.
        // (The literal is what main/splatNet.ts's key() gives for the same string — computed there with BigInt.)
        assert_eq!(format!("{:016x}", fnv1a("http://127.0.0.1:1/a.alsplat|1234")), "4f16989d3a2e0330");
        assert_eq!(fnv1a(""), 0xcbf2_9ce4_8422_2325);
        assert_eq!(fnv1a("a"), 0xaf63_dc4c_8601_ec8c);
    }
    #[test]
    fn urls_are_told_apart() { assert!(is_url("https://x/y.alsplat")); assert!(is_url("HTTP://x")); assert!(!is_url("C:/a/b.alsplat")); assert!(!is_url("/home/a.ply")); }
}
