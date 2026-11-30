//! R3-2 (plans/engine-r-pathtracing-dlss.md) — DLSS IN THE 3D VIEW, through NGX.
//!
//! NGX is DLSS's own API (Streamline is built on it): initialised on the engine's D3D12 device, a DLSS feature created
//! for a render size → output size and quality, evaluated on a command list with its inputs — the HDR colour before the
//! tone map, the depth, the motion vectors (motion.rs: render pixels, previous − current, unjittered), the jitter, a
//! reset. Not Streamline: Streamline must run its `presentCommon()` every frame through a wrapper of the app's DXGI swap
//! chain, and the engine's swap chain is wgpu's own (the plan has the account).
//!
//! THE COMMAND LIST IS OUR OWN. wgpu-hal 30 exposes the D3D12 device and queue but not an encoder's command list, so NGX
//! records into an allocator + list of this module's, executed on the SAME queue between two wgpu submissions — the scene
//! (ending with `transition_resources`: the inputs readable, the output writable, the states NGX expects) and the post
//! chain. A queue runs its submissions in order; caches are flushed between ExecuteCommandLists. A fence guards each
//! allocator's reuse.
//!
//! DLSS 4.5's transformer presets: K for DLAA / Quality / Balanced, M for Performance, L for Ultra Performance.
//!
//! R4-1 — RAY RECONSTRUCTION (`nvngx_dlssd.dll`): DLSS with its denoiser, the same modes and render sizes. Created
//! instead of Super Resolution when the frame is ray traced (the caller asks, `rr`): it also takes the diffuse and
//! specular albedo guides, the normals with the roughness in alpha (GB1), the camera's matrices and the haze as a
//! TRANSPARENCY LAYER (premultiplied, upscaled but not denoised — the DLSS-RR Integration Guide, 3.4.10).
//! `ARTLUX_VIEW3D_DLSS` = off (default until signed off) | dlaa | quality | balanced | performance | ultra.

/// The quality the operator asked for (`ARTLUX_VIEW3D_DLSS`).
#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Mode { Dlaa, Quality, Balanced, Performance, Ultra }
/// R4-5: the largest output 'auto' draws at DLAA (2560 × 1440); past it, Quality.
pub const AUTO_DLAA_MAX_PX: u64 = 2560 * 1440;

impl Mode {
    /// A mode by name ('dlaa' | 'quality' | 'balanced' | 'performance' | 'ultra'); 'off' and anything else: none.
    pub fn parse(s: &str) -> Option<Mode> {
        match s { "dlaa" => Some(Mode::Dlaa), "quality" => Some(Mode::Quality), "balanced" => Some(Mode::Balanced),
            "performance" => Some(Mode::Performance), "ultra" => Some(Mode::Ultra), _ => None }
    }
    /// R3-4: ARTLUX_VIEW3D_DLSS when it is set (it overrides the project's scene3D.upscaling).
    pub fn env_override() -> Option<&'static str> {
        static M: std::sync::OnceLock<Option<String>> = std::sync::OnceLock::new();
        M.get_or_init(|| std::env::var("ARTLUX_VIEW3D_DLSS").ok()).as_deref()
    }
    /// R4-5 — 'auto', the default: DLAA up to AUTO_DLAA_MAX_PX of output, QUALITY above. Ray Reconstruction at DLAA size
    /// costs with the output's pixels — and so does everything drawn before it (the lighting, the beams in haze): 4K,
    /// 100 wide heads, frame 17.9 ms at DLAA (RR 6.2) against 9.2 at Quality (RR 3.2, the beams 10.0 → 5.0). Quality
    /// draws a 4K output from ~1440p — never less than DLAA itself draws at the threshold; at 1080p a Quality frame would
    /// come from 720p, so there DLAA stays (owner 2026-11-29: DLAA the 3D view's default).
    pub fn resolve(name: &str, out: (u32, u32)) -> Option<Mode> {
        if name == "auto" { return Some(if out.0 as u64 * out.1 as u64 > AUTO_DLAA_MAX_PX { Mode::Quality } else { Mode::Dlaa }); }
        Mode::parse(name)
    }
    /// The project's choice (scene3D.upscaling, absent → 'auto') for an output of `out` pixels, unless the environment
    /// overrides it — none without the DLSS feature built in.
    pub fn choose(project: &str, out: (u32, u32)) -> Option<Mode> {
        if !cfg!(feature = "dlss") { return None; }
        Mode::resolve(Mode::env_override().unwrap_or(project), out)
    }
    pub fn from_env() -> Option<Mode> {
        static M: std::sync::OnceLock<Option<Mode>> = std::sync::OnceLock::new();
        *M.get_or_init(|| match std::env::var("ARTLUX_VIEW3D_DLSS").as_deref() {
            Ok("dlaa") => Some(Mode::Dlaa), Ok("quality") => Some(Mode::Quality), Ok("balanced") => Some(Mode::Balanced),
            Ok("performance") => Some(Mode::Performance), Ok("ultra") => Some(Mode::Ultra),
            // Owner, 2026-11-29 (soft shadows, ray-traced AO): DLAA is the 3D view's antialiasing wherever the engine was
            // built with DLSS — its accumulation is what cleans the stochastic shadows and AO. "off" (or "0") keeps SMAA.
            Ok("off") | Ok("0") => None,
            _ => if cfg!(feature = "dlss") { Some(Mode::Dlaa) } else { None },
        })
    }
    /// NVSDK_NGX_PerfQuality_Value.
    fn perf_quality(self) -> i32 { match self { Mode::Performance => 0, Mode::Balanced => 1, Mode::Quality => 2, Mode::Ultra => 3, Mode::Dlaa => 5 } }
    pub fn name(self) -> &'static str { match self { Mode::Dlaa => "DLAA", Mode::Quality => "Quality", Mode::Balanced => "Balanced", Mode::Performance => "Performance", Mode::Ultra => "Ultra Performance" } }
}

