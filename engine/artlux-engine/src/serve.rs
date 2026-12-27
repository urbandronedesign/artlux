//! E1a — THE ENGINE AS ARTLUX'S CHILD PROCESS: `artlux-engine --serve` (plans/native-engine.md §9c).
//!
//! Main (src/main/engineHost.ts) spawns it and talks newline-delimited JSON over stdio:
//!   engine → main   {"type":"hello","version":"…","adapter":"…","backend":"…","pid":N,"can":["pieces","mask","live","scene"]}   once,
//!                   device open; `can`: what a document may ask beyond the first version (runtime.rs header)
//!   engine → main   {"type":"pieces","rev":r,"id":outputId,"drawn":[id…],"why":{id:"…"}}   after each document, for each
//!                   projector that has `pieces` or a mask (runtime.rs header)
//!   main → engine   {"ping":N}             every second
//!   engine → main   {"type":"pong","n":N}  the answer — an engine that stops answering is HUNG, and main
//!                                          kills and restarts it
//!   main → engine   {"quit":true}          a clean stop
//!   main → engine   {"type":"output"|"doc"|"tick", …}   E1f: the live document and its frames (runtime.rs)
//!   engine → main   {"type":"owns","rev":r,"owns":b,"why":"…"}   whether the engine drives the wire
//!   engine → main   {"type":"sent","n":N,"d":D,"pps":P,"fps":F,"u":U}  a frame went to the wire (the liveness main
//!                   mutes the app on); N frames drawn so far, D ticks dropped by coalescing so far, and the sender's
//!                   own counters (packets/s, frames/s incl. keep-alive, universes) — the app output engine's numbers
//!   main → engine   {"type":"bakeBegin"|"bakeFrame"|"bakeEnd"|"bakeCancel","req":N,…}   E6a: a bake drawn and encoded here
//!   engine → main   {"type":"bake","req":N,"ok":b,"value"|"error":…}   its answer, one per message
//!   engine → main   {"type":"projOwns","rev":r,"owns":b,"why":"...","open":n,"owned":[id…],"kept":[id…]}   E1f-3:
//!                   which outputs the engine's own windows now show (main covers those app windows) — E6i step 2:
//!                   PER OUTPUT; `kept` the ones the app keeps, `why` their reasons, `owns` = at least one shown
//!   main → engine   {"type":"outputFront","id":outputId}   a windowed output above the other windows (outputs.rs `front`)
//!   engine → main   {"type":"filmReady","key","path"}   a film has its first picture — only for a document that asks
//!                   (runtime.rs header)
//!   main → engine   {"type":"scene","n","pid","handle":"0x…","of":[{"key","x","y","w","h"}…]} | {"type":"scene","key","gone":true}
//!                   an image painted by a hidden page of the host (scenes.rs; runtime.rs header), copied beside the drawing
//!   engine → main   {"type":"sceneFree","n","why"?}   that one is copied (or can not be): the page may have it again
//!   main → engine   {"type":"vp","cameras":[{"id","port","cameraId","axes","custom","delayMs","predictMs","filter",
//!                   "nodal","stage","fovDeg","aspect","near","far","overscan","fixed"}…]}   VP1: the tracked cameras — replaces the whole set
//!                   (trackin.rs has the contract). Handled on the STDIN thread, not the render thread: tracking must
//!                   report with nothing rendering. VP3-1: the lens — fovDeg HORIZONTAL (default 50), aspect = sensor
//!                   w / h (16/9), near 0.05, far 250.
//!                   VP3-1: a projected source's `proj` (scene3d model content → view3d.rs; a calibrated output's venue →
//!                   calib3d.rs) may carry "follow":"<camera id>": the engine then REPLACES its view / eye every frame
//!                   with that camera's (trackin.rs `view_proj_gl`), live or frozen at its last pose; the host's own
//!                   view / eye stand until the first packet (and are what the browser path draws).
//!                   VP3-2: a document surface whose content is {"type":"VP_CAMERA","vpCameraId":id,"world":{…}} shows
//!                   the virtual world from that camera, rendered here per tick (runtime.rs header, vpworld.rs) — the
//!                   world in world space, the camera's view / projection substituted by the engine.
//!                   VP3-3: a camera's "overscan" (0…1) widens tan(half fov) on both axes by (1 + overscan) inside the
//!                   one lens function — the VP world and the projection that carries it agree. "fixed":true (or no
//!                   port / port 0) is a STAGE EYE: no socket, its rest pose (stage ∘ nodal) for ever; vpPose says
//!                   ok:true, hz 0, "fixed":true. A projected content source may carry "under":{"surface",
//!                   "proj"?: {…same shape, follow too}} beside surface / proj (view3d.rs AND calib3d.rs): it shows where
//!                   the projection's weight w < 1 — col = mix(under · uw, inner, w), w = inside ? edgeRamp(ndc, soft) ·
//!                   facing · visible : 0 (calib3d.rs `Src` has the formula the browser shares).
//!   engine → main   {"type":"vpPose","cams":[{"id","ok","ageMs","hz","bad","pos","quat","zoom","focus","user","raw","fixed"?}…]}
//!                   VP1: 30 Hz while any camera is configured — the UI's throttled copy; the render reads the ring itself
//!   main → engine   {"type":"vpMeasureDelay","camera":id,"surface":sid,"seconds":8,"cancel"?:true}   VP4 §5.4: measure the
//!                   camera's tracking delay against a surface showing its feed (autodelay.rs has the contract)
//!   engine → main   {"type":"vpDelay","camera","surface","ok","delayMs","confidence","peakCorr","why","frames","samples"}
//!   main → engine   {"type":"ltc","device":"<capture input name, empty = off>","channel":n}   VP4: the LTC timecode input
//!   main → engine   {"type":"vpTake","op":"start","path":…,"cams":[ids],"meta":{…}} | {"type":"vpTake","op":"stop"}
//!   engine → main   {"type":"vpTake","op":…,"ok":…,"why"|"path","samples","secs","cams":{id:{samples,tcIn,tcOut}}}  UX6
//!                   (ltc.rs has the contract); every vpPose then carries "tc":{"locked","tc","fps","df",…} (null when
//!                   off) and each camera its newest sample's "tc" while locked. Handled on the stdin thread, opened on
//!                   the LTC thread.
//!   main → engine   {"type":"ltcDevices"}  →  engine → main {"type":"ltcDevices","list":[{"name","channels"}…]}
//!   main → engine   {"type":"plateDevices"} → engine → main {"type":"plateDevices","decklink":[{name,model,id,detect,reference}…],"ffmpeg":bool}
//! stdin closing (main gone, crashed or quit) also ends it: the engine never outlives the app.
//!
//! Exit codes main acts on: 0 clean, 2 REFUSED (no usable hardware adapter — restarting would refuse
//! again, so main logs it and does not loop), anything else a crash → restart.
//!
//! TEST HOOK (the harness only): when `ARTLUX_ENGINE_TEST_HANG_FILE` names a file that EXISTS, the engine
//! deletes it and stops answering pings two seconds after its hello. One-shot by construction — the file
//! is gone for the restarted engine — so a packaged-app probe can prove hang detection without CDP.

