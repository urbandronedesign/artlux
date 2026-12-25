//! LIVE FEEDS (Spout, NDI) FOR A HOST THAT ASKS TO BE TOLD (`filmReady`, runtime.rs header; ArtLux Interactive's timeline).
//!
//! For ArtLux Show a live source is a surface of its own: one that fails takes the frame or the wire with it, and the app goes
//! on alone. Here it is one layer among others, and it is not there half of the day. So it never costs more than its own layer:
//! no picture = that layer is empty; an error is said, and tried again later; and a receiver is made and let go beside the
//! drawing (Spout's owns a D3D11 device). What is told is told once, not at every tick.

use std::collections::HashMap;
use std::time::{Duration, Instant};

/// So long without a picture before it is said: an NDI source takes about 2 s to be found, a sender that starts again less.
const SILENT: Duration = Duration::from_secs(3);
/// After an error, so long until the next try.
const AGAIN: Duration = Duration::from_secs(1);
/// While a Spout sender is not there it is looked for this often, not at every tick. A look opens its entry for a moment, and a
/// sender that starts again at that very moment takes its own old name for somebody else's and calls itself `name_1` (seen in 2 of 16 restarts).
const LOOK: Duration = Duration::from_millis(250);

/// `said`: what was said last, `Some("")` = it is there.
struct Feed { name: String, since: Option<Instant>, said: Option<String>, again: Option<Instant> }

#[cfg(windows)]
struct Moved(Result<crate::spout::SpoutIn, String>);
// SAFETY: made whole on its thread, then handed over and used by the render thread only. A spoutDX instance and its device
// belong to no thread; only its context may not be used by two at once.
#[cfg(windows)]
unsafe impl Send for Moved {}

#[derive(Default)]
pub struct Feeds {
    all: HashMap<String, Feed>,
    #[cfg(windows)]
    opening: HashMap<String, (String, std::sync::mpsc::Receiver<Moved>)>,
}

impl Feeds {
    fn of(&mut self, key: &str, name: &str) -> &mut Feed {
        if self.all.get(key).is_some_and(|f| f.name != name) { self.all.remove(key); }
        self.all.entry(key.to_string()).or_insert_with(|| Feed { name: name.to_string(), since: None, said: None, again: None })
    }

    /// It has a picture in this tick.
    pub fn there(&mut self, key: &str, name: &str) {
        let f = self.of(key, name);
        f.since = None; f.again = None;
        if f.said.as_deref() != Some("") { f.said = Some(String::new()); tell(key, name, true, ""); }
    }

    /// It has none. `why`: an error, said at once; empty: nobody sends, said when it lasts.
    pub fn absent(&mut self, key: &str, name: &str, why: &str, now: Instant) {
        let f = self.of(key, name);
        let since = *f.since.get_or_insert(now);
        if !why.is_empty() { f.again = Some(now + AGAIN); }
        let text = if why.is_empty() { "nobody sends" } else { why };
        // An error said stays the reason while the next try runs.
        if f.said.as_deref().is_some_and(|s| s == text || (why.is_empty() && !s.is_empty())) { return; }
        if why.is_empty() && now.saturating_duration_since(since) < SILENT { return; }
        f.said = Some(text.to_string());
        tell(key, name, false, text);
    }

    /// Nobody sends: the next look a little later.
    pub fn rest(&mut self, key: &str, name: &str, now: Instant) { self.of(key, name).again = Some(now + LOOK); }

    /// After an error, or between two looks, nothing is tried until its time comes.
    pub fn waits(&self, key: &str, now: Instant) -> bool { self.all.get(key).is_some_and(|f| f.again.is_some_and(|t| now < t)) }

    /// What the document does not name any more is forgotten, and said again when it comes back.
    pub fn keep(&mut self, wanted: impl Fn(&str, &str) -> bool) {
        self.all.retain(|k, f| wanted(k, &f.name));
        #[cfg(windows)]
        {
            let gone: Vec<String> = self.opening.iter().filter(|(k, (n, _))| !wanted(k, n)).map(|(k, _)| k.clone()).collect();
            for k in gone { if let Some(o) = self.opening.remove(&k) { crate::filmgate::close(o); } }
        }
    }

    /// A Spout receiver, made on a thread of its own. None: not yet.
    #[cfg(windows)]
    pub fn spout(&mut self, key: &str, name: &str) -> Option<Result<crate::spout::SpoutIn, String>> {
        if self.opening.get(key).is_none_or(|(n, _)| n != name) {
            let (tx, rx) = std::sync::mpsc::channel();
            let n = name.to_string();
            let made = std::thread::Builder::new().name("spout-open".into()).spawn(move || {
                // The first `receive` is what makes its device.
                let r = crate::spout::SpoutIn::new(&n).map(|mut s| { s.warm(); s });
                if let Err(unwanted) = tx.send(Moved(r)) { crate::filmgate::close(unwanted.0); }
            });
            if let Err(e) = made { return Some(Err(e.to_string())); }
            if let Some(old) = self.opening.insert(key.to_string(), (name.to_string(), rx)) { crate::filmgate::close(old); }
            return None;
        }
        match self.opening[key].1.try_recv() {
            Err(std::sync::mpsc::TryRecvError::Empty) => None,
            Ok(Moved(r)) => { self.opening.remove(key); Some(r) }
            Err(_) => { self.opening.remove(key); Some(Err("its receiver could not be made".into())) }
        }
    }

    #[cfg(test)]
    pub fn said(&self, key: &str) -> Option<&str> { self.all.get(key).and_then(|f| f.said.as_deref()) }
}

fn tell(key: &str, name: &str, there: bool, text: &str) {
    if there { eprintln!("artlux-engine: feed '{name}': there"); } else { eprintln!("artlux-engine: feed '{name}': {text} — its layer is empty until it comes"); }
    crate::runtime::say(&serde_json::json!({ "type": "feed", "key": key, "name": name, "there": there, "text": text }));
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_feed_is_said_once_and_again_when_it_changes() {
        let (mut f, t) = (Feeds::default(), Instant::now());
        let at = |ms: u64| t + Duration::from_millis(ms);
        f.absent("k", "A", "", at(0)); f.absent("k", "A", "", at(2900));
        assert_eq!(f.said("k"), None, "it may be on its way");
        f.absent("k", "A", "", at(3100)); assert_eq!(f.said("k"), Some("nobody sends"));
        f.there("k", "A"); assert_eq!(f.said("k"), Some(""));
        // A short gap is nothing; it counts from the last picture.
        f.absent("k", "A", "", at(9000)); f.there("k", "A"); f.absent("k", "A", "", at(11_000)); f.absent("k", "A", "", at(13_000));
        assert_eq!(f.said("k"), Some(""));
        // An error at once, and it is not tried again in every tick.
        f.absent("k", "A", "broken", at(13_100)); assert_eq!(f.said("k"), Some("broken"));
        assert!(f.waits("k", at(13_200)) && !f.waits("k", at(14_200)));
        f.absent("k", "A", "", at(20_000)); assert_eq!(f.said("k"), Some("broken"), "still the reason");
        // Another sender is another feed.
        f.absent("k", "B", "", at(20_000)); assert_eq!(f.said("k"), None);
        f.keep(|_, n| n == "A"); assert!(f.all.is_empty());
    }
}