/// One frame's DLSS inputs (wgpu textures; their D3D12 resources are taken here).
pub struct Inputs<'a> {
    pub color: &'a wgpu::Texture,
    pub depth: &'a wgpu::Texture,
    pub motion: &'a wgpu::Texture,
    pub output: &'a wgpu::Texture,
    pub render: (u32, u32),
    pub out: (u32, u32),
    pub jitter: [f32; 2],
    pub reset: bool,
    pub frame_ms: f32,
    /// R4-1: Ray Reconstruction's extra inputs — Some: denoise as well (the feature made for it).
    pub rr: Option<RrInputs<'a>>,
}
/// Ray Reconstruction's guides (render size): diffuse albedo, specular albedo (rgb), normals + roughness (GB1, packed),
/// the haze over the frame (rgb premultiplied, a = its opacity) when there is any; the camera, unjittered, column-major
/// (= NGX's row-major with the row vector on the left).
pub struct RrInputs<'a> {
    pub diffuse: &'a wgpu::Texture,
    pub specular: &'a wgpu::Texture,
    pub normals: &'a wgpu::Texture,
    pub layer: Option<&'a wgpu::Texture>,
    /// R4-4: the traced reflections' hit distance (world metres, FP16) — RR reprojects the reflections by it.
    pub spec_hit: Option<&'a wgpu::Texture>,
    pub world_to_view: [f32; 16],
    pub view_to_clip: [f32; 16],
}

