//! D3a-3 — WHICH HEADS GET A SHADOW, AND WHICH MAPS ARE DRAWN THIS FRAME (plans/engine-d3-shadows.md; owner
//! 2026-11-28: 64 shadowed heads in a 4096² atlas — 8 × 1024, 24 × 512, 32 × 256; the 8 most important always
//! current, the others round-robin with at most 8 extra maps a frame).
//!
//! Pure bookkeeping, no GPU: view3d ranks the lit heads by importance, `assign` gives them tiles (with hysteresis, so
//! a chase that reorders brightness every frame does not reshuffle the atlas — a reshuffled tile is a redraw), and
//! `plan` says which tiles to draw now. A tile's map belongs to the light it was DRAWN for: a light uses its tile only
//! once it has been drawn for it (`ready`) — never another light's map — and a moving light whose redraw waits its
//! turn keeps the map (and the camera it was drawn with) of a frame or two ago: its shadow trails, then catches up.

use std::collections::HashMap;

/// The atlas's side, in texels.
pub const ATLAS: u32 = 4096;
/// Tiles, best first: slots 0..8 are 1024², 8..32 512², 32..64 256².
pub const SLOTS: usize = 64;
/// Where each class ends (exclusive), and its tile size.
pub const CLASS_END: [usize; 3] = [8, 32, 64];
pub const CLASS_SIZE: [u32; 3] = [1024, 512, 256];
/// Hysteresis: a light keeps a tile of class c while its rank is below CLASS_END[c] + MARGIN[c].
pub const MARGIN: [usize; 3] = [2, 6, 8];
/// The round-robin's share: at most this many maps of the lower classes (8..64) drawn a frame — the top 8 are always
/// drawn the frame they change.
pub const EXTRA_PER_FRAME: usize = 8;

pub fn class_of(slot: usize) -> usize { CLASS_END.iter().position(|&e| slot < e).unwrap_or(2) }
fn class_start(c: usize) -> usize { if c == 0 { 0 } else { CLASS_END[c - 1] } }

/// Slot `s`'s tile in texels (x, y, size): the 1024s in two rows of four (y 0–2048), the 512s in three rows of eight
/// (y 2048–3584), the 256s in two rows of sixteen (y 3584–4096).
pub fn tile(s: usize) -> (u32, u32, u32) {
    match class_of(s) {
        0 => ((s as u32 % 4) * 1024, (s as u32 / 4) * 1024, 1024),
        1 => { let j = (s - 8) as u32; ((j % 8) * 512, 2048 + (j / 8) * 512, 512) }
        _ => { let j = (s - 32) as u32; ((j % 16) * 256, 3584 + (j / 16) * 256, 256) }
    }
}

pub struct Atlas {
    /// The light (an id hash) each slot is GIVEN to.
    owner: [Option<u64>; SLOTS],
    /// What each slot's map was last DRAWN for: (light, key).
    drawn: [Option<(u64, u64)>; SLOTS],
    /// Frames a slot has been waiting with a changed key.
    waited: [u32; SLOTS],
}

impl Atlas {
    pub fn new() -> Self { Self { owner: [None; SLOTS], drawn: [None; SLOTS], waited: [0; SLOTS] } }

    /// Give tiles to `ranked` (light ids, most important first; only lights that should be considered at all).
    pub fn assign(&mut self, ranked: &[u64]) {
        let rank: HashMap<u64, usize> = ranked.iter().enumerate().map(|(i, &id)| (id, i)).collect();
        // 1. A holder that fell out of its class's band (or out of the list) lets the tile go.
        for s in 0..SLOTS {
            if let Some(o) = self.owner[s] {
                let c = class_of(s);
                if !matches!(rank.get(&o), Some(&r) if r < CLASS_END[c] + MARGIN[c]) { self.owner[s] = None; }
            }
        }
        // 2. Best first: each light into the best class its rank earns that has a free tile — no worse than the class
        //    it holds (it moves up when a better tile is free; it never moves down while it is inside its band).
        for (r, &id) in ranked.iter().enumerate() {
            let Some(want) = (0..3).find(|&c| r < CLASS_END[c]) else { break };
            let cur = (0..SLOTS).find(|&s| self.owner[s] == Some(id));
            for c in want..3 {
                if matches!(cur, Some(s) if class_of(s) <= c) { break; }
                if let Some(f) = (class_start(c)..CLASS_END[c]).find(|&s| self.owner[s].is_none()) {
                    if let Some(old) = cur { self.owner[old] = None; }
                    self.owner[f] = Some(id);
                    break;
                }
            }
        }
    }

    pub fn owner(&self, s: usize) -> Option<u64> { self.owner[s] }

    /// The slot whose map is ready for light `id` (drawn for it — perhaps a frame or two ago).
    pub fn ready(&self, s: usize) -> bool { matches!((self.owner[s], self.drawn[s]), (Some(o), Some((d, _))) if o == d) }

    /// Which slots to draw this frame, given each slot's wanted key (from its owner's shadow camera and the casters;
    /// None where the slot has no owner). Every changed slot of the top class; then up to EXTRA_PER_FRAME of the rest,
    /// the longest-waiting first (then the better class). The slots drawn are marked drawn.
    pub fn plan(&mut self, keys: &[Option<u64>; SLOTS]) -> Vec<usize> {
        let mut out = Vec::new();
        let mut rest = Vec::new();
        for s in 0..SLOTS {
            let (Some(o), Some(k)) = (self.owner[s], keys[s]) else { continue };
            if self.drawn[s] == Some((o, k)) { self.waited[s] = 0; continue; }
            if class_of(s) == 0 { out.push(s); } else { rest.push(s); }
        }
        rest.sort_by_key(|&s| (std::cmp::Reverse(self.waited[s]), s));
        let (now, later) = rest.split_at(rest.len().min(EXTRA_PER_FRAME));
        out.extend_from_slice(now);
        for &s in later { self.waited[s] += 1; }
        for &s in &out { self.drawn[s] = Some((self.owner[s].unwrap(), keys[s].unwrap())); self.waited[s] = 0; }
        out
    }

