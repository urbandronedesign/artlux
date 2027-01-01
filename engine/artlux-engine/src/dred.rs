//! WHEN THE GPU FAULTS, SAY WHAT FAULTED (D3D12 DRED — Device Removed Extended Data).
//!
//! 2026-12-21, rc.5: switching 3D → VP with Rendered on froze the owner's whole screen for ~10 s and came back. The
//! Windows System log had it: nvlddmkm 13 ×510 "Graphics SM Warp Exception … MMU Fault", then 153 (the driver reset —
//! a TDR). An MMU fault is a shader or a copy touching GPU memory it does not own. The same signature had happened at
//! 12:47 that day as a test instance quit. Afterwards the engine's D3D11 sharing device reported 0x887A0005 (removed);
//! the editor logged no lost device. ~480 context switches and ~2,000 preview-ring create/drop cycles in a loop did NOT
//! reproduce it, and the engine had NO way to say what it was doing when it happened: no device-lost handling at all.
//!
//! DRED is that way. Turned on BEFORE the device is made (`enable`), the D3D12 runtime keeps, at small cost:
//!   - AUTO-BREADCRUMBS: per command list, every operation recorded (draw, dispatch, copy, BLAS/TLAS build, barrier…)
//!     and how far the GPU got through them — so the op in flight at the fault is known, with the list's name (wgpu
//!     names it after the encoder's label) and the nearest debug group (`BeginEvent`, wgpu's push_debug_group);
//!   - PAGE-FAULT reporting: the faulting GPU virtual address and the allocations at it, LIVE or RECENTLY FREED — a
//!     recently-freed one is a use-after-free, the classic cause of exactly this MMU fault; wgpu names resources after
//!     their labels, so the report names the engine's own buffer/texture.
//! `watch` checks the device once a second (GetDeviceRemovedReason — a cheap call on a thread-safe device) and, the
//! first time it is removed, writes the report to stderr → main's machine log (cat "engine", "artlux-engine: GPU
//! LOST: …"). The REASON says guilty or not: DEVICE_HUNG / page fault = this process's work faulted; DEVICE_RESET =
//! another process's (Chromium's) work reset the adapter and the engine is an innocent bystander.
//!
//! `ARTLUX_ENGINE_DRED=0` turns it off (A/B; DRED costs a little CPU per command and a breadcrumb write per op).
use ::windows::core::{Interface, PCWSTR};
use ::windows::Win32::Graphics::Direct3D12::*;

pub fn wanted() -> bool { std::env::var("ARTLUX_ENGINE_DRED").map_or(true, |v| v != "0") }

/// Turn DRED on for every D3D12 device this process makes from now on. Before `request_device`; a refusal (an old
/// runtime) is said and ignored — the engine runs as before, only without the report.
pub fn enable() -> bool {
    if !wanted() { return false; }
    unsafe {
        let mut s: Option<ID3D12DeviceRemovedExtendedDataSettings> = None;
        if let Err(e) = D3D12GetDebugInterface(&mut s) {
            eprintln!("artlux-engine: GPU fault report (DRED) unavailable: {e}");
            return false;
        }
        let Some(s) = s else { return false };
        s.SetAutoBreadcrumbsEnablement(D3D12_DRED_ENABLEMENT_FORCED_ON);
        s.SetPageFaultEnablement(D3D12_DRED_ENABLEMENT_FORCED_ON);
        // DRED 1.2: the debug-group strings beside the breadcrumbs (which pass the op belonged to).
        if let Ok(s1) = s.cast::<ID3D12DeviceRemovedExtendedDataSettings1>() { s1.SetBreadcrumbContextEnablement(D3D12_DRED_ENABLEMENT_FORCED_ON); }
    }
    true
}