#[cfg(feature = "dlss")]
mod ngx {
    use std::ffi::{c_char, c_void};
    pub type Result = u32;
    pub fn failed(r: Result) -> bool { (r & 0xFFF0_0000) == 0xBAD0_0000 }
    #[repr(C)] pub struct PathListInfo { pub path: *const *const u16, pub length: u32 }
    #[repr(C)] pub struct LoggingInfo { pub callback: Option<unsafe extern "C" fn(*const c_char, u32, u32)>, pub min_level: u32, pub disable_other_sinks: bool }
    #[repr(C)] pub struct FeatureCommonInfo { pub paths: PathListInfo, pub internal: *mut c_void, pub logging: LoggingInfo }
    pub const VERSION_API: u32 = 0x15;
    pub const ENGINE_CUSTOM: u32 = 0;
    pub const FEATURE_SUPER_SAMPLING: u32 = 1;
    pub const FLAG_HDR: i32 = 1 << 0;
    pub const FLAG_MV_LOW_RES: i32 = 1 << 1;
    pub const FLAG_AUTO_EXPOSURE: i32 = 1 << 6;
    pub const FEATURE_RAY_RECONSTRUCTION: u32 = 13;
    #[link(name = "nvsdk_ngx_d", kind = "static")]
    unsafe extern "C" {
        pub fn NVSDK_NGX_D3D12_Init_with_ProjectID(project: *const c_char, engine: u32, engine_version: *const c_char, data_path: *const u16, device: *mut c_void, info: *const FeatureCommonInfo, version: u32) -> Result;
        pub fn NVSDK_NGX_D3D12_Shutdown1(device: *mut c_void) -> Result;
        pub fn NVSDK_NGX_D3D12_GetCapabilityParameters(out: *mut *mut c_void) -> Result;
        pub fn NVSDK_NGX_D3D12_DestroyParameters(p: *mut c_void) -> Result;
        pub fn NVSDK_NGX_D3D12_CreateFeature(list: *mut c_void, feature: u32, params: *mut c_void, out: *mut *mut c_void) -> Result;
        pub fn NVSDK_NGX_D3D12_ReleaseFeature(handle: *mut c_void) -> Result;
        pub fn NVSDK_NGX_D3D12_EvaluateFeature_C(list: *mut c_void, handle: *const c_void, params: *const c_void, progress: *const c_void) -> Result;
        pub fn NVSDK_NGX_Parameter_SetUI(p: *mut c_void, name: *const c_char, v: u32);
        pub fn NVSDK_NGX_Parameter_SetI(p: *mut c_void, name: *const c_char, v: i32);
        pub fn NVSDK_NGX_Parameter_SetF(p: *mut c_void, name: *const c_char, v: f32);
        pub fn NVSDK_NGX_Parameter_SetD3d12Resource(p: *mut c_void, name: *const c_char, v: *mut c_void);
        pub fn NVSDK_NGX_Parameter_SetVoidPointer(p: *mut c_void, name: *const c_char, v: *mut c_void);
        pub fn NVSDK_NGX_Parameter_GetI(p: *mut c_void, name: *const c_char, out: *mut i32) -> Result;
        pub fn NVSDK_NGX_Parameter_GetUI(p: *mut c_void, name: *const c_char, out: *mut u32) -> Result;
        pub fn NVSDK_NGX_Parameter_GetVoidPointer(p: *mut c_void, name: *const c_char, out: *mut *mut c_void) -> Result;
    }
}

#[cfg(feature = "dlss")]
pub use imp::Dlss;
#[cfg(not(feature = "dlss"))]
pub use stub::Dlss;

#[cfg(not(feature = "dlss"))]
mod stub {
    pub struct Dlss;
    impl Dlss {
        pub fn new(_gpu: &crate::Gpu) -> Result<Dlss, String> { Err("this engine build has no DLSS (built without the NGX SDK)".into()) }
        pub fn render_size(&mut self, _mode: super::Mode, out: (u32, u32), _rr: bool) -> (u32, u32) { out }
        pub fn rr_available(&self) -> bool { false }
        pub fn evaluate(&mut self, _gpu: &crate::Gpu, _mode: super::Mode, _i: &super::Inputs) -> Result<(), String> { Err("no DLSS".into()) }
    }
}

#[cfg(feature = "dlss")]
mod imp {
    use super::{ngx, Inputs, Mode};
    use std::ffi::{c_void, CString};
    use windows::core::Interface;
    use windows::Win32::Graphics::Direct3D12::*;
    use windows::Win32::System::Threading::{CreateEventW, WaitForSingleObject, INFINITE};

    macro_rules! c { ($s:expr) => { concat!($s, "\0").as_ptr() as *const std::ffi::c_char } }

    /// Allocators in the ring: one recording while the GPU may still run the others.
    const RING: usize = 3;

    pub struct Dlss {
        device: ID3D12Device,
        queue: ID3D12CommandQueue,
        allocs: Vec<ID3D12CommandAllocator>,
        list: ID3D12GraphicsCommandList,
        fence: ID3D12Fence,
        fence_val: u64,
        /// The fence value each allocator was last submitted with.
        alloc_val: [u64; RING],
        slot: usize,
        params: *mut c_void,
        handle: *mut c_void,
        /// What the feature was created for: render size, output size, mode, Ray Reconstruction.
        made: Option<((u32, u32), (u32, u32), Mode, bool)>,
        /// R4-1: Ray Reconstruction can be made here (the GPU and driver offer it, nvngx_dlssd.dll is beside the engine).
        rr_ok: bool,
        /// The camera matrices NGX reads through pointers during an evaluation (kept alive here).
        mats: [[f32; 16]; 2],
        event: windows::Win32::Foundation::HANDLE,
    }
    unsafe impl Send for Dlss {}

