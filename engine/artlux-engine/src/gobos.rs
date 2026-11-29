//! D5b — THE GOBOS (plans/engine-d5-volumetrics-gobos.md): the fixture library's gobo images, rasterised by
//! scripts/gen-gobos.cjs into assets/gobos.bin (each a SIZE × SIZE grey level — the light the gobo passes) and embedded
//! here. The 3D view uploads them as one texture ARRAY with its mip chain (a frost / a soft focus samples a coarser
//! level) and finds a head's layer by its gobo's key — `key_id`, the same hash lightpack puts in `Beam::gobo_id`.

const PACK: &[u8] = include_bytes!("../assets/gobos.bin");

/// FNV-1a 64 of a gobo key (ProfileRange.goboKey): how a light's state names its gobo without carrying a string.
pub fn key_id(key: &str) -> u64 {
    let mut h: u64 = 0xcbf29ce484222325;
    for b in key.as_bytes() { h ^= *b as u64; h = h.wrapping_mul(0x100000001b3); }
    h
}

/// The pack, parsed: the image size, the keys in layer order, and every layer's full mip chain (level 0 first).
pub struct Gobos { pub size: u32, pub keys: Vec<String>, pub levels: Vec<Vec<Vec<u8>>> }

pub fn load() -> Option<Gobos> {
    let b = PACK;
    if b.len() < 16 || &b[0..4] != b"GOBO" { return None; }
    let u32_at = |o: usize| u32::from_le_bytes([b[o], b[o + 1], b[o + 2], b[o + 3]]);
    let (size, count) = (u32_at(8), u32_at(12) as usize);
    let mut o = 16;
    let (mut keys, mut levels) = (Vec::new(), Vec::new());
    for _ in 0..count {
        let kl = u16::from_le_bytes([*b.get(o)?, *b.get(o + 1)?]) as usize;
        let key = std::str::from_utf8(b.get(o + 2..o + 2 + kl)?).ok()?.to_string();
        o += 2 + kl;
        let n = (size * size) as usize;
        let base = b.get(o..o + n)?.to_vec();
        o += n;
        keys.push(key);
        levels.push(mips(base, size));
    }
    Some(Gobos { size, keys, levels })
}

/// A 2 × 2 box-filtered mip chain down to 1 × 1.
fn mips(base: Vec<u8>, size: u32) -> Vec<Vec<u8>> {
    let mut out = vec![base];
    let mut s = size as usize;
    while s > 1 {
        let h = s / 2;
        let prev = out.last().unwrap();
        let mut next = vec![0u8; h * h];
        for y in 0..h { for x in 0..h {
            let at = |xx: usize, yy: usize| prev[yy * s + xx] as u32;
            next[y * h + x] = ((at(2 * x, 2 * y) + at(2 * x + 1, 2 * y) + at(2 * x, 2 * y + 1) + at(2 * x + 1, 2 * y + 1) + 2) / 4) as u8;
        } }
        out.push(next);
        s = h;
    }
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn the_pack_loads_with_every_gobo_and_its_mips() {
        let g = load().expect("assets/gobos.bin parses");
        assert_eq!(g.size, 256);
        assert!(g.keys.len() >= 40, "{}", g.keys.len());
        assert!(g.keys.iter().any(|k| k == "32-circles"));
        assert_eq!(g.levels[0].len(), 9);   // 256 … 1
        assert_eq!(g.levels[0][8].len(), 1);
        // 32-circles: a black disc — its centre blocks, its corner (the surround) passes.
        let i = g.keys.iter().position(|k| k == "32-circles").unwrap();
        let l0 = &g.levels[i][0];
        assert!(l0[128 * 256 + 128] < 30 && l0[2 * 256 + 2] > 220);
    }
    #[test]
    fn key_ids_are_fnv1a() { assert_eq!(key_id(""), 0xcbf29ce484222325); assert_ne!(key_id("a"), key_id("b")); }
}