/// The engine's device, shared by the watcher thread and wgpu's device-lost callback. A COM pointer is not Send in
/// `windows`; the D3D12 device is free-threaded, so it crosses threads.
pub struct Lost(ID3D12Device);
unsafe impl Send for Lost {}
unsafe impl Sync for Lost {}
static REPORTED: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
/// The report is on stderr, whole: the engine may end itself now (`written`).
static WRITTEN: std::sync::atomic::AtomicBool = std::sync::atomic::AtomicBool::new(false);
/// Wait (at most a second) for a report the other thread is still writing: `now` returns at once to the later of the two.
pub fn written() {
    let t = std::time::Instant::now();
    while REPORTED.load(std::sync::atomic::Ordering::SeqCst) && !WRITTEN.load(std::sync::atomic::Ordering::SeqCst) && t.elapsed().as_millis() < 1000 { std::thread::sleep(std::time::Duration::from_millis(5)); }
}
impl Lost {
    /// Write the report now, if the device is removed and it has not been written yet. Called from wgpu's device-lost
    /// callback (synchronously — a lost device can take the engine down before the watcher's next look: measured with
    /// ARTLUX_ENGINE_DRED_TEST, main restarted the engine within the second) and from the watcher.
    pub fn now(&self) {
        let Err(e) = (unsafe { self.0.GetDeviceRemovedReason() }) else { return };
        if REPORTED.swap(true, std::sync::atomic::Ordering::SeqCst) { return; }
        eprintln!("artlux-engine: GPU LOST: {}", report(&self.0, e.code().0));
        WRITTEN.store(true, std::sync::atomic::Ordering::SeqCst);
    }
}

/// Watch the engine's device: the first time it is removed, write `report` once. The returned handle lets wgpu's
/// device-lost callback write it at once.
pub fn watch(device: ID3D12Device) -> std::sync::Arc<Lost> {
    let lost = std::sync::Arc::new(Lost(device));
    let d = lost.clone();
    let _ = std::thread::Builder::new().name("gpu-watch".into()).spawn(move || {
        // ARTLUX_ENGINE_DRED_TEST=<s>: remove the engine's OWN device after s seconds (ID3D12Device5::RemoveDevice — this
        // process only, no TDR, the screen untouched), to prove the report reaches the log. Tests only.
        let test = std::env::var("ARTLUX_ENGINE_DRED_TEST").ok().and_then(|v| v.parse::<u64>().ok());
        let started = std::time::Instant::now();
        let mut removed = false;
        loop {
            std::thread::sleep(std::time::Duration::from_millis(250));
            if !removed && test.is_some_and(|s| started.elapsed().as_secs() >= s) {
                removed = true;
                if let Ok(d5) = d.0.cast::<ID3D12Device5>() { eprintln!("artlux-engine: ARTLUX_ENGINE_DRED_TEST — removing the engine's device"); unsafe { d5.RemoveDevice() }; }
            }
            d.now();
            // wgpu says so itself on its next submit — but an engine showing a still may not submit for long.
            if REPORTED.load(std::sync::atomic::Ordering::SeqCst) { crate::end_lost(); }
        }
    });
    lost
}

/// The removal reason's name, and whether it says THIS process's work faulted.
fn reason(hr: i32) -> &'static str {
    match hr as u32 {
        0x887A_0006 => "DXGI_ERROR_DEVICE_HUNG (this process's GPU work hung or faulted)",
        0x887A_0007 => "DXGI_ERROR_DEVICE_RESET (ANOTHER process's GPU work reset the adapter — the engine is a bystander)",
        0x887A_0005 => "DXGI_ERROR_DEVICE_REMOVED",
        0x887A_0020 => "DXGI_ERROR_DRIVER_INTERNAL_ERROR",
        0x887A_002B => "DXGI_ERROR_INVALID_CALL",
        0x8007_000E => "E_OUTOFMEMORY",
        _ => "unknown",
    }
}

fn op_name(op: D3D12_AUTO_BREADCRUMB_OP) -> String {
    let n = match op.0 {
        0 => "SetMarker", 1 => "BeginEvent", 2 => "EndEvent", 3 => "DrawInstanced", 4 => "DrawIndexedInstanced",
        5 => "ExecuteIndirect", 6 => "Dispatch", 7 => "CopyBufferRegion", 8 => "CopyTextureRegion", 9 => "CopyResource",
        10 => "CopyTiles", 11 => "ResolveSubresource", 12 => "ClearRenderTargetView", 13 => "ClearUnorderedAccessView",
        14 => "ClearDepthStencilView", 15 => "ResourceBarrier", 16 => "ExecuteBundle", 17 => "Present",
        18 => "ResolveQueryData", 19 => "BeginSubmission", 20 => "EndSubmission", 26 => "WriteBufferImmediate",
        31 => "BuildRaytracingAccelerationStructure", 32 => "EmitRaytracingAccelerationStructurePostbuildInfo",
        33 => "CopyRaytracingAccelerationStructure", 34 => "DispatchRays", 35 => "InitializeMetaCommand",
        36 => "ExecuteMetaCommand", 39 => "SetPipelineState1", 40 => "InitializeExtensionCommand",
        41 => "ExecuteExtensionCommand", 42 => "DispatchMesh", 45 => "Barrier", 46 => "BeginCommandList",
        _ => return format!("op {}", op.0),
    };
    n.to_string()
}