    fn raw_device(gpu: &crate::Gpu) -> Result<ID3D12Device, String> {
        let hal = unsafe { gpu.device.as_hal::<wgpu::hal::api::Dx12>() }.ok_or("the engine device is not D3D12")?;
        Ok(hal.raw_device().clone())
    }
    fn raw_queue(gpu: &crate::Gpu) -> Result<ID3D12CommandQueue, String> {
        let hal = unsafe { gpu.queue.as_hal::<wgpu::hal::api::Dx12>() }.ok_or("the engine queue is not D3D12")?;
        Ok(hal.as_raw().clone())
    }
    fn raw_tex(t: &wgpu::Texture) -> Result<*mut c_void, String> {
        let hal = unsafe { t.as_hal::<wgpu::hal::api::Dx12>() }.ok_or("a texture is not D3D12")?;
        Ok(unsafe { hal.raw_resource() }.as_raw())
    }
    unsafe extern "C" fn log(msg: *const std::ffi::c_char, _level: u32, _feature: u32) {
        if msg.is_null() { return; }
        let s = unsafe { std::ffi::CStr::from_ptr(msg) }.to_string_lossy();
        let s = s.trim_end();
        // NGX probes for its core beside the exe (`_nvngx.dll`, `nvngx.dll`) and for every feature's model in the OTA cache
        // before it falls back to the driver's — "errors" on every start that mean nothing; our own failures are logged by
        // the caller. ARTLUX_NGX_LOG=1 shows NGX's lines.
        static ON: std::sync::OnceLock<bool> = std::sync::OnceLock::new();
        if *ON.get_or_init(|| std::env::var("ARTLUX_NGX_LOG").as_deref() == Ok("1")) { eprintln!("artlux-engine: ngx: {s}"); }
    }

    impl Dlss {
        pub fn new(gpu: &crate::Gpu) -> Result<Dlss, String> {
            let device = raw_device(gpu)?;
            let queue = raw_queue(gpu)?;
            // nvngx_dlss.dll beside the engine (the build copies it there), and NGX's own data next to it.
            let dir = std::env::current_exe().ok().and_then(|e| e.parent().map(|d| d.to_path_buf())).ok_or("no engine directory")?;
            if !dir.join("nvngx_dlss.dll").exists() { return Err(format!("no nvngx_dlss.dll beside the engine ({})", dir.display())); }
            let wide = |s: &std::path::Path| s.as_os_str().to_string_lossy().encode_utf16().chain(std::iter::once(0)).collect::<Vec<u16>>();
            let dirw = wide(&dir);
            let data = std::env::temp_dir().join("artlux-ngx");
            let _ = std::fs::create_dir_all(&data);
            let dataw = wide(&data);
            let paths = [dirw.as_ptr()];
            let info = ngx::FeatureCommonInfo { paths: ngx::PathListInfo { path: paths.as_ptr(), length: 1 }, internal: std::ptr::null_mut(),
                logging: ngx::LoggingInfo { callback: Some(log), min_level: 1, disable_other_sinks: true } };
            let project = CString::new("7c1d5b8e-3a4f-4e2b-9d61-a7f0c2e4b913").unwrap();
            let version = CString::new(env!("CARGO_PKG_VERSION")).unwrap();
            let r = unsafe { ngx::NVSDK_NGX_D3D12_Init_with_ProjectID(project.as_ptr(), ngx::ENGINE_CUSTOM, version.as_ptr(), dataw.as_ptr(), device.as_raw(), &info, ngx::VERSION_API) };
            if ngx::failed(r) { return Err(format!("NGX init failed ({r:#x})")); }
            let mut params = std::ptr::null_mut();
            let r = unsafe { ngx::NVSDK_NGX_D3D12_GetCapabilityParameters(&mut params) };
            if ngx::failed(r) || params.is_null() { unsafe { ngx::NVSDK_NGX_D3D12_Shutdown1(device.as_raw()); } return Err(format!("NGX capability parameters ({r:#x})")); }
            let (mut avail, mut needs_driver) = (0i32, 0i32);
            unsafe {
                ngx::NVSDK_NGX_Parameter_GetI(params, c!("SuperSampling.Available"), &mut avail);
                ngx::NVSDK_NGX_Parameter_GetI(params, c!("SuperSampling.NeedsUpdatedDriver"), &mut needs_driver);
            }
            // R4-1: Ray Reconstruction — its own model DLL beside the engine and the driver's say-so.
            let mut rr_avail = 0i32;
            unsafe { ngx::NVSDK_NGX_Parameter_GetI(params, c!("SuperSamplingDenoising.Available"), &mut rr_avail); }
            let rr_ok = rr_avail != 0 && dir.join("nvngx_dlssd.dll").exists();
            if !rr_ok { eprintln!("artlux-engine: DLSS Ray Reconstruction unavailable ({}) — DLSS without it", if rr_avail == 0 { "the driver does not offer it" } else { "no nvngx_dlssd.dll beside the engine" }); }
            if avail == 0 {
                unsafe { ngx::NVSDK_NGX_D3D12_DestroyParameters(params); ngx::NVSDK_NGX_D3D12_Shutdown1(device.as_raw()); }
                return Err(if needs_driver != 0 { "DLSS needs a newer NVIDIA driver".into() } else { "DLSS is not available on this GPU".into() });
            }
            let allocs: Vec<ID3D12CommandAllocator> = (0..RING).map(|_| unsafe { device.CreateCommandAllocator(D3D12_COMMAND_LIST_TYPE_DIRECT) }).collect::<Result<_, _>>().map_err(|e| format!("command allocator: {e}"))?;
            let list: ID3D12GraphicsCommandList = unsafe { device.CreateCommandList(0, D3D12_COMMAND_LIST_TYPE_DIRECT, &allocs[0], None) }.map_err(|e| format!("command list: {e}"))?;
            unsafe { list.Close() }.map_err(|e| format!("close: {e}"))?;
            let fence: ID3D12Fence = unsafe { device.CreateFence(0, D3D12_FENCE_FLAG_NONE) }.map_err(|e| format!("fence: {e}"))?;
            let event = unsafe { CreateEventW(None, false, false, None) }.map_err(|e| format!("event: {e}"))?;
            Ok(Dlss { device, queue, allocs, list, fence, fence_val: 0, alloc_val: [0; RING], slot: 0, params, handle: std::ptr::null_mut(), made: None, rr_ok, mats: [[0.0; 16]; 2], event })
        }