    /// How many slots are waiting with a changed map (the round-robin's backlog), and the longest wait in frames.
    pub fn backlog(&self) -> (usize, u32) {
        let w = (0..SLOTS).filter(|&s| self.waited[s] > 0);
        (w.clone().count(), w.map(|s| self.waited[s]).max().unwrap_or(0))
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_tiles_fill_the_atlas_without_overlapping() {
        let mut area = 0u64;
        for a in 0..SLOTS {
            let (x, y, s) = tile(a);
            assert!(x + s <= ATLAS && y + s <= ATLAS, "slot {a} leaves the atlas");
            assert_eq!(s, CLASS_SIZE[class_of(a)]);
            area += (s as u64) * (s as u64);
            for b in a + 1..SLOTS {
                let (x2, y2, s2) = tile(b);
                assert!(x + s <= x2 || x2 + s2 <= x || y + s <= y2 || y2 + s2 <= y, "slots {a} and {b} overlap");
            }
        }
        assert_eq!(area, (ATLAS as u64) * (ATLAS as u64), "the 64 tiles are exactly the atlas");
    }

    #[test]
    fn the_ranking_fills_the_classes_in_order() {
        let mut a = Atlas::new();
        let ids: Vec<u64> = (1..=70).collect();
        a.assign(&ids);
        for s in 0..SLOTS { assert_eq!(a.owner(s), Some(s as u64 + 1), "slot {s}"); }
    }

    #[test]
    fn a_reordered_chase_keeps_its_tiles_inside_the_margin() {
        let mut a = Atlas::new();
        let ids: Vec<u64> = (1..=20).collect();
        a.assign(&ids);
        let before: Vec<_> = (0..SLOTS).map(|s| a.owner(s)).collect();
        // Rank 8 and 9 swap with rank 6 and 7 — inside the top class's margin of 2.
        let mut r = ids.clone();
        r.swap(6, 8); r.swap(7, 9);
        a.assign(&r);
        let after: Vec<_> = (0..SLOTS).map(|s| a.owner(s)).collect();
        assert_eq!(before[..8], after[..8], "the top tiles must not reshuffle inside the margin");
    }

    #[test]
    fn a_light_far_down_the_ranking_gives_its_tile_up() {
        let mut a = Atlas::new();
        let ids: Vec<u64> = (1..=40).collect();
        a.assign(&ids);
        // Light 1 (slot 0) drops to rank 30: out of the top class's band — it moves to a 512 tile.
        let mut r: Vec<u64> = (2..=31).collect();
        r.push(1);
        r.extend(32..=40);
        a.assign(&r);
        let s1 = (0..SLOTS).find(|&s| a.owner(s) == Some(1)).expect("still shadowed");
        assert_eq!(class_of(s1), 1, "rank 30 holds a 512 tile");
        assert!((0..8).all(|s| a.owner(s).is_some()), "its 1024 went to another light");
    }

    #[test]
    fn the_top_class_is_always_drawn_the_rest_round_robin() {
        let mut a = Atlas::new();
        let ids: Vec<u64> = (1..=64).collect();
        a.assign(&ids);
        let mut keys = [None; SLOTS];
        for s in 0..SLOTS { keys[s] = Some(1000 + s as u64); }
        // First frame: the 8 top + 8 others.
        let p = a.plan(&keys);
        assert_eq!(p.len(), 8 + EXTRA_PER_FRAME);
        assert!((0..8).all(|s| p.contains(&s)));
        // Every slot is drawn within ceil(56 / 8) = 7 frames, the top 8 never waiting.
        let mut seen: std::collections::HashSet<usize> = p.iter().copied().collect();
        for _ in 0..6 { seen.extend(a.plan(&keys)); }
        assert_eq!(seen.len(), SLOTS, "every slot drawn within 7 frames");
        assert!(a.plan(&keys).is_empty(), "nothing changed, nothing drawn");
        // All 64 move: the top 8 are drawn now, the others wait their turn; the longest wait is bounded.
        for s in 0..SLOTS { keys[s] = Some(2000 + s as u64); }
        let mut worst = 0;
        for _ in 0..7 { a.plan(&keys); worst = worst.max(a.backlog().1); }
        assert!(worst <= 6, "a tile waited {worst} frames");
        assert_eq!(a.backlog().0, 0, "the backlog drains");
    }

    #[test]
    fn a_tile_is_never_read_for_a_light_it_was_not_drawn_for() {
        let mut a = Atlas::new();
        a.assign(&[7]);
        assert!(!a.ready(0), "assigned but not drawn: unshadowed, not another light's map");
        let mut keys = [None; SLOTS];
        keys[0] = Some(1);
        a.plan(&keys);
        assert!(a.ready(0));
        a.assign(&[8]);   // light 7 gone, 8 takes the tile
        assert_eq!(a.owner(0), Some(8));
        assert!(!a.ready(0), "the tile still holds light 7's map");
    }
}
