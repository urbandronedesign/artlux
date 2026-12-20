// ai-farm — the plugin's own types. Nothing here is persisted in a project: the machine list is
// PER MACHINE (userData), on purpose — a project copied to another venue must not carry an operator's
// consent to send media to some LAN address it has never seen. Pure types: imported by main, the
// renderer and the test alike.

/** One ComfyUI process on a farm machine. ComfyQ runs one per served workflow ("lane"). */
export interface FarmLane {
  /** The workflow this lane serves. '*' = a bare ComfyUI added by address, which serves whatever we send. */
  workflowId: string;
  /** The ComfyUI HTTP/WS port of this lane. */
  port: number;
  /** ComfyQ says the lane is running a job. Ours or someone else's — see dispatcher pick rules. */
  busy: boolean;
}

/**
 * Consent, not reachability. A DISCOVERED machine starts 'pending' and receives nothing until the
 * operator accepts it; a machine the operator typed in is 'accepted' by that act. 'excluded' is a
 * standing "never this one" that survives rediscovery (a student's laptop running ComfyQ, say).
 */
export type FarmConsent = 'pending' | 'accepted' | 'excluded';

export interface FarmMachine {
  /** ComfyQ's instance id when it has one, else `host:port` for an address the operator typed. */
  id: string;
  name: string;
  hostname: string;
  /** The address we talk to (the beacon's sender, or the typed host). Shown to the operator, always. */
  address: string;
  /** ComfyQ's own HTTP port (serves /federation/self); for a bare ComfyUI, the ComfyUI port. */
  apiPort: number;
  source: 'beacon' | 'manual';
  consent: FarmConsent;
  /** Seen (beacon or probe) in the last GONE_MS. */
  online: boolean;
  lastSeen: number;
  lanes: FarmLane[];
  /** ComfyQ reserved behind an access password — someone has booked it. Treated as busy. */
  accessLocked: boolean;
  gpu?: string;
  vramGb?: number;
  /** Our jobs currently on this machine. */
  inflight: number;
}

/** A ComfyQ-shaped `exposedParameters` entry (workflows/<id>/<id>.meta.json). */
export interface WorkflowParam {
  key: string;
  nodeId: string;
  field: string;
  /** ComfyQ: image|mask|video|audio|model3d (uploads) · text|textarea|select · number · checkbox. ArtLux adds 'seed'. */
  type: string;
  label?: string;
  default?: unknown;
  required?: boolean;
}

export interface WorkflowMeta {
  schemaVersion?: number;
  id: string;
  name?: string;
  title?: string;
  workflowFile?: string;
  exposedParameters: WorkflowParam[];
  /** Terms/licence URL of the model(s) — copied into every provenance sidecar. */
  license?: string;
  licence?: string;
  /**
   * ArtLux's only extension of ComfyQ's meta (ComfyQ ignores unknown keys): which node ids' files to
   * collect. Absent → every non-input, non-temp file the run produced, the way ComfyQ collects.
   */
  artlux?: { outputs?: string[] };
}

export interface WorkflowPack {
  id: string;
  dir: string;
  meta: WorkflowMeta;
  /** Absolute path of the API-format graph. */
  apiPath: string;
  /** sha256 of the api.json bytes — the provenance names the exact graph that ran. */
  apiSha256: string;
}

export type JobState = 'queued' | 'uploading' | 'running' | 'fetching' | 'done' | 'failed' | 'cancelled';

export interface FarmJob {
  id: string;
  workflowId: string;
  state: JobState;
  /** 0..1 from ComfyUI's `progress` messages (per sampler node, so it can restart per node). */
  progress: number;
  machineId: string | null;
  attempts: number;
  createdAt: number;
  finishedAt?: number;
  outputs: string[];
  error?: string;
  /** Batch it was submitted with (one per submitBatch call). */
  batchId: string;
}

export interface SubmitRequest {
  workflowId: string;
  /** Param key (meta `key`) → value. A seed left undefined or -1 is drawn and recorded. */
  params?: Record<string, unknown>;
  /** Param key → absolute local path of the file to upload into that input. */
  inputFiles?: Record<string, string>;
  /** Destination folder. Default: <project>/assets/generated. */
  dest?: string;
}

export type SubmitResult = { ok: true; jobIds: string[] } | { ok: false; reason: string };

/** What ArtLux persists per machine (userData/ai-farm.json). */
export interface FarmPrefs {
  /** `host:port` entries the operator typed. */
  manual: string[];
  accepted: string[];
  excluded: string[];
  /** Extra folders scanned for workflows/<id>/ packs. */
  workflowDirs: string[];
}