        pub fn rr_available(&self) -> bool { self.rr_ok }
        /// The render size DLSS (`rr`: Ray Reconstruction) wants for `mode` at output `out` (DLAA: the output itself).
        pub fn render_size(&mut self, mode: Mode, out: (u32, u32), rr: bool) -> (u32, u32) {
            if mode == Mode::Dlaa { return out; }
            let mut cb = std::ptr::null_mut();
            let name = if rr && self.rr_ok { c!("DLSSDOptimalSettingsCallback") } else { c!("DLSSOptimalSettingsCallback") };
            unsafe { ngx::NVSDK_NGX_Parameter_GetVoidPointer(self.params, name, &mut cb); }
            if cb.is_null() { return out; }
            unsafe {
                ngx::NVSDK_NGX_Parameter_SetUI(self.params, c!("Width"), out.0);
                ngx::NVSDK_NGX_Parameter_SetUI(self.params, c!("Height"), out.1);
                ngx::NVSDK_NGX_Parameter_SetI(self.params, c!("PerfQualityValue"), mode.perf_quality());
                ngx::NVSDK_NGX_Parameter_SetI(self.params, c!("RTXValue"), 0);
                let f: unsafe extern "C" fn(*mut c_void) -> ngx::Result = std::mem::transmute(cb);
                if ngx::failed(f(self.params)) { return out; }
                let (mut w, mut h) = (0u32, 0u32);
                ngx::NVSDK_NGX_Parameter_GetUI(self.params, c!("OutWidth"), &mut w);
                ngx::NVSDK_NGX_Parameter_GetUI(self.params, c!("OutHeight"), &mut h);
                if w == 0 || h == 0 { out } else { (w, h) }
            }
        }

