/**
 * One-time move from the app's old name. Copies ChannelDeck's data folder into Afterloop's;
 * the old folder is only read. The database is renamed into place last, so a move that fails
 * or is interrupted runs again on the next start.
 *
 * Sign-ins can't come across: they are encrypted with a Keychain key that belongs to the old
 * app, so every channel is marked as needing a reconnect.
 */
import { cpSync, existsSync, mkdirSync, readlinkSync, renameSync, rmSync } from 'node:fs'
import { join } from 'node:path'
import Database from 'better-sqlite3'

export const OLD_DB_NAME = 'channeldeck.db'
const NEW_DB_NAME = 'afterloop.db'
/** Copied as they are; caches and browser storage are rebuilt. */
const EXTRAS = ['google-client.json', 'editor-assets', 'models']

export interface MoveOptions {
  oldDir: string
  newDir: string
  homeDir: string
  /** Is a process with this id alive? */
  isRunning?: (pid: number) => boolean
}

export type MoveResult = 'moved' | 'not-needed' | 'old-app-running'

function processAlive(pid: number): boolean {
  try {
    process.kill(pid, 0)
    return true
  } catch {
    return false
  }
}

/** The old app's single-instance lock is a link to "<host>-<pid>". */
function lockHolder(dir: string): number | null {
  try {
    const pid = Number(readlinkSync(join(dir, 'SingletonLock')).split('-').pop())
    return Number.isInteger(pid) && pid > 0 ? pid : null
  } catch {
    return null
  }
}

const quoted = (name: string) => `"${name.replaceAll('"', '""')}"`

/** Every stored path inside the old folder, including ones inside JSON, now points at the new one. */
function repointPaths(db: Database.Database, from: string, to: string): void {
  const tables = db
    .prepare(
      "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_\\_%' ESCAPE '\\'"
    )
    .pluck()
    .all() as string[]
  for (const table of tables) {
    const columns = db.pragma(`table_info(${quoted(table)})`) as { name: string; type: string }[]
    for (const column of columns.filter((c) => c.type.toUpperCase() === 'TEXT')) {
      const name = quoted(column.name)
      db.prepare(
        `UPDATE ${quoted(table)} SET ${name} = replace(${name}, @from, @to) WHERE instr(${name}, @from) > 0`
      ).run({ from: `${from}/`, to: `${to}/` })
    }
  }
}

function adapt(file: string, { oldDir, newDir, homeDir }: MoveOptions): void {
  const db = new Database(file)
  try {
    db.transaction(() => {
      repointPaths(db, oldDir, newDir)
      // The downloaded clips stay put. If the folder was never changed, the new default
      // would point somewhere empty, so store the old one.
      db.prepare("INSERT OR IGNORE INTO settings (key, value_json) VALUES ('clipsRoot', ?)").run(
        JSON.stringify(`${homeDir.replace(/\/+$/, '')}/Movies/ChannelDeck/Clips`)
      )
      for (const table of ['accounts', 'twitch_accounts']) {
        db.prepare(
          `UPDATE ${table} SET enc_refresh_token = NULL, token_status = 'needs_reauth' WHERE enc_refresh_token IS NOT NULL`
        ).run()
      }
      db.prepare("DELETE FROM settings WHERE key LIKE 'secret.%'").run()
    })()
  } finally {
    db.close()
  }
}

export function moveOldData(options: MoveOptions): MoveResult {
  const { oldDir, newDir, isRunning = processAlive } = options
  if (existsSync(join(newDir, NEW_DB_NAME)) || !existsSync(join(oldDir, OLD_DB_NAME))) {
    return 'not-needed'
  }
  const pid = lockHolder(oldDir)
  if (pid !== null && isRunning(pid)) return 'old-app-running'

  const staging = join(newDir, '.move-staging')
  rmSync(staging, { recursive: true, force: true })
  mkdirSync(staging, { recursive: true })
  try {
    // With the write-ahead log, in case the old app didn't quit cleanly.
    for (const suffix of ['', '-wal']) {
      const source = join(oldDir, OLD_DB_NAME + suffix)
      if (existsSync(source)) cpSync(source, join(staging, NEW_DB_NAME + suffix))
    }
    const extras = EXTRAS.filter((name) => existsSync(join(oldDir, name)))
    for (const name of extras) cpSync(join(oldDir, name), join(staging, name), { recursive: true })

    adapt(join(staging, NEW_DB_NAME), options)

    for (const name of [...extras, NEW_DB_NAME]) {
      rmSync(join(newDir, name), { recursive: true, force: true })
      renameSync(join(staging, name), join(newDir, name))
    }
    return 'moved'
  } finally {
    rmSync(staging, { recursive: true, force: true })
  }
}
