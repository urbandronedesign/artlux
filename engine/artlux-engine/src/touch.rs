//! Fingers on the windows of the outputs, told to the host as lines — only when it asks (`ARTLUX_ENGINE_TOUCH=1`, set by
//! ArtLux Interactive; ArtLux Show does not listen). Each line holds ALL that lie on one window now, by places from 0 to 1
//! of it, so nothing can hang when a line is lost:
//!   {"type":"fingers","id":"<output>","points":[[<finger>,x,y],…],"ups":[<finger>,…]}
//! What a place means — slices, bends, a calibration — the host works out (packages/ix-map/src/touch.ts): a window here only
//! says where it was touched, and nothing of the picture waits for it.
//! The same words as the browser output says (packages/ix-browser/src/page/glass.ts).
use std::time::{Duration, Instant};
use winit::event::{ElementState, MouseButton, TouchPhase, WindowEvent};

/// Moves are told at once, and the next ones together after this time: a glass says up to 240 a second for each finger.
const EVERY: Duration = Duration::from_millis(8);
const MOST: usize = 40;
/// Some drivers send a mouse after a touch. For so long a mouse is not believed.
const NO_MOUSE: Duration = Duration::from_millis(700);
/// The mouse is a finger too. The numbers of the others come after it.
const MOUSE: u64 = 0;

pub fn asked() -> bool { static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new(); *ON.get_or_init(|| std::env::var("ARTLUX_ENGINE_TOUCH").as_deref() == Ok("1")) }

#[derive(Default)]
pub struct Glass { down: Vec<(u64, f64, f64)>, ups: Vec<u64>, mouse: (f64, f64), touched: Option<Instant>, said: Option<Instant>, waits: bool }