        /// The next allocator, once the GPU is done with what it last held; the list reset onto it.
        fn begin(&mut self) -> Result<(), String> {
            self.slot = (self.slot + 1) % RING;
            let want = self.alloc_val[self.slot];
            unsafe {
                if self.fence.GetCompletedValue() < want {
                    self.fence.SetEventOnCompletion(want, self.event).map_err(|e| e.to_string())?;
                    WaitForSingleObject(self.event, INFINITE);
                }
                self.allocs[self.slot].Reset().map_err(|e| format!("allocator reset: {e}"))?;
                self.list.Reset(&self.allocs[self.slot], None).map_err(|e| format!("list reset: {e}"))?;
            }
            Ok(())
        }
        /// Close, execute on the engine's queue, signal.
        fn submit(&mut self) -> Result<(), String> {
            unsafe {
                self.list.Close().map_err(|e| format!("close: {e}"))?;
                let l: ID3D12CommandList = self.list.cast().map_err(|e| e.to_string())?;
                self.queue.ExecuteCommandLists(&[Some(l)]);
                self.fence_val += 1;
                self.queue.Signal(&self.fence, self.fence_val).map_err(|e| format!("signal: {e}"))?;
            }
            self.alloc_val[self.slot] = self.fence_val;
            Ok(())
        }

        fn create(&mut self, mode: Mode, render: (u32, u32), out: (u32, u32), rr: bool) -> Result<(), String> {
            if !self.handle.is_null() {
                // The old feature may still be in flight: wait for everything submitted so far.
                unsafe {
                    if self.fence.GetCompletedValue() < self.fence_val {
                        self.fence.SetEventOnCompletion(self.fence_val, self.event).map_err(|e| e.to_string())?;
                        WaitForSingleObject(self.event, INFINITE);
                    }
                    ngx::NVSDK_NGX_D3D12_ReleaseFeature(self.handle);
                }
                self.handle = std::ptr::null_mut();
            }
            let p = self.params;
            unsafe {
                ngx::NVSDK_NGX_Parameter_SetUI(p, c!("CreationNodeMask"), 1);
                ngx::NVSDK_NGX_Parameter_SetUI(p, c!("VisibilityNodeMask"), 1);
                ngx::NVSDK_NGX_Parameter_SetUI(p, c!("Width"), render.0);
                ngx::NVSDK_NGX_Parameter_SetUI(p, c!("Height"), render.1);
                ngx::NVSDK_NGX_Parameter_SetUI(p, c!("OutWidth"), out.0);
                ngx::NVSDK_NGX_Parameter_SetUI(p, c!("OutHeight"), out.1);
                ngx::NVSDK_NGX_Parameter_SetI(p, c!("PerfQualityValue"), mode.perf_quality());
                // HDR linear colour; vectors at the render size (unjittered, motion.rs); depth not inverted; no exposure
                // texture — DLSS's auto exposure.
                // (Ray Reconstruction has no exposure: the guide, 3.7.)
                ngx::NVSDK_NGX_Parameter_SetI(p, c!("DLSS.Feature.Create.Flags"), ngx::FLAG_HDR | ngx::FLAG_MV_LOW_RES | if rr { 0 } else { ngx::FLAG_AUTO_EXPOSURE });
                ngx::NVSDK_NGX_Parameter_SetI(p, c!("DLSS.Enable.Output.Subrects"), 0);
                // DLSS 4.5's transformer presets.
                ngx::NVSDK_NGX_Parameter_SetUI(p, c!("DLSS.Hint.Render.Preset.DLAA"), 11);
                ngx::NVSDK_NGX_Parameter_SetUI(p, c!("DLSS.Hint.Render.Preset.Quality"), 11);
                ngx::NVSDK_NGX_Parameter_SetUI(p, c!("DLSS.Hint.Render.Preset.Balanced"), 11);
                ngx::NVSDK_NGX_Parameter_SetUI(p, c!("DLSS.Hint.Render.Preset.Performance"), 13);
                ngx::NVSDK_NGX_Parameter_SetUI(p, c!("DLSS.Hint.Render.Preset.UltraPerformance"), 12);
                if rr {
                    // R4-1: the unified denoiser; roughness in the normals' alpha (GB1); the hardware depth (D32, 0 near).
                    ngx::NVSDK_NGX_Parameter_SetI(p, c!("DLSS.Denoise.Mode"), 1);
                    ngx::NVSDK_NGX_Parameter_SetUI(p, c!("DLSS.Roughness.Mode"), 1);
                    ngx::NVSDK_NGX_Parameter_SetUI(p, c!("DLSS.Use.HW.Depth"), 1);
                    // The default preset (the guide recommends it: F, "RR2", in this SDK).
                    for k in [c!("RayReconstruction.Hint.Render.Preset.DLAA"), c!("RayReconstruction.Hint.Render.Preset.Quality"), c!("RayReconstruction.Hint.Render.Preset.Balanced"),
                        c!("RayReconstruction.Hint.Render.Preset.Performance"), c!("RayReconstruction.Hint.Render.Preset.UltraPerformance")] { ngx::NVSDK_NGX_Parameter_SetUI(p, k, 0); }
                } else {
                    // The parameter block is shared: a Super Resolution made after a Ray Reconstruction must not denoise.
                    ngx::NVSDK_NGX_Parameter_SetI(p, c!("DLSS.Denoise.Mode"), 0);
                }
            }
            self.begin()?;
            let mut h = std::ptr::null_mut();
            let feature = if rr { ngx::FEATURE_RAY_RECONSTRUCTION } else { ngx::FEATURE_SUPER_SAMPLING };
            let r = unsafe { ngx::NVSDK_NGX_D3D12_CreateFeature(self.list.as_raw(), feature, p, &mut h) };
            self.submit()?;
            if ngx::failed(r) || h.is_null() { return Err(format!("DLSS {}feature creation failed ({r:#x})", if rr { "Ray Reconstruction " } else { "" })); }
            self.handle = h;
            self.made = Some((render, out, mode, rr));
            if rr { eprintln!("artlux-engine: DLSS Ray Reconstruction {}: {}×{} → {}×{}", mode.name(), render.0, render.1, out.0, out.1); }
            else { eprintln!("artlux-engine: DLSS {} (preset {}): {}×{} → {}×{}", mode.name(), match mode { Mode::Performance => "M", Mode::Ultra => "L", _ => "K" }, render.0, render.1, out.0, out.1); }
            Ok(())
        }

