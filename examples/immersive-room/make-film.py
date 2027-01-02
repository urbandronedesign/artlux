"""The film of this example: the room unfolded, every point drawn from WHERE IT IS in the room, so light runs over the corners.
Needs Python with numpy and opencv-python:   python make-film.py
The layout is the one that `node scripts/plan-room.cjs` prints: floor on the left, North and East above South and West."""
import os
import cv2
import numpy as np

W, H, FPS, SECONDS = 2400, 800, 24, 10
SIZE, TALL, SPARE, PICTURE = 10.0, 4.0, 0.03, 4.06       # metres: floor, walls, black spare around a screen, height of a wall's picture
STEP = (SIZE + 2 * SPARE) * 3 / W                        # metres per pixel, the same on every side

BLEED = 1.5 * STEP                                       # the picture goes on this far past the edge: black there would be a dark line in every corner


def build(step):
    w, h = round(W * STEP / step), round(H * STEP / step)
    x = (np.arange(w) + 0.5) * step
    y = (np.arange(h) + 0.5) * step
    X, Y = np.meshgrid(x, y)
    full, p, lit, a_, b_ = SIZE + 2 * SPARE, np.zeros((h, w, 3)), np.zeros((h, w), bool), np.zeros((h, w)), np.zeros((h, w))
    def put(mask, along, up, inside, xyz):
        for k in range(3): p[..., k][mask] = np.broadcast_to(xyz[k], X.shape)[mask]
        a_[mask], b_[mask] = along[mask], up[mask]; lit[mask] = inside[mask]
    a, b = X - full / 2, full / 2 - Y
    put(X < full, a, b, (abs(a) < SIZE / 2 + BLEED) & (abs(b) < SIZE / 2 + BLEED), (a, 0 * a, -b))
    for name, cx, cy in (('n', 1, 0), ('e', 2, 0), ('s', 1, 1), ('w', 2, 1)):
        a, b = X - full * (cx + 0.5), TALL / 2 + PICTURE / 2 - (Y - cy * PICTURE)
        m = (X >= full * cx) & (X < full * (cx + 1)) & (Y >= cy * PICTURE) & (Y < (cy + 1) * PICTURE)
        xyz = {'n': (a, b, -SIZE / 2), 's': (-a, b, SIZE / 2), 'e': (SIZE / 2, b, a), 'w': (-SIZE / 2, b, -a)}[name]
        put(m, a, b, (abs(a) < SIZE / 2 + BLEED) & (b > -BLEED) & (b < TALL + BLEED), xyz)
    return p.astype(np.float32), lit, a_, b_


def main():
    here = os.path.dirname(os.path.abspath(__file__))
    half, _, _, _ = build(STEP * 3)                      # the light is soft, so a third of the pixels is enough
    _, lit, a, b = build(STEP)
    # A metre grid, and rings 1 m apart on the floor: squares and circles on every side show that nothing is stretched.
    near = lambda v: abs(v - np.round(v))
    grid = np.exp(-(np.minimum(near(a), near(b)) / 0.012) ** 2) * 0.30
    on_floor = np.arange(W) * STEP < SIZE + 2 * SPARE
    r = np.hypot(a, np.where(on_floor[None, :], b, b - TALL / 2))
    rings = np.exp(-(near(r) / 0.014) ** 2) * (r > 0.5) * np.where(on_floor[None, :], r < 5.01, r < 1.5) * 0.45
    lines = np.maximum(grid, rings).astype(np.float32)[..., None]
    mask = lit.astype(np.float32)[..., None]
    out = cv2.VideoWriter(os.path.join(here, 'assets', 'video', 'room.webm'), cv2.CAP_FFMPEG, cv2.VideoWriter_fourcc(*'VP90'), FPS, (W, H))
    if not out.isOpened(): raise SystemExit('No VP9 encoder here')
    x, y, z = half[..., 0], half[..., 1], half[..., 2]
    colours = np.array([[1.00, 0.45, 0.12], [0.10, 0.75, 1.00], [0.95, 0.20, 0.55], [0.35, 1.00, 0.55]], np.float32)
    for f in range(FPS * SECONDS):
        t = 2 * np.pi * f / (FPS * SECONDS)
        w1 = np.sin(0.7 * x + 1.1 * np.sin(0.5 * z + t) + t) + np.sin(0.6 * z - 0.9 * y + np.sin(0.45 * x - t))
        base = (0.5 + 0.5 * np.sin(1.6 * w1 + 0.5 * y))[..., None]
        rgb = np.array([0.02, 0.07, 0.16], np.float32) + base * np.array([0.03, 0.22, 0.30], np.float32)
        for k, c in enumerate(colours):                  # lights that fly round the room, near the walls and low over the floor
            q = t + k * np.pi / 2
            cx, cz, cy = 4.6 * np.cos(q), 4.6 * np.sin(q), 1.6 + 1.1 * np.sin(2 * q + k)
            d2 = (x - cx) ** 2 + (y - cy) ** 2 + (z - cz) ** 2
            rgb = rgb + (1.1 / (1 + 1.6 * d2))[..., None] * c
        big = cv2.resize(rgb.astype(np.float32), (W, H), interpolation=cv2.INTER_LINEAR)
        img = (np.clip(big + lines, 0, 1) * mask * 255).astype(np.uint8)
        out.write(img[..., ::-1])
    out.release()


main()
