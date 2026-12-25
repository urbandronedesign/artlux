// Stands for native/ndi in the tests: nothing of it reaches the network. TEST (camera) is blue left and yellow right, at 60 images a second; TEST (dies) takes its process down after 10; everything else is off.
const open = new Map(), W = 960, H = 540, picture = n => { const b = Buffer.alloc(W * H * 4, 255); for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) { const i = (y * W + x) * 4, bar = Math.abs(x - n * 8 % W) < 12; b.set(bar ? [255, 255, 255] : x < W / 2 ? [0, 0, 255] : [255, 255, 0], i); } return b; };
module.exports = {
  runtimeAvailable: () => true, setRecvCap() {}, listSources: () => ['TEST (camera)', 'TEST (dies)'],
  recvOpen(id, name) { if (!/^TEST \((camera|dies)\)$/.test(name)) throw new Error('ndi source not found'); open.set(id, 0); },
  recvClose: id => { open.delete(id); },
  recvFrameOf(id) { if (!open.has(id)) return null; const n = open.get(id) + 1; open.set(id, n); if (id === 'TEST (dies)' && n > 10) process.exit(3); return { width: W, height: H, data: picture(n), srcWidth: 1920, srcHeight: 1080 }; },
};