        /// This frame's DLSS, on our own list between the scene's submission and the post chain's.
        fn jitter_sign() -> f32 {
            static S: std::sync::OnceLock<f32> = std::sync::OnceLock::new();
            *S.get_or_init(|| if std::env::var("ARTLUX_VIEW3D_DLSS_JSIGN").as_deref() == Ok("-1") { -1.0 } else { 1.0 })
        }
        pub fn evaluate(&mut self, _gpu: &crate::Gpu, mode: Mode, i: &Inputs) -> Result<(), String> {
            let rr = i.rr.is_some() && self.rr_ok;
            if self.made != Some((i.render, i.out, mode, rr)) { self.create(mode, i.render, i.out, rr)?; }
            let p = self.params;
            if let Some(g) = i.rr.as_ref().filter(|_| rr) {
                self.mats = [g.world_to_view, g.view_to_clip];
                let nul = std::ptr::null_mut();
                unsafe {
                    ngx::NVSDK_NGX_Parameter_SetD3d12Resource(p, c!("DLSS.Input.DiffuseAlbedo"), raw_tex(g.diffuse)?);
                    ngx::NVSDK_NGX_Parameter_SetD3d12Resource(p, c!("DLSS.Input.SpecularAlbedo"), raw_tex(g.specular)?);
                    ngx::NVSDK_NGX_Parameter_SetD3d12Resource(p, c!("GBuffer.Normals"), raw_tex(g.normals)?);
                    ngx::NVSDK_NGX_Parameter_SetD3d12Resource(p, c!("GBuffer.Roughness"), raw_tex(g.normals)?);
                    ngx::NVSDK_NGX_Parameter_SetD3d12Resource(p, c!("DLSS.TransparencyLayer"), match g.layer { Some(t) => raw_tex(t)?, None => nul });
                    // R4-4 (nvsdk_ngx_defs_dlssd.h NVSDK_NGX_Parameter_DLSSD_SpecularHitDistance; the RR guide 4.1.9: with the
                    // world→view and view→clip matrices, in place of specular motion vectors).
                    ngx::NVSDK_NGX_Parameter_SetD3d12Resource(p, c!("DLSSD.SpecularHitDistance"), match g.spec_hit { Some(t) => raw_tex(t)?, None => nul });
                    ngx::NVSDK_NGX_Parameter_SetVoidPointer(p, c!("WorldToViewMatrix"), self.mats[0].as_mut_ptr() as *mut c_void);
                    ngx::NVSDK_NGX_Parameter_SetVoidPointer(p, c!("ViewToClipMatrix"), self.mats[1].as_mut_ptr() as *mut c_void);
                }
            }
            unsafe {
                ngx::NVSDK_NGX_Parameter_SetD3d12Resource(p, c!("Color"), raw_tex(i.color)?);
                ngx::NVSDK_NGX_Parameter_SetD3d12Resource(p, c!("Output"), raw_tex(i.output)?);
                ngx::NVSDK_NGX_Parameter_SetD3d12Resource(p, c!("Depth"), raw_tex(i.depth)?);
                ngx::NVSDK_NGX_Parameter_SetD3d12Resource(p, c!("MotionVectors"), raw_tex(i.motion)?);
                // The camera's jitter in render pixels (motion.rs `jittered`: the picture moves by +j, y down). The sign
                // NGX wants is judged on the picture: ARTLUX_VIEW3D_DLSS_JSIGN=-1 flips it (test:engine-dlss compares).
                let js = Self::jitter_sign();
                ngx::NVSDK_NGX_Parameter_SetF(p, c!("Jitter.Offset.X"), js * i.jitter[0]);
                ngx::NVSDK_NGX_Parameter_SetF(p, c!("Jitter.Offset.Y"), js * i.jitter[1]);
                ngx::NVSDK_NGX_Parameter_SetF(p, c!("Sharpness"), 0.0);
                ngx::NVSDK_NGX_Parameter_SetI(p, c!("Reset"), i.reset as i32);
                ngx::NVSDK_NGX_Parameter_SetF(p, c!("MV.Scale.X"), 1.0);
                ngx::NVSDK_NGX_Parameter_SetF(p, c!("MV.Scale.Y"), 1.0);
                ngx::NVSDK_NGX_Parameter_SetUI(p, c!("DLSS.Render.Subrect.Dimensions.Width"), i.render.0);
                ngx::NVSDK_NGX_Parameter_SetUI(p, c!("DLSS.Render.Subrect.Dimensions.Height"), i.render.1);
                ngx::NVSDK_NGX_Parameter_SetF(p, c!("FrameTimeDeltaInMsec"), i.frame_ms);
                ngx::NVSDK_NGX_Parameter_SetF(p, c!("DLSS.Pre.Exposure"), 1.0);
                ngx::NVSDK_NGX_Parameter_SetF(p, c!("DLSS.Exposure.Scale"), 1.0);
            }
            self.begin()?;
            let r = unsafe { ngx::NVSDK_NGX_D3D12_EvaluateFeature_C(self.list.as_raw(), self.handle, p, std::ptr::null()) };
            self.submit()?;
            if ngx::failed(r) { return Err(format!("DLSS evaluation failed ({r:#x})")); }
            Ok(())
        }
    }