impl Glass {
    /// What a window heard. Some: to be told now. `size`: its inner size in the pixels of the event.
    pub fn hear(&mut self, e: &WindowEvent, size: (u32, u32), now: Instant) -> Option<String> {
        let at = |x: f64, y: f64| (x / size.0.max(1) as f64, y / size.1.max(1) as f64);
        match e {
            WindowEvent::Touch(t) => {
                self.touched = Some(now);
                let (x, y) = at(t.location.x, t.location.y);
                match t.phase {
                    TouchPhase::Started => self.land(t.id + 1, x, y, now),
                    TouchPhase::Moved => self.go(t.id + 1, x, y, now),
                    TouchPhase::Ended => self.leave(t.id + 1, true, now),
                    TouchPhase::Cancelled => self.leave(t.id + 1, false, now),
                }
            }
            WindowEvent::CursorMoved { position, .. } => { self.mouse = at(position.x, position.y); self.go(MOUSE, self.mouse.0, self.mouse.1, now) }
            WindowEvent::MouseInput { state, button: MouseButton::Left, .. } => match state {
                ElementState::Pressed if self.touched.is_none_or(|t| now.duration_since(t) > NO_MOUSE) => self.land(MOUSE, self.mouse.0, self.mouse.1, now),
                ElementState::Pressed => None,
                ElementState::Released => self.leave(MOUSE, true, now),
            },
            _ => None,
        }
    }
    fn land(&mut self, id: u64, x: f64, y: f64, now: Instant) -> Option<String> {
        self.down.retain(|p| p.0 != id);
        if self.down.len() >= MOST { return None; }
        self.down.push((id, x, y));
        Some(self.say(now))
    }
    fn go(&mut self, id: u64, x: f64, y: f64, now: Instant) -> Option<String> {
        let p = self.down.iter_mut().find(|p| p.0 == id)?;
        if (p.1, p.2) == (x, y) { return None; }
        (p.1, p.2) = (x, y);
        if self.said.is_none_or(|t| now.duration_since(t) >= EVERY) { Some(self.say(now)) } else { self.waits = true; None }
    }
    fn leave(&mut self, id: u64, lifted: bool, now: Instant) -> Option<String> {
        let n = self.down.len();
        self.down.retain(|p| p.0 != id);
        if self.down.len() == n { return None; }
        if lifted { self.ups.push(id); }
        Some(self.say(now))
    }
    /// The moves that waited, once their time has come.
    pub fn due(&mut self, now: Instant) -> Option<String> { (self.waits && self.said.is_none_or(|t| now.duration_since(t) >= EVERY)).then(|| self.say(now)) }
    /// When `due` should be asked again.
    pub fn next(&self) -> Option<Instant> { if self.waits { self.said.map(|t| t + EVERY) } else { None } }
    /// `points` and `ups`: the end of the line, after its id.
    fn say(&mut self, now: Instant) -> String {
        self.said = Some(now);
        self.waits = false;
        let points: Vec<String> = self.down.iter().map(|(id, x, y)| format!("[{id},{x:.6},{y:.6}]")).collect();
        let ups: Vec<String> = self.ups.drain(..).map(|id| id.to_string()).collect();
        format!(r#""points":[{}],"ups":[{}]"#, points.join(","), ups.join(","))
    }
}
pub fn line(id: &str, rest: &str) -> String { format!(r#"{{"type":"fingers","id":{},{rest}}}"#, serde_json::to_string(id).unwrap_or_default()) }

/// Nothing of Windows' own over the picture: no circles at a finger, no square after a long press, no ripple of a pen.
#[cfg(windows)]
pub fn quiet(w: &winit::window::Window) {
    use windows::Win32::{Foundation::HWND, UI::Controls::*};
    use winit::raw_window_handle::{HasWindowHandle, RawWindowHandle};
    let Ok(h) = w.window_handle() else { return };
    let RawWindowHandle::Win32(h) = h.as_raw() else { return };
    let (h, off) = (HWND(h.hwnd.get() as *mut core::ffi::c_void), windows::core::BOOL(0));
    for f in [FEEDBACK_TOUCH_CONTACTVISUALIZATION, FEEDBACK_PEN_BARRELVISUALIZATION, FEEDBACK_PEN_TAP, FEEDBACK_PEN_DOUBLETAP, FEEDBACK_PEN_PRESSANDHOLD, FEEDBACK_PEN_RIGHTTAP, FEEDBACK_TOUCH_TAP, FEEDBACK_TOUCH_DOUBLETAP, FEEDBACK_TOUCH_PRESSANDHOLD, FEEDBACK_TOUCH_RIGHTTAP, FEEDBACK_GESTURE_PRESSANDTAP] {
        let _ = unsafe { SetWindowFeedbackSetting(h, f, 0, 4, Some(&off as *const _ as *const core::ffi::c_void)) };
    }
}
#[cfg(not(windows))]
pub fn quiet(_: &winit::window::Window) {}

#[cfg(test)]
mod tests {
    use super::*;
    use winit::{dpi::PhysicalPosition, event::{DeviceId, Touch}};
    fn touch(id: u64, phase: TouchPhase, x: f64, y: f64) -> WindowEvent { WindowEvent::Touch(Touch { device_id: DeviceId::dummy(), phase, location: PhysicalPosition::new(x, y), force: None, id }) }
    fn press(state: ElementState) -> WindowEvent { WindowEvent::MouseInput { device_id: DeviceId::dummy(), state, button: MouseButton::Left } }
    const S: (u32, u32) = (1920, 1080);

    #[test]
    fn fingers_are_told_all_together_and_moves_not_more_often_than_needed() {
        let (mut g, t) = (Glass::default(), Instant::now());
        let ms = |n: u64| t + Duration::from_millis(n);
        assert_eq!(g.hear(&touch(7, TouchPhase::Started, 960.0, 540.0), S, t).unwrap(), r#""points":[[8,0.500000,0.500000]],"ups":[]"#);
        // Another one at the same moment: at once, never kept back.
        assert_eq!(g.hear(&touch(8, TouchPhase::Started, 0.0, 0.0), S, ms(1)).unwrap(), r#""points":[[8,0.500000,0.500000],[9,0.000000,0.000000]],"ups":[]"#);
        for n in 2..9 { assert!(g.hear(&touch(7, TouchPhase::Moved, 960.0 + n as f64, 540.0), S, ms(n)).is_none()); }
        assert_eq!(g.next(), Some(ms(9)));
        assert!(g.due(ms(8)).is_none());
        assert_eq!(g.due(ms(9)).unwrap(), r#""points":[[8,0.504167,0.500000],[9,0.000000,0.000000]],"ups":[]"#);
        assert!(g.due(ms(30)).is_none() && g.next().is_none());
        assert_eq!(g.hear(&touch(7, TouchPhase::Ended, 968.0, 540.0), S, ms(31)).unwrap(), r#""points":[[9,0.000000,0.000000]],"ups":[8]"#);
        // Taken back by the system: gone, and not lifted.
        assert_eq!(g.hear(&touch(8, TouchPhase::Cancelled, 0.0, 0.0), S, ms(32)).unwrap(), r#""points":[],"ups":[]"#);
        assert!(g.hear(&touch(8, TouchPhase::Moved, 5.0, 5.0), S, ms(60)).is_none(), "one that is gone does not come back");
    }
    #[test]
    fn a_mouse_is_one_finger_but_not_the_echo_of_a_touch() {
        let (mut g, t) = (Glass::default(), Instant::now());
        let at = |x: f64| WindowEvent::CursorMoved { device_id: DeviceId::dummy(), position: PhysicalPosition::new(x, 0.0) };
        assert!(g.hear(&at(192.0), S, t).is_none(), "it only passes");
        assert_eq!(g.hear(&press(ElementState::Pressed), S, t).unwrap(), r#""points":[[0,0.100000,0.000000]],"ups":[]"#);
        assert_eq!(g.hear(&press(ElementState::Released), S, t).unwrap(), r#""points":[],"ups":[0]"#);
        g.hear(&touch(1, TouchPhase::Started, 0.0, 0.0), S, t); g.hear(&touch(1, TouchPhase::Ended, 0.0, 0.0), S, t);
        assert!(g.hear(&press(ElementState::Pressed), S, t + Duration::from_millis(100)).is_none());
        assert!(g.hear(&press(ElementState::Pressed), S, t + Duration::from_millis(900)).is_some());
    }
    #[test]
    fn a_name_with_quotes_stays_one_line() { assert_eq!(line("a\"b", r#""points":[],"ups":[]"#), r#"{"type":"fingers","id":"a\"b","points":[],"ups":[]}"#); }
}
