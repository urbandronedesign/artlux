//! A real Spout sender for the tests: `send <name> <width> <height> <seconds>`. Left red, right green, and a white bar that walks.
#[cfg(windows)]
fn main() {
    let a: Vec<String> = std::env::args().collect();
    let n = |i: usize, d: usize| a.get(i).and_then(|s| s.parse().ok()).unwrap_or(d);
    let (name, w, h, s) = (a.get(1).expect("a name"), n(2, 1280), n(3, 720), n(4, 60));
    let mut tx = spout2::dx::Sender::new(name).expect("a sender");
    tx.set_format(87);
    let (t0, mut i) = (std::time::Instant::now(), 0usize);
    let mut px = vec![0u8; w * h * 4];
    while t0.elapsed().as_secs() < s as u64 {
        let bar = (i * 8) % w;
        let row: Vec<u8> = (0..w).flat_map(|x| if x >= bar && x < bar + w / 32 { [255, 255, 255, 0] } else if x < w / 2 { [0, 0, 255, 0] } else { [0, 255, 0, 0] }).collect();
        for y in 0..h { px[y * w * 4..(y + 1) * w * 4].copy_from_slice(&row); }
        tx.send_image(&px, w as u32, h as u32).expect("sent");
        if i == 0 { println!("sending"); }
        i += 1;
        std::thread::sleep(std::time::Duration::from_millis(16));
    }
}
#[cfg(not(windows))]
fn main() {}
