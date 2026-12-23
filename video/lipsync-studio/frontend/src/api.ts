export type Key = { f: number; v: string }
export type Viseme = { id: string; name: string; he: string; color: string }
export type Asset = { file: string; kind: 'crop' | 'png'; frame?: number; auto?: boolean; open?: number | null }
export type Adjust = { scale: number; dx: number; dy: number; rot: number }
export type Profile = { name: string; visemes: Record<string, Asset[]>; adjust: Record<string, Partial<Adjust>> }
export type Job = { id: string; kind: string; state: 'running' | 'done' | 'error'; progress: number; message: string; result: any }
export type Word = { w: string; s: number; e: number }
export type Project = {
  id: string; name: string; video: string; audio: string | null; analyzed: boolean; track_mode: string
  keyframes: Key[]; transcript: { model: string; words: Word[] } | null; settings: Record<string, number>
  meta?: { width: number; height: number; fps: number; frames: number; duration: number }
  audio_meta?: { codec: string; duration: number }; exports: { file: string; project_file: string; at: string; passed: boolean }[]
  job: Job | null
}
export type AudioInfo = { peaks: [number, number][]; speech: number[]; segments: [number, number][]; duration: number; rms: number[] }
export type Track = [number, number | null, number | null, number, number | null, string][]
export type Health = { models: boolean; gpu: string | null; whisper: boolean; visemes: Viseme[]
  engines: { id: string; name: string; available: boolean; reason?: string; note: string }[] }
export type Check = { name: string; ok: boolean; detail: string; frames?: [number, number][] }
export type Report = { frames: number; applied: number; kept: Record<string, number>; checks: Check[]; passed: boolean
  file: string; sync_after: number | null; sync_before: number | null; audio_copied: boolean | null }

async function call<T>(method: string, url: string, body?: any): Promise<T> {
  const init: RequestInit = { method }
  if (body instanceof FormData) init.body = body
  else if (body !== undefined) { init.body = JSON.stringify(body); init.headers = { 'Content-Type': 'application/json' } }
  const r = await fetch(url, init)
  if (!r.ok) {
    let msg = r.statusText
    try { msg = (await r.json()).detail ?? msg } catch { /* not json */ }
    throw new Error(msg)
  }
  return r.json()
}

const p = (id: string) => `/api/projects/${id}`
export const api = {
  health: () => call<Health>('GET', '/api/health'),
  projects: () => call<{ id: string; name: string; analyzed: boolean }[]>('GET', '/api/projects'),
  create: (fd: FormData) => call<{ id: string }>('POST', '/api/projects', fd),
  project: (id: string) => call<Project>('GET', p(id)),
  job: (id: string) => call<Job | null>('GET', `${p(id)}/job`),
  audio: (id: string) => call<AudioInfo>('GET', `${p(id)}/audio`),
  tracking: (id: string) => call<Track>('GET', `${p(id)}/tracking`),
  keyframes: (id: string, keyframes: Key[]) => call<{ keyframes: Key[] }>('PUT', `${p(id)}/keyframes`, { keyframes }),
  autoVisemes: (id: string, useTranscript: boolean) =>
    call<{ keyframes: Key[] }>('POST', `${p(id)}/visemes/auto?use_transcript=${useTranscript}`),
  settings: (id: string, s: Record<string, number>) => call<Project>('PUT', `${p(id)}/settings`, s),
  transcribe: (id: string) => call<Job>('POST', `${p(id)}/transcribe`),
  transcript: (id: string, words: Word[]) => call<{ keyframes: Key[] }>('PUT', `${p(id)}/transcript`, { words }),
  track: (id: string, body: any) => call<Job>('POST', `${p(id)}/track`, body),
  suggestions: (id: string) => call<Record<string, { f: number; open: number; width: number }[]>>('GET', `${p(id)}/suggestions`),
  profile: (id: string) => call<Profile>('GET', `${p(id)}/profile`),
  crop: (id: string, viseme: string, frame: number, replace = false) =>
    call<Profile>('POST', `${p(id)}/profile/crop`, { viseme, frame, replace }),
  upload: (id: string, viseme: string, file: File) => {
    const fd = new FormData(); fd.append('viseme', viseme); fd.append('file', file)
    return call<Profile>('POST', `${p(id)}/profile/upload`, fd)
  },
  removeAsset: (id: string, viseme: string, idx: number) => call<Profile>('DELETE', `${p(id)}/profile/${viseme}/${idx}`),
  adjust: (id: string, adjust: Profile['adjust']) => call<Profile>('PUT', `${p(id)}/profile/adjust`, adjust),
  profiles: () => call<{ id: string; name: string; shapes: string[] }[]>('GET', '/api/profiles'),
  saveProfile: (id: string, name: string) => call<{ id: string }>('POST', `${p(id)}/profile/save-as`, { name }),
  loadProfile: (id: string, pid: string) => call<Profile>('POST', `${p(id)}/profile/load`, { id: pid }),
  preview: (id: string) => call<Job>('POST', `${p(id)}/preview`),
  exportVideo: (id: string, measureSync: boolean) => call<Job>('POST', `${p(id)}/export?measure_sync=${measureSync}`),
  report: (id: string) => call<Report>('GET', `${p(id)}/report`),
  musetalk: (id: string) => call<Job>('POST', `${p(id)}/engines/musetalk`),
  evaluate: (id: string, file: File) => { const fd = new FormData(); fd.append('file', file); return call<any>('POST', `${p(id)}/engines/evaluate`, fd) },
  frameUrl: (id: string, f: number, mode: string, w: number, overlay: boolean, split: number, bust: number) =>
    `${p(id)}/frame/${f}?mode=${mode}&w=${w}&overlay=${overlay ? 1 : 0}&split=${split}&t=${bust}`,
  assetUrl: (id: string, file: string) => `${p(id)}/profile/asset/${encodeURIComponent(file)}`,
  mediaUrl: (id: string, name: string) => `${p(id)}/media/${name}`,
}