use crate::{describe, native_backends, AdapterPolicy, Gpu};
use std::io::{BufRead, Write};
use std::process::ExitCode;
use std::time::Duration;

fn field_u64(line: &str, key: &str) -> Option<u64> {
    let rest = line.split(&format!("\"{key}\":")).nth(1)?;
    let digits: String = rest.trim_start().chars().take_while(|c| c.is_ascii_digit()).collect();
    digits.parse().ok()
}

fn json_str(s: &str) -> String {
    format!("\"{}\"", s.replace('\\', "\\\\").replace('"', "\\\""))
}

pub fn run(policy: AdapterPolicy) -> ExitCode {
    // E1f-3: the GPU is opened ON THE WINDOWS THREAD (outputs.rs prepare — a device from another thread made
    // surfaces the presenter could not configure). No window system: opened here, without outputs.
    let (gpu, windows) = match crate::outputs::prepare(policy) {
        Ok(w) => (w.gpu.clone(), Some(w)),
        Err(Some(e)) => { eprintln!("artlux-engine: {e}"); return ExitCode::from(2); }
        Err(None) => match Gpu::open(policy) {
            Ok(g) => (std::sync::Arc::new(g), None),
            Err(e) => { eprintln!("artlux-engine: {e}"); return ExitCode::from(2); }
        },
    };
    // E6h TEST HOOK: the RENDER thread stalls (forever) on the first tick after this file appears, while the stdin
    // thread goes on answering pings — the failure only main's "ticks in, no frames out" watch can see.
    let stall_file = std::env::var_os("ARTLUX_ENGINE_TEST_STALL_FILE").map(std::path::PathBuf::from);
    let hang = std::env::var_os("ARTLUX_ENGINE_TEST_HANG_FILE")
        .map(std::path::PathBuf::from)
        .filter(|p| p.exists())
        .map(|p| { let _ = std::fs::remove_file(&p); std::time::Instant::now() + Duration::from_secs(2) });
    let mut out = std::io::stdout().lock();
    let hello = format!(
        r#"{{"type":"hello","version":{},"adapter":{},"backend":{},"pid":{},"can":["pieces","mask","live","scene"]}}"#,
        json_str(env!("CARGO_PKG_VERSION")),
        json_str(&describe(&gpu.info)),
        json_str(&format!("{:?}", native_backends())),
        std::process::id()
    );
    if writeln!(out, "{hello}").and_then(|_| out.flush()).is_err() { return ExitCode::SUCCESS; }
    drop(out);
    if hang.is_some() { eprintln!("artlux-engine: TEST HOOK — will stop answering pings in 2 s"); }
    // E1f: TWO THREADS. This one reads stdin and answers pings AT ONCE — a slow frame must never look like a
    // hang to main's watchdog. The render thread does the frames; ticks are COALESCED there (only the
    // newest is drawn), so a frame that takes longer than the host's interval drops ticks instead of
    // queueing them.
    // (already an Arc: the windows thread opened it — see above)
    let (tx, rx) = std::sync::mpsc::channel::<serde_json::Value>();
    // E3m: sound — its own thread (a device open takes seconds; no frame may wait for it). audio.rs `serve`.
    let (atx, arx) = std::sync::mpsc::channel::<serde_json::Value>();
    let audio = std::thread::Builder::new().name("audio".into()).spawn(move || crate::audio::serve(arx)).expect("audio thread");
    // VP1: camera tracking (trackin.rs) — its own reader threads and 30 Hz report; the render thread only samples it.
    let tracker = std::sync::Arc::new(crate::trackin::Tracker::new());
    // VP3-1: and process-wide — the 3D view's and the projector outputs' threads sample it for `proj.follow`.
    crate::trackin::install(tracker.clone());
    #[cfg(windows)]
    let (scenes, stx) = {
        let all = std::sync::Arc::new(crate::scenes::Scenes::default());
        let (stx, srx) = std::sync::mpsc::channel::<serde_json::Value>();
        let (g, a) = (gpu.clone(), all.clone());
        let _ = std::thread::Builder::new().name("scenes".into()).spawn(move || crate::scenes::serve(g, a, srx));
        (all, stx)
    };
    let render = {
        let gpu = gpu.clone();
        let tracker = tracker.clone();
        std::thread::Builder::new().name("render".into()).spawn(move || {
          // A PANICKING RENDER THREAD ENDS THE PROCESS (E6a, found by test:engine-bake: a wgpu validation error panics).
          // The stdin thread would otherwise go on answering pings, so main saw a live engine that would never draw
          // again or answer anything it waits on (a bake frame: the app hung). Exiting makes it a crash, and main
          // restarts the engine — the watchdog rung every other failure already takes.
          let body = std::panic::AssertUnwindSafe(move || {
            let mut rt = crate::runtime::Runtime::new(gpu.clone());
            rt.tracker = Some(tracker);
            #[cfg(windows)]
            { rt.scenes = scenes; }
            // E1f-3: the projector outputs' windows thread. Its report (which outputs actually opened) is
            // the answer main waits for: {"type":"projOwns",...} for the document that asked.
            let proj_rev = std::sync::Arc::new(std::sync::atomic::AtomicU64::new(0));
            let shared = std::sync::Arc::new(std::sync::Mutex::new(crate::outputs::Shared::default()));
            {
                let pr = proj_rev.clone();
                let report = Box::new(move |open: Vec<String>, refused: Vec<(String, String)>| {
                    // Nothing asked, nothing refused: closing every window is not news — the document's own
                    // answer (rt.projectors) already said why the app keeps the outputs.
                    if open.is_empty() && refused.is_empty() { return; }
                    let rev = pr.load(std::sync::atomic::Ordering::SeqCst);
                    // E6i step 2: per output — the engine owns the ones that opened, the app keeps the rest.
                    let owns = !open.is_empty();
                    let why = refused.iter().map(|(id, w)| if w.starts_with("output '") { w.clone() } else { format!("output '{id}': {w}") }).collect::<Vec<_>>().join("; ");
                    let line = serde_json::json!({ "type": "projOwns", "rev": rev, "owns": owns, "why": why, "open": open.len(),
                        "owned": open, "kept": refused.iter().map(|r| r.0.clone()).collect::<Vec<_>>() });
                    let mut o = std::io::stdout().lock();
                    let _ = writeln!(o, "{line}").and_then(|_| o.flush());
                });
                // E4a: the 3D view's state, shared by this thread (it publishes), the windows thread (the window,
                // the mouse) and its presenter. Closing the window from its title bar tells main.
                let view = std::sync::Arc::new(std::sync::Mutex::new(crate::view3d::Shared::default()));
                let view_open = std::sync::Arc::new(std::sync::atomic::AtomicBool::new(false));
                // …and a click in it (E4b: `view3dPick`). One line of JSON each, as every message to main.
                let closed = Box::new(|line: String| {
                    let mut o = std::io::stdout().lock();
                    let _ = writeln!(o, "{line}").and_then(|_| o.flush());
                });
                if let Some(proxy) = windows.and_then(|w| w.attach(shared.clone(), report, view.clone(), view_open.clone(), closed)) { rt.set_outputs(proxy, shared); }
                rt.set_view(view, view_open);
            }
            let mut warned: std::collections::HashSet<String> = Default::default();
            // Ticks REPLACED by a newer one before they were drawn (the coalescing above). Reported with each
            // `sent` as a running total: main turns it into a rate, so a wire running below the host's frame
            // rate says whether the engine was too slow (drops) or was simply not asked (no drops).
            let mut dropped: u64 = 0;
            // coast.rs: the last two REAL ticks (when they came), the app's tick interval measured from them, and the
            // current coasting episode (since the last real tick: frames drawn on the engine's own).
            let mut real: Option<(std::time::Instant, serde_json::Value)> = None;
            let mut real_prev: Option<(std::time::Instant, serde_json::Value)> = None;
            let mut real_dt = 1.0f64 / 60.0;
            let mut coasting: u64 = 0;
            loop {
                // A message — or, once the app has gone quiet for two of its intervals (then one between ticks of our
                // own), None: draw a tick ourselves (coast.rs). Never past COAST_MAX, never in a bake.
                let first: Option<serde_json::Value> = match &real {
                    Some((at, _)) if rt.can_coast() && at.elapsed() < crate::coast::COAST_MAX => {
                        let wait = if coasting > 0 { std::time::Duration::from_secs_f64(real_dt.clamp(0.004, 0.05)) } else { crate::coast::wait_for(real_dt) };
                        match rx.recv_timeout(wait) {
                            Ok(m) => Some(m),
                            Err(std::sync::mpsc::RecvTimeoutError::Timeout) => None,
                            Err(std::sync::mpsc::RecvTimeoutError::Disconnected) => break,
                        }
                    }
                    _ => match rx.recv() { Ok(m) => Some(m), Err(_) => break },
                };
                let mut tick: Option<serde_json::Value> = None;
                let handle = |rt: &mut crate::runtime::Runtime, mut m: serde_json::Value, tick: &mut Option<serde_json::Value>, dropped: &mut u64| match m["type"].as_str() {
                    Some("tick") => { if tick.is_some() { *dropped += 1; crate::prof::add("tick.coalesced", Duration::ZERO); } *tick = Some(m) }
                    Some("doc") => {
                        let (rev, owns, why) = crate::prof::time("doc", || rt.doc(&m["doc"]));
                        let line = format!(r#"{{"type":"owns","rev":{rev},"owns":{owns},"why":{}}}"#, json_str(&why));
                        let mut o = std::io::stdout().lock();
                        let _ = writeln!(o, "{line}").and_then(|_| o.flush());
                        drop(o);
                        proj_rev.store(rev, std::sync::atomic::Ordering::SeqCst);
                        if let Err(w) = crate::prof::time("doc.proj", || rt.projectors(&m["doc"])) {
                            let mut o = std::io::stdout().lock();
                            let _ = writeln!(o, r#"{{"type":"projOwns","rev":{rev},"owns":false,"why":{},"open":0}}"#, json_str(&w)).and_then(|_| o.flush());
                        }
                        // O4-3: the document is KEPT for a re-answer (item 2d step 5), moved, not deep-copied.
                        rt.last_doc = Some(m["doc"].take());
                        *tick = None;   // a tick for the old document is not this document's frame
                    }
                    Some("output") => crate::prof::time("msg.output", || rt.output(&m)),
                    Some("outputFront") => rt.output_front(&m),
                    Some("scene3d") => crate::prof::time("msg.scene3d", || rt.scene3d(&m)),
                    Some("raster") => crate::prof::time("msg.raster", || rt.raster(&m)),
                    // VP-K K4: an AI person mask for a Key (the app's segmenter) — kept until the next one.
                    Some("keyMask") => rt.key_mask(&m),
                    Some("view3d") => crate::prof::time("msg.view3d", || rt.view3d(&m)),
                    Some("view3dSave") => rt.view3d_save(&m),
                    // VP4 §5.4: measure a camera's tracking delay (autodelay.rs) — answered by one `vpDelay`, later.
                    Some("vpMeasureDelay") => rt.vp_measure_delay(&m),
                    // The editor's previews of the films drawn here (preview.rs).
                    #[cfg(windows)]
                    Some("previewOn" | "previewOff" | "previewFree" | "previewForget" | "previewWatch") => rt.previews.message(&m),
                    // E6a: a bake drawn and encoded here (runtime.rs) -- every message answered, in order, never
                    // coalesced: the app waits on each frame before it steps its clock to the next.
                    Some(op @ ("bakeBegin" | "bakeFrame" | "bakeEnd" | "bakeCancel")) => {
                        let r = match op { "bakeBegin" => rt.bake_begin(&m), "bakeFrame" => rt.bake_frame(&m), "bakeEnd" => rt.bake_end(), _ => rt.bake_cancel() };
                        let req = m["req"].as_u64().unwrap_or(0);
                        let line = match r {
                            Ok(v) => serde_json::json!({ "type": "bake", "req": req, "ok": true, "value": v }),
                            Err(e) => serde_json::json!({ "type": "bake", "req": req, "ok": false, "error": e }),
                        };
                        let mut o = std::io::stdout().lock();
                        let _ = writeln!(o, "{line}").and_then(|_| o.flush());
                    }
                    _ => {}
                };
                let coast_tick = first.is_none();
                if let Some(first) = first {
                    handle(&mut rt, first, &mut tick, &mut dropped);
                    while let Ok(m) = rx.try_recv() { handle(&mut rt, m, &mut tick, &mut dropped); }
                } else if let Some((at, last)) = &real {
                    tick = Some(crate::coast::tick(real_prev.as_ref().map(|(a, v)| (*a, v)), (*at, last), std::time::Instant::now(), rt.films_wait()));
                    coasting += 1;
                    crate::prof::add("tick.coast", Duration::ZERO);
                }
                // A REAL tick: remembered for coasting, its interval measured; an episode of coasting ends, said once.
                if !coast_tick {
                    if let Some(t) = &tick {
                        let now = std::time::Instant::now();
                        if let Some((at, _)) = &real {
                            let gap = now.duration_since(*at).as_secs_f64();
                            if coasting > 0 {
                                // How right the coasting was: its playhead for NOW against the app's (+ = coasted ahead,
                                // which the app's tick then steps back). Within a frame or so is right (coast.rs rate).
                                let pred = crate::coast::tick(real_prev.as_ref().map(|(a, v)| (*a, v)), (*at, &real.as_ref().unwrap().1), now, rt.films_wait());
                                let off = match (pred["ph"].as_f64(), t["ph"].as_f64()) { (Some(c), Some(a)) => format!(", the coasted playhead {:+.0} ms from the app's", (c - a) * 1e3), _ => String::new() };
                                eprintln!("artlux-engine: the app's ticks paused {:.0} ms — {coasting} frame(s) drawn on the engine's own clock meanwhile{off}", gap * 1e3);
                                coasting = 0;
                            } else if gap < 0.2 { real_dt = real_dt * 0.9 + gap * 0.1; }
                        }
                        real_prev = real.take();
                        real = Some((now, t.clone()));
                    }
                }
                // Item 2d step 5: a twin camera was resolved by picture during the last tick — answer the SAME
                // document again (main takes a later answer for the current revision), as if it had just come.
                if rt.redo {
                    rt.redo = false;
                    if let Some(d) = rt.last_doc.clone() { handle(&mut rt, serde_json::json!({ "type": "doc", "doc": d }), &mut tick, &mut dropped); }
                }
                if let Some(t) = tick {
                    if stall_file.as_ref().is_some_and(|p| p.exists()) {
                        if let Some(p) = &stall_file { let _ = std::fs::remove_file(p); }
                        eprintln!("artlux-engine: TEST — the render thread stalls");
                        loop { std::thread::sleep(Duration::from_secs(3600)); }
                    }
                    let before = rt.frames;
                    crate::prof::tick_begin();
                    let tick_at = std::time::Instant::now();
                    let ticked = crate::prof::time("tick", || rt.tick(&t));
                    if let Some(l) = crate::prof::tick_end(tick_at.elapsed(), 40.0) { eprintln!("artlux-engine: stats long tick {l}"); }
                    crate::prof::report("render");
                    match ticked {
                        // "I PUT A FRAME ON THE WIRE" — from the RENDER thread, per frame. Main mutes the app
                        // only while these keep coming, so a render thread that STALLS or FAILS while the stdin
                        // reader still answers pings (which an exit or a ping can never reveal) hands the wire
                        // back within ~250 ms. (A killed engine is seen sooner, by its exit: 23 ms measured.)
                        Ok(()) if rt.frames != before => {
                            let mut o = std::io::stdout().lock();
                            let (pps, fps, uni) = rt.wire_stats();
                            let _ = writeln!(o, r#"{{"type":"sent","n":{},"d":{},"pps":{},"fps":{},"u":{}}}"#, rt.frames, dropped, pps, fps, uni).and_then(|_| o.flush());
                        }
                        Ok(()) => {}
                        // Each fault once, not only the first of the engine's life: the second bad file must be named too.
                        Err(e) => { if warned.len() < 200 && warned.insert(e.clone()) { eprintln!("artlux-engine: frame failed: {e}"); } }
                    }
                }
            }
            rt.close();
          });
          if std::panic::catch_unwind(body).is_err() {
              eprintln!("artlux-engine: the render thread panicked — exiting, so main restarts the engine");
              std::process::exit(70);
          }
        }).expect("render thread")
    };
    let mut last_tick_in: Option<std::time::Instant> = None;
    for line in std::io::stdin().lock().lines() {
        let Ok(line) = line else { break };
        // The quit MESSAGE, not the word: a document can carry "quit" anywhere (a surface called so).
        if line.starts_with("{\"quit\"") { break; }
        if line.starts_with("{\"type\":") {
            match serde_json::from_str::<serde_json::Value>(&line) {
                Ok(v) if v["type"] == "audio" => { let _ = atx.send(v); }
                #[cfg(windows)]
                Ok(v) if v["type"] == "scene" => { let _ = stx.send(v); }
                Ok(v) if v["type"] == "vp" => {
                    tracker.configure(&v);
                    // VP-K K7-3: the SDI program outs ride with the cameras (sdiout.rs); their status is in the VP report.
                    #[cfg(windows)]
                    { crate::sdiout::configure(&v); if crate::sdiout::on() { tracker.ensure_reporting(); } }
                }
                // VP4 §5.3: the LTC input (ltc.rs) — its own capture thread; vpPose carries the timecode, so the report
                // thread must run even with no camera configured.
                Ok(v) if v["type"] == "ltc" => { crate::ltc::configure(&v); tracker.ensure_reporting(); }
                Ok(v) if v["type"] == "ltcDevices" => crate::ltc::list_devices_async(),
                // VP-K K1: the camera inputs a VP_SDI surface can open (DeckLinks; ffmpeg for camera files).
                Ok(v) if v["type"] == "plateDevices" => crate::plate::list_devices_async(),
                // UX6: record a take (vptake.rs) — answered at once by one `vpTake` line (a stop after the file is flushed).
                Ok(v) if v["type"] == "vpTake" => {
                    let line = crate::vptake::message(&v);
                    let mut o = std::io::stdout().lock();
                    let _ = writeln!(o, "{line}").and_then(|_| o.flush());
                }
                Ok(v) => {
                    // The HOST's tick rhythm, as it arrives (stats): a gap here is the app not sending, not the engine
                    // being slow — the render thread's `tick.coalesced` is the other half.
                    if crate::prof::on() && v["type"] == "tick" {
                        let now = std::time::Instant::now();
                        if let Some(t) = last_tick_in { crate::prof::add("tick.in", now - t); }
                        last_tick_in = Some(now);
                        crate::prof::report("stdin");
                    }
                    let _ = tx.send(v);
                }
                Err(e) => eprintln!("artlux-engine: bad message: {e}"),
            }
            continue;
        }
        if let Some(n) = field_u64(&line, "ping") {
            if hang.is_some_and(|t| std::time::Instant::now() >= t) {
                // A hang, as main sees one: alive, reading, never answering.
                loop { std::thread::sleep(Duration::from_secs(3600)); }
            }
            let mut o = std::io::stdout().lock();
            if writeln!(o, r#"{{"type":"pong","n":{n}}}"#).and_then(|_| o.flush()).is_err() { break; }
        }
    }
    drop(tx);
    drop(atx);
    let _ = audio.join();   // the device closed before the process goes
    let _ = render.join();
    drop(gpu);
    ExitCode::SUCCESS
}
