// ⚠ THE FRAME ON SCREEN AT t IS floor(t × fps), NOT round (2026-12-20). Every HAP path rounded, so each frame came up
// HALF A FRAME EARLY: at a loop region's end the frame past it flashed (89 → 90 → 30), at a timeline wrap frame 0 was
// skipped (119 → 1) and the last held 1½ frames — read off the wire by frame number (test:video-loop). MP4 already took
// the last frame at or before t. FRAME_EPS keeps a time exactly on a frame (1.0 × 30 = 29.999…) on that frame. The
// engine follows the same rule to the tick (eval.rs VidTable::frame, hapimport.rs index_at).
export const FRAME_EPS = 1e-6;
export const hapFrameAt = (t: number, fps: number): number => Math.floor(t * fps + FRAME_EPS);