fn alloc_type(t: D3D12_DRED_ALLOCATION_TYPE) -> String {
    let n = match t.0 {
        19 => "command queue", 20 => "command allocator", 21 => "pipeline", 22 => "command list", 23 => "fence",
        24 => "descriptor heap", 25 => "heap", 27 => "query heap", 28 => "command signature", 34 => "resource",
        42 => "state object", _ => return format!("type {}", t.0),
    };
    n.to_string()
}

unsafe fn wide(p: PCWSTR) -> String { if p.is_null() { String::new() } else { unsafe { p.to_string().unwrap_or_default() } } }

/// One line (long): the reason, every command list the GPU had not finished with its op in flight, and the page fault.
fn report(device: &ID3D12Device, hr: i32) -> String {
    let mut out = format!("removed, reason 0x{:08X} {}", hr as u32, reason(hr));
    if !wanted() { out.push_str(" — no fault report (ARTLUX_ENGINE_DRED=0)"); return out; }
    let Ok(dred) = device.cast::<ID3D12DeviceRemovedExtendedData1>() else { out.push_str(" — no fault report (DRED not on this runtime)"); return out; };
    unsafe {
        match dred.GetAutoBreadcrumbsOutput1() {
            Ok(b) => {
                let mut node = b.pHeadAutoBreadcrumbNode;
                let (mut lists, mut unfinished) = (0, 0);
                while !node.is_null() && lists < 4096 {
                    let n = &*node;
                    lists += 1;
                    let count = n.BreadcrumbCount;
                    let done = if n.pLastBreadcrumbValue.is_null() { 0 } else { *n.pLastBreadcrumbValue };
                    // A list the GPU had started and not finished: the op at `done` was in flight.
                    if done < count && unfinished < 6 {
                        unfinished += 1;
                        let ops = std::slice::from_raw_parts(n.pCommandHistory, count as usize);
                        let at = done as usize;
                        // The nearest debug-group string at or before the op in flight (DRED 1.2 contexts).
                        let mut ctx = String::new();
                        if !n.pBreadcrumbContexts.is_null() {
                            let cs = std::slice::from_raw_parts(n.pBreadcrumbContexts, n.BreadcrumbContextsCount as usize);
                            if let Some(c) = cs.iter().filter(|c| c.BreadcrumbIndex as usize <= at).max_by_key(|c| c.BreadcrumbIndex) { ctx = wide(c.pContextString); }
                        }
                        let near: Vec<String> = ops[at.saturating_sub(3)..(at + 2).min(ops.len())].iter().map(|o| op_name(*o)).collect();
                        out.push_str(&format!("; IN FLIGHT: list \"{}\" on queue \"{}\" — op {}/{} {}{} (ops around it: {})",
                            wide(n.pCommandListDebugNameW), wide(n.pCommandQueueDebugNameW), done, count,
                            ops.get(at).map_or("?".into(), |o| op_name(*o)), if ctx.is_empty() { String::new() } else { format!(" in \"{ctx}\"") }, near.join(" → ")));
                    }
                    node = n.pNext;
                }
                out.push_str(&format!("; {lists} command list(s) in the breadcrumbs, {unfinished} unfinished"));
            }
            Err(e) => out.push_str(&format!("; breadcrumbs unavailable ({e})")),
        }
        match dred.GetPageFaultAllocationOutput1() {
            Ok(p) if p.PageFaultVA != 0 => {
                out.push_str(&format!("; PAGE FAULT at GPU VA 0x{:X}", p.PageFaultVA));
                for (head, what) in [(p.pHeadExistingAllocationNode, "live"), (p.pHeadRecentFreedAllocationNode, "RECENTLY FREED")] {
                    let mut names = Vec::new();
                    let mut a = head;
                    while !a.is_null() && names.len() < 12 {
                        let n = &*a;
                        names.push(format!("\"{}\" ({})", wide(n.ObjectNameW), alloc_type(n.AllocationType)));
                        a = n.pNext;
                    }
                    out.push_str(&format!("; {what} allocation(s) there: {}", if names.is_empty() { "none".into() } else { names.join(", ") }));
                }
            }
            Ok(_) => out.push_str("; no page fault recorded"),
            Err(e) => out.push_str(&format!("; page-fault data unavailable ({e})")),
        }
    }
    out
}
