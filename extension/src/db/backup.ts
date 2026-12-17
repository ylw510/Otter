import type { DatabaseInfo, ImportMode } from './protocol'

export const BACKUP_KEY = 'otter_backup'
export const BACKUP_SLOTS = 7
export const DAY = 24 * 60 * 60 * 1000

export type BackupState = {
  enabled?: boolean
  folder?: string
  lastAuto?: number
  lastExport?: number
  revision?: string
  slot?: number
  error?: string
  pending?: { id: number; url: string; revision: string; slot?: number }
}

export type BackupCommand =
  | { type: 'BACKUP_INFO' }
  | { type: 'SET_AUTO_BACKUP'; enabled: boolean }
  | { type: 'EXPORT_DB' }
  | { type: 'IMPORT_DB'; url: string; mode: ImportMode; revision: string }

export type BackupInfo = DatabaseInfo & { state: BackupState }
