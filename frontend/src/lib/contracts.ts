import type { Theme } from './store'

export type Key = [pid: number, created: number]
export type Workspace = 'cleanup' | 'large' | 'duplicates' | 'matrix'
export type Page<T> = {rows: T[]; total: number}
type Pagination = {offset?: number; limit?: number; query?: string}
export type ProcessRow = {id: string; key: Key; name: string; rss: number | null; depth: number}
export type Point = [number, number | null]
export type Fields = Record<string, string | number | boolean | null>
export type BlockState = {active: boolean; stopping: boolean; partial: boolean; status: string; count: number; devices: Record<string, number>}
export type Selected = {
  key: Key; name: string; rss: number | null; details?: Fields | null;
  report?: {metrics: Record<string, number | null>; curves: Record<string, Point[]>; threads: Fields[]; open_files: Fields[]; mappings: Fields[]; findings?: Fields[]} | null;
  trace?: {active: boolean; status?: string; events: Fields[]}; block_trace?: BlockState | null; message?: string
}
export type FileState = {generation: number; busy: boolean; roots: string[]; status: string; errors: string[]; duplicates: {busy: boolean; job: number; complete: boolean; message?: string}}
export type FileRow = {id: string; name: string; path: string; bytes: number; risk: string; readonly: boolean; reason: string; group: string}
export type Group = {id: string; name: string; count: number; bytes: number; risk: string; reason: string; keep_one: boolean}
export type Preview = {token: string; count: number; bytes: number; medium: boolean; files: {path: string; bytes: number}[]; notes: {name: string; risk: string; reason: string}[]}
export type Receipt = {timestamp: number; success: number; skipped: number; failed: number; message: string; bytes: number; results: {path: string; state: string; message: string}[]}
export type VaultItem = {id: string; original: string; bytes: number; status: string; source: string}
export type Root = {id: string; path: string; generation: number; status: string; bytes: number | null; limit_bytes: number; over_bytes: number}
export type VaultPreview = {token: string; files: {path: string; bytes: number}[]; notes?: {name:string; risk:string; reason:string}[]}
export type AppRow = {id: string; name: string; publisher: string; version: string; source: string; path: string}
export type DependencyRow = {id: string; name: string; source: string; config_only: boolean; orphan: boolean; keep: boolean; present?: boolean; uninstall_available?: boolean; version?: string; path?: string}
export type Dependency = DependencyRow & {dependencies: DependencyRow[]; reverse_dependencies: DependencyRow[]; dependency_status: string; is_dependency?: boolean}
export type Residues = {token: string; complete: boolean; notes: string[]; items: {id: string; path: string; bytes: number; owner?: string; evidence?: string}[]}
export type Plan = {token: string; changes?: string[]; affected?: DependencyRow[]; message?: string; permission?: string}
export type Boot = {theme: Theme; model: string; models: string[]; has_key: boolean; settings_error: string; platform: string; home: string; app_sources: string[]}
export type DesktopState = {
  memory: {selected: Selected | null; total: number; available: number; percent: number | null; process_count: number};
  files: {workspaces: Record<Workspace, FileState>};
  apps: {generation: number; busy: boolean; stage: string; error?: string};
  dependencies: {generation: number; busy: boolean; stage?: string; error?: string; errors?: string[]; result?: {residues?: Residues}};
  directories: {generation: number; roots: Root[]; vault: VaultItem[]};
  control: {capabilities: {available?: boolean; cpu?: boolean; memory?: boolean; io?: boolean; scope?: string; reason?: string; devices?: {id: string; label: string}[]}; managed: {key: Key; active: boolean}[]};
  ai: {busy: boolean; request?: number; text?: string; error?: string; target?: string};
  demo: {running: boolean; path: string};
}
type WorkspaceCall = {workspace: Workspace}
type Scoped = WorkspaceCall & {tool?: Workspace; scope?: string}
export type FileAi = Scoped & ({id: string} | {group: string})
type FileSelection = {groups?: string[]; recommended?: boolean; scope?: string; query?: string; minimum?: number}
export type Calls = {
  bootstrap: [undefined, Boot]; state: [undefined, DesktopState];
  process_rows: [Pagination & {tree?: boolean; sort?: string}, Page<ProcessRow>];
  process_select: [{key: Key}, Selected];
  process_stop: [{key: Key; confirmed: true}, {message: string; exited: boolean}];
  process_trace: [{enabled: boolean}, unknown];
  process_limit_apply: [{key: Key; confirmed: true; cpu_cores?: number; memory_bytes?: number; hard_memory?: boolean; device?: string; read_bps?: number; write_bps?: number}, unknown];
  process_limit_clear: [{key: Key; confirmed: true}, unknown];
  block_trace: [{key: Key; enabled: boolean; path?: string; whole_device?: boolean}, BlockState | null];
  scan: [{workspace: Workspace; roots: string[]; kind: 'folder'; minimum?: number}, FileState];
  scan_cancel: [WorkspaceCall, unknown];
  file_groups: [Scoped & {query?: string; risk?: string; category?: string}, Group[]];
  file_rows: [Scoped & Pagination & {group?: string; minimum?: number}, Page<FileRow>];
  matrix: [WorkspaceCall & {scope?: string; relative: string}, {path: string; relative: string; parent: string; nodes: {id: string; name: string; bytes: number; directory: boolean; relative: string}[]}];
  duplicates: [WorkspaceCall & {scope?: string; minimum: number}, unknown]; duplicates_cancel: [WorkspaceCall, unknown];
  cleanup_preview: [WorkspaceCall & {tool?: Workspace; ids: string[] | FileSelection}, Preview];
  cleanup_execute: [{workspace: Workspace; token: string; confirm_medium: boolean}, Receipt];
  reports: [WorkspaceCall, Receipt[]];
  directory_add: [{path: string; limit_bytes: number}, {id: string}];
  directory_remove: [{id: string}, unknown];
  directory_rows: [Pagination & {id: string}, Page<FileRow>];
  vault_preview: [{paths: string[]; source: 'quota'}, VaultPreview];
  vault_recycle: [{token: string; confirmed: true}, {message?: string; error?: string}];
  vault_restore: [{id: string; destination: string; confirmed: true}, unknown];
  vault_purge: [{ids: string[]; confirmed: true}, unknown];
  apps_scan: [{roots?: string[] | null}, unknown];
  app_rows: [Pagination & {source?: string}, Page<AppRow>];
  deps_scan: [undefined, unknown];
  deps_rows: [Pagination & {orphans?: boolean; config_only?: boolean}, Page<DependencyRow>];
  deps_details: [{id: string}, Dependency];
  deps_preview: [{ids: string[]; purge: boolean}, Plan];
  deps_uninstall: [{token: string; confirmed: true}, {message?: string; error?: string; residues?: Residues}];
  deps_residues: [undefined, Residues | null];
  deps_residue_recycle: [{token: string; ids: string[]; confirmed: true}, {residues: Residues; message?: string}];
  portable_register: [{path: string; name: string; dependencies: string[] | null; is_dependency: boolean}, DependencyRow];
  portable_keep: [{id: string; keep: boolean}, unknown];
  portable_preview: [{id: string}, VaultPreview];
  settings_save: [{theme: Theme; model: string; key?: string}, Pick<Boot, "theme" | "model" | "models" | "has_key" | "settings_error">];
  settings_clear_key: [undefined, Pick<Boot, "theme" | "model" | "models" | "has_key" | "settings_error">];
  ai: [{mode: 'analyze' | 'predict' | 'cleanup'; file?: FileAi}, unknown];
  ai_request: [{request: number}, {messages: {role: string; content: string}[]}];
  ai_cancel: [undefined, unknown];
  demo: [{enabled: boolean}, unknown];
}
export type Action = keyof Calls
export type Args<A extends Action> = Calls[A][0] extends undefined ? [] : [Calls[A][0]]
export type Reply<T> = {ok: true; data: T} | {ok: false; error: string}
export type Transport = <A extends Action>(action: A, ...args: Args<A>) => Promise<Calls[A][1]>