    impl Drop for Dlss {
        fn drop(&mut self) {
            unsafe {
                if self.fence.GetCompletedValue() < self.fence_val && self.fence.SetEventOnCompletion(self.fence_val, self.event).is_ok() { WaitForSingleObject(self.event, INFINITE); }
                if !self.handle.is_null() { ngx::NVSDK_NGX_D3D12_ReleaseFeature(self.handle); }
                ngx::NVSDK_NGX_D3D12_DestroyParameters(self.params);
                ngx::NVSDK_NGX_D3D12_Shutdown1(self.device.as_raw());
                let _ = windows::Win32::Foundation::CloseHandle(self.event);
            }
        }
    }
}

#[cfg(test)]
mod tests {
    use super::Mode;
    /// R4-5: 'auto' is DLAA up to 2560 × 1440 of output and Quality past it; a named mode is itself.
    #[test]
    fn auto_is_dlaa_to_1440p_then_quality() {
        assert_eq!(Mode::resolve("auto", (1920, 1080)), Some(Mode::Dlaa));
        assert_eq!(Mode::resolve("auto", (2560, 1440)), Some(Mode::Dlaa));
        assert_eq!(Mode::resolve("auto", (3840, 2018)), Some(Mode::Quality));
        assert_eq!(Mode::resolve("auto", (3840, 2160)), Some(Mode::Quality));
        assert_eq!(Mode::resolve("dlaa", (3840, 2160)), Some(Mode::Dlaa));
        assert_eq!(Mode::resolve("performance", (1920, 1080)), Some(Mode::Performance));
        assert_eq!(Mode::resolve("off", (3840, 2160)), None);
    }
}
