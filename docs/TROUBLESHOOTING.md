# Troubleshooting — start from what you can see

**This page holds no answers of its own.** It is an index: you arrive knowing a *symptom*, and it sends
you to the page that owns it. Every fix lives beside the feature it belongs to, because that is the copy
that gets updated when the feature changes.

Read down the left column until a line matches what is actually in front of you.

---

## Nothing is coming out

| What you see | Where the answer is |
|---|---|
| Fixtures are dark; the app looks fine | [Patching & routing](user-guide/04-patching-and-routing.md) — a fixture with no surface, or no patch, sends nothing |
| Output is on, the DMX Monitor shows traffic, the rig is still dark | [Outputs](OUTPUTS.md) — target IP, universe, protocol, and per-fixture overrides |
| Art-Net worked yesterday, nothing today | [INSTALL.md ▸ Troubleshooting](INSTALL.md#troubleshooting) — the rule may exist but be attached to a network *profile* the adapter is no longer on |
| A projector output is black | [Projector outputs](user-guide/08-projector-outputs.md) — display picked, output enabled, a surface assigned |
| Everything native is dead at once | [INSTALL.md ▸ Troubleshooting](INSTALL.md#troubleshooting) — usually the VC++ redistributable |

## ArtLux Interactive

| What you see | Where the answer is |
|---|---|
| You do not know where to begin, the app did not close normally, or the lamps stay dark | [Interactive ▸ If something goes wrong](INTERACTIVE-START.md#if-something-goes-wrong) |
| The chat does not connect, does not see a picture, or stops | [The chat ▸ If it does not work](INTERACTIVE-CHAT.md#if-it-does-not-work) |
| The show of several projects stopped, or skips a project | [A show of several projects](INTERACTIVE-SHOW.md#when-the-app-or-the-pc-stops-by-accident) |
| A finger does nothing on the table or a screen | [Interactive ▸ If a finger does nothing](INTERACTIVE-START.md#if-a-finger-does-nothing) |
| The 3D scene looks rough, or the piece is slow | [Interactive ▸ If the graphics card is too slow](INTERACTIVE-START.md#if-the-graphics-card-is-too-slow) and [Make a heavy file light](INTERACTIVE-START.md#make-a-heavy-file-light) |
| A screen shows the wrong part of a picture, or one projector stays black | [Slices](INTERACTIVE-SLICES.md#good-to-know) |
| A DMX lamp stays dark, or the wrong lamp answers | [Lights ▸ If it does not work](INTERACTIVE-LIGHTS.md#if-it-does-not-work) |

## There is no sound

| What you see | Where the answer is |
|---|---|
| The audio UI is all there and nothing plays | [DEVELOPMENT.md ▸ no sound?](DEVELOPMENT.md#the-audio-ui-is-all-there-and-nothing-plays--no-sound) — the engine addon, then the output device |
| Only 2 channels open on a multi-output interface | [Audio ▸ Commissioning a speaker rig](user-guide/07-audio.md#commissioning-a-speaker-rig), step 5 — on a vendor driver, ASIO is the only route to outputs 3+ |
| A speaker blips from the wrong box | [Audio ▸ Commissioning a speaker rig](user-guide/07-audio.md#commissioning-a-speaker-rig) — the patch, then the *Placed* pass that catches a mirrored room |
| A reverb on the master does nothing | [Audio ▸ The master strip](user-guide/07-audio.md#the-master-strip) — it is dropped after the decode, by design |
| A sound restarted when it should not have (or the reverse) | [Audio ▸ three containers](user-guide/07-audio.md) — the behaviour follows the container, and there is no flag |
| A fader will not move | [Audio ▸ Automation](user-guide/07-audio.md#automation) — a `LANE` badge means a curve owns it |

## The picture is wrong

| What you see | Where the answer is |
|---|---|
| An NDI source is missing from the list | [NDI ▸ the sources list is empty](NDI.md#troubleshooting) — mDNS does not cross a VLAN; check the network before the app |
| An NDI source is listed, but the surface says "No signal" | [NDI ▸ Troubleshooting](NDI.md#troubleshooting) — turn off any VPN first, then pick the source again; a failed connect is not retried |
| A Spout sender is not appearing | [SPOUT.md](SPOUT.md) — Windows only, and the sender must be running first |
| A video stutters or will not play | [Video codecs](CODECS.md) — HAP vs MP4, and what each costs |
| A shader holds still | [Shaders](SHADERS.md) — it advances with the transport; press play |
| The engine's 3D window is slow or stutters (a 4K window, a big rig in haze) | [3D scene ▸ The 3D view on its own screen](user-guide/09-3d-scene.md#the-3d-view-on-its-own-screen) — **Upscaling**: Auto, then Balanced or Performance; Off is the slowest, not the fastest. Over a glossy venue, **Beams in reflections** (Rendering ▸ Lighting) is the costliest switch to turn off; an HDRI and its backdrop cost little |
| The engine window's soft shadows look grainy, or no light bounces, screens do not light the room, nothing reflects | [3D scene ▸ The 3D view on its own screen](user-guide/09-3d-scene.md#the-3d-view-on-its-own-screen) — all of it needs an RTX card and an Upscaling choice other than Off |
| The HDRI's sun casts no shadow in the engine window (Rendering ▸ Environment) | [3D scene ▸ The 3D view on its own screen](user-guide/09-3d-scene.md#the-3d-view-on-its-own-screen) — sun shadows need a graphics card that traces rays; the first time a panorama is used its sun is found after the panorama itself is ready (a moment later); a panorama with no patch much brighter than the rest (overcast) has no sun to lift; the editor's own Rendered view never shows them |
| The HDRI backdrop's ground slides or stretches under the venue as the camera moves (Rendering ▸ Environment ▸ Backdrop: Grounded) | [3D scene ▸ The 3D view on its own screen](user-guide/09-3d-scene.md#the-3d-view-on-its-own-screen) — *Camera height* is not the height the panorama was shot from: try 1.5–2 m, then nudge it until the ground holds still under a model; a larger *Size* moves the walls further out |
| The HDRI chosen under Rendering ▸ Environment does not light the engine window (it still shows the studio room) | [3D scene ▸ The 3D view on its own screen](user-guide/09-3d-scene.md#the-3d-view-on-its-own-screen) — the first time a panorama is used it is prepared, which takes a moment; if it never changes, the file could not be read (moved or renamed: choose it again) or this machine's editor has no WebGPU to prepare it with (the editor's Rendered view stays plain too) |
| Glass in a model looks solid or grey in the engine window, or is see-through but does not bend what is behind it | [3D scene ▸ The 3D view on its own screen](user-guide/09-3d-scene.md#the-3d-view-on-its-own-screen) — only *real* glass (glTF transmission: Blender's Principled *Transmission*, not *Alpha*) bends; it bends fully on a card that traces rays, only what is on screen without one, and not at all in the Shaded look |
| A venue model shows in flat colours in a reflection (its pattern missing) while the model itself is textured | [3D scene ▸ The 3D view on its own screen](user-guide/09-3d-scene.md#the-3d-view-on-its-own-screen) — reflections show the textures of the first 1,023 images the venue's files carry; past that a file is reflected in its average colours (the log says which). Bake or merge textures into fewer images |
| A venue model's baked ambient occlusion (or another of its maps) does not show in the engine window | [3D scene ▸ The 3D view on its own screen](user-guide/09-3d-scene.md#the-3d-view-on-its-own-screen) — a map on the model's second UV map is left out: export with one UV map |
| A strip shows a vague wash where the shader looks good on screen | [`examples/shader/`](../examples/shader/README.md) — a strip samples one line across the picture |
| Projected blobs are mirrored or rotated | [Tracking ▸ Tips & troubleshooting](user-guide/13-tracking.md#tips--troubleshooting) — Flip H / Flip V / Rotate on the content |
| A projected edge does not match the physical one | [Calibration](user-guide/10-calibration.md), or corner-pin in [Projector outputs](user-guide/08-projector-outputs.md) |
| A video plays at a few frames per second on calibrated projectors | [Calibration ▸ Calibration files](user-guide/10-calibration.md#calibration-files--make-one-when-you-need-one) — live calibration copies the picture to every projector; a file plays it at display rate |
| A fresh calibration does not show; the projectors keep the old aim | [Calibration ▸ Calibration files](user-guide/10-calibration.md#calibration-files--make-one-when-you-need-one) — a loaded file takes over and is remembered across restarts; **Unload** it |
| Projectors playing a calibration file are black | [Calibration ▸ Calibration files](user-guide/10-calibration.md#calibration-files--make-one-when-you-need-one) — a file plays each projector's **own** surface; give it the show's content |
| A Blender projector moved, but the output did not | [3D scene ▸ Projectors named in Blender](user-guide/09-3d-scene.md#projectors-named-in-blender) — moving it does not recalibrate; Start from it, then Clear points |
| Saving in Blender changes nothing in ArtLux | [3D scene ▸ Import a Blender file](user-guide/09-3d-scene.md#import-a-blender-file) — the model must have been added from the `.blend`, and Blender must be found (Preferences ▸ Blender) |

## The show does not behave

| What you see | Where the answer is |
|---|---|
| The state graph does nothing | [Show / state machine ▸ Tips](user-guide/14-show-state-machine.md#tips--troubleshooting) — the machine is disabled by default |
| A show will not loop, or advances too early | [Show / state machine ▸ Tips](user-guide/14-show-state-machine.md#tips--troubleshooting) — *hold at end*, *requireEnd*, and what counts as an end |
| It looks hung but reports playing | [Show / state machine ▸ Tips](user-guide/14-show-state-machine.md#tips--troubleshooting) — that is a state holding |
| It starts black for a few seconds | [Show / state machine ▸ Tips](user-guide/14-show-state-machine.md#tips--troubleshooting) — the cold-start preload gate |
| A zone rule never fires | [Tracking ▸ Tips & troubleshooting](user-guide/13-tracking.md#tips--troubleshooting) — the scene may be listening-off to that zone |
| A moving head points the wrong way | [Moving lights ▸ Troubleshooting](user-guide/16-moving-lights.md#troubleshooting) |
| A cue is overridden by something you cannot see | [Encoding a light show](LIGHTING-SHOW.md) — precedence between takes, clips and live values |
| The tablet remote stops updating, or its buttons do nothing | [Show Control ▸ When the tablet stops updating](SHOW-CONTROL.md#when-the-tablet-stops-updating) — read the top of the tablet's screen: lost connection, or no longer paired |
| The Show Control QR code opens nothing on the tablet | [Show Control ▸ When the tablet stops updating](SHOW-CONTROL.md#when-the-tablet-stops-updating) — scan the code for the tablet's own network; a VPN is never it |

## Nothing is arriving from outside

| What you see | Where the answer is |
|---|---|
| No blobs at all | [Tracking ▸ Tips](user-guide/13-tracking.md#tips--troubleshooting) — ping the tracker first; being on one subnet is not enough |
| `EADDRNOTAVAIL` in the log | [OSC ▸ Troubleshooting](OSC.md#troubleshooting) — the bind address is not a local NIC |
| OSC is enabled and the monitor is silent | [OSC ▸ Troubleshooting](OSC.md#troubleshooting) — the prefix, the port, and the amber monitor |
| An OSC control does nothing | [OSC ▸ Troubleshooting](OSC.md#troubleshooting) — the sender must use the control prefix |
| One person shows as two | [Tracking ▸ Tips](user-guide/13-tracking.md#tips--troubleshooting) — *Merge people*, and the merge radius |
| MediaPipe does nothing | [Tracking](user-guide/13-tracking.md) — on a released build the assets ship; on a source checkout they do not |
| An Augmenta box is silent | [AUGMENTA.md](AUGMENTA.md) — it shares the one OSC listener, so the port is the app's |

## Calibration will not converge

| What you see | Where the answer is |
|---|---|
| The checkerboard is not detected | [CALIBRATION.md ▸ Troubleshooting](CALIBRATION.md#troubleshooting) — light, flatness, and *inner* corner counts |
| "Only N corners decoded" | [CALIBRATION.md ▸ Troubleshooting](CALIBRATION.md#troubleshooting) — focus, contrast, room light |
| The error is high, or the frustum is unstable | [CALIBRATION.md ▸ Troubleshooting](CALIBRATION.md#troubleshooting) — more poses, more spread, non-coplanar points |
| The calibration engine is reported unavailable | [INSTALL.md ▸ Troubleshooting](INSTALL.md#troubleshooting) — the OpenCV DLL beside `calib.node` |

## Installing and starting

| What you see | Where the answer is |
|---|---|
| Windows SmartScreen blocks the download | [Installing](user-guide/17-installing.md#the-warning-you-will-see-first) |
| Defender calls the installer a trojan | [INSTALL.md ▸ Antivirus](INSTALL.md#antivirus--when-defender-calls-the-installer-a-trojan) |
| macOS says the app is damaged, or cannot be verified | [INSTALL.md ▸ macOS and Linux](INSTALL.md#macos-and-linux--read-this-before-you-double-click) — the build is not notarised; right-click, Open |
| The AppImage does nothing | [INSTALL.md ▸ macOS and Linux](INSTALL.md#macos-and-linux--read-this-before-you-double-click) — `chmod +x`, and FUSE 2 |
| The Launcher cannot find a release | [LAUNCHER.md ▸ Troubleshooting](LAUNCHER.md#troubleshooting) |
| A venue PC needs checking before you leave | [Installing ▸ Verify the install](user-guide/17-installing.md#verify-the-install-before-you-leave) |

## It was running and now it is not

| What you see | Where the answer is |
|---|---|
| The 3D view's own window is white, or keeps the same picture after you resize or maximise it | [LOGGING.md ▸ A 3D window that went white or froze](LOGGING.md#a-3d-window-that-went-white-or-froze) — fixed in v0.39.0-rc.8; on an older version, close it and open it again, then restart ArtLux if it is still white |
| A white or blank screen, with the app still up | [WATCHDOG.md ▸ the white screen](WATCHDOG.md#the-white-screen--why-it-needed-its-own-detector) |
| After a long run with a Spout input, the 3D view went white and videos stopped | [SPOUT.md ▸ After a long run](SPOUT.md#after-a-long-run-the-3d-view-went-white-and-videos-stopped) — fixed in v0.33.4 |
| "The editor stopped and was reloaded", or every output stuck on *Waiting for the main window…* | [WATCHDOG.md ▸ When the editor's own process stops](WATCHDOG.md#when-the-editors-own-process-stops) |
| It restarted by itself, repeatedly | [WATCHDOG.md ▸ crash-loop circuit breaker](WATCHDOG.md#crash-loop-circuit-breaker) |
| It will not quit, or quits twice | [OUTPUTS.md ▸ Quitting](OUTPUTS.md#quitting-both-modes) — the route differs per platform *and* between editor and broadcast |
| You need to know what this machine did | [LOGGING.md](LOGGING.md) — one JSONL file per run, with a diff against the last boot |
| You want to watch it from another machine | [MONITORING.md](MONITORING.md) — the metrics endpoint, and how to set the variable on an installed app |

---

**Still stuck?** [LOGGING.md](LOGGING.md) says where this machine's session log is and what it records —
config, timings, which media cost the time, and everything that failed. It is the first thing to read
when the symptom is "it worked last week", because it carries a diff of what changed since the last boot.
