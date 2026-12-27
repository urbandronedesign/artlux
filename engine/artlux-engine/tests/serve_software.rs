// `--serve --software` runs on the software renderer or not at all: a test must never land on the card of a PC where a show runs.
use std::io::Write;
use std::process::{Command, Stdio};

#[test]
fn serve_software_never_opens_the_card() {
    let mut c = Command::new(env!("CARGO_BIN_EXE_artlux-engine")).args(["--serve", "--software"]).env("ARTLUX_NVWARP_PRETEND", "1")
        .stdin(Stdio::piped()).stdout(Stdio::piped()).stderr(Stdio::piped()).spawn().expect("the engine starts");
    // Closing its input ends it too.
    let _ = c.stdin.take().unwrap().write_all(b"{\"quit\":true}\n");
    let out = c.wait_with_output().expect("the engine ends");
    let (said, err) = (String::from_utf8_lossy(&out.stdout), String::from_utf8_lossy(&out.stderr));
    match said.lines().find(|l| l.contains(r#""type":"hello""#)) {
        // lib.rs `describe`: name (backend, DEVICE TYPE, driver).
        Some(hello) => {
            let v: serde_json::Value = serde_json::from_str(hello).expect("hello is JSON");
            let adapter = v["adapter"].as_str().unwrap_or("");
            assert!(adapter.contains(", Cpu, "), "it runs on {adapter}");
        }
        None => {
            assert_eq!(out.status.code(), Some(2), "neither ready nor refused: {err}");
            assert!(err.contains("offers no software adapter") || err.contains("offers none"), "refused for another reason: {err}");
        }
    }
}
