import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  symlinkSync,
  writeFileSync
} from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { defaultSettings } from '@shared/schemas/settings'
import { MIGRATIONS_FOLDER, seedAccount, seedClip, seedTwitchAccount } from '../../tests/helpers/db'
import { moveOldData } from './dataMove'
import { openDatabase } from './db/client'
import { createRepos } from './db/repos'

const HOME = '/Users/test'

function folders() {
  const root = mkdtempSync(join(tmpdir(), 'afterloop-move-'))
  return { oldDir: join(root, 'ChannelDeck'), newDir: join(root, 'Afterloop') }
}

function open(file: string) {
  const opened = openDatabase({ file, migrationsFolder: MIGRATIONS_FOLDER })
  return {
    ...opened,
    repos: createRepos(opened.db, { defaults: defaultSettings({ homeDir: HOME }) })
  }
}

/** An old data folder with one signed-in channel, one Twitch channel and one clip. */
function oldData(oldDir: string) {
  mkdirSync(join(oldDir, 'editor-assets'), { recursive: true })
  mkdirSync(join(oldDir, 'models'))
  writeFileSync(join(oldDir, 'editor-assets', 'logo.png'), 'png')
  writeFileSync(join(oldDir, 'models', 'small.bin'), 'model')
  writeFileSync(join(oldDir, 'google-client.json'), '{"installed":{}}')
  const db = open(join(oldDir, 'channeldeck.db'))
  const account = seedAccount(db.repos, { encRefreshToken: Buffer.from('old-token') })
  const twitch = seedTwitchAccount(db.repos)
  db.repos.twitchAccounts.update(twitch.id, { encRefreshToken: Buffer.from('old-token') })
  seedClip(db.repos, twitch.id, 'Clip1')
  db.sqlite
    .prepare('UPDATE clips SET thumb_path = ?, landscape_path = ? WHERE id = ?')
    .run(join(oldDir, 'thumbs', 'a.jpg'), `${HOME}/Movies/ChannelDeck/Clips/a.mp4`, 'Clip1')
  db.repos.settings.setSecret('twitchClientSecret', Buffer.from('old-secret'))
  db.close()
  return { accountId: account.id, twitchId: twitch.id }
}

const alive = () => true
const dead = () => false

describe('moving ChannelDeck’s data', () => {
  it('copies the library, repoints stored paths and signs everything out', () => {
    const { oldDir, newDir } = folders()
    const { accountId, twitchId } = oldData(oldDir)
    const before = readFileSync(join(oldDir, 'channeldeck.db'))

    expect(moveOldData({ oldDir, newDir, homeDir: HOME, isRunning: dead })).toBe('moved')

    const db = open(join(newDir, 'afterloop.db'))
    expect(db.repos.accounts.get(accountId)).toMatchObject({
      tokenStatus: 'needs_reauth',
      encRefreshToken: null
    })
    expect(db.repos.twitchAccounts.get(twitchId)).toMatchObject({
      tokenStatus: 'needs_reauth',
      encRefreshToken: null
    })
    expect(db.repos.settings.getSecret('twitchClientSecret')).toBeNull()
    expect(db.repos.clips.get('Clip1')).toMatchObject({
      thumbPath: join(newDir, 'thumbs', 'a.jpg'),
      landscapePath: `${HOME}/Movies/ChannelDeck/Clips/a.mp4`
    })
    // The clips stay where they are, so the old default folder is now spelled out.
    expect(db.repos.settings.getKey('clipsRoot')).toBe(`${HOME}/Movies/ChannelDeck/Clips`)
    db.close()

    expect(readFileSync(join(newDir, 'google-client.json'), 'utf8')).toBe('{"installed":{}}')
    expect(existsSync(join(newDir, 'editor-assets', 'logo.png'))).toBe(true)
    expect(existsSync(join(newDir, 'models', 'small.bin'))).toBe(true)
    expect(existsSync(join(newDir, '.move-staging'))).toBe(false)
    expect(readFileSync(join(oldDir, 'channeldeck.db')).equals(before)).toBe(true)
  })

  it('keeps a clip folder you chose', () => {
    const { oldDir, newDir } = folders()
    oldData(oldDir)
    const old = open(join(oldDir, 'channeldeck.db'))
    old.repos.settings.update({ clipsRoot: '/Volumes/Big/Clips' })
    old.close()

    moveOldData({ oldDir, newDir, homeDir: HOME, isRunning: dead })

    const db = open(join(newDir, 'afterloop.db'))
    expect(db.repos.settings.getKey('clipsRoot')).toBe('/Volumes/Big/Clips')
    db.close()
  })

  it('does nothing without old data, or once Afterloop has its own', () => {
    const { oldDir, newDir } = folders()
    expect(moveOldData({ oldDir, newDir, homeDir: HOME, isRunning: dead })).toBe('not-needed')

    oldData(oldDir)
    mkdirSync(newDir)
    writeFileSync(join(newDir, 'afterloop.db'), 'mine')
    expect(moveOldData({ oldDir, newDir, homeDir: HOME, isRunning: dead })).toBe('not-needed')
    expect(readFileSync(join(newDir, 'afterloop.db'), 'utf8')).toBe('mine')
  })

  it('waits while ChannelDeck is running', () => {
    const { oldDir, newDir } = folders()
    oldData(oldDir)
    symlinkSync('My-Mac.local-4242', join(oldDir, 'SingletonLock'))

    const asked: number[] = []
    const isRunning = (pid: number) => (asked.push(pid), alive())

    expect(moveOldData({ oldDir, newDir, homeDir: HOME, isRunning })).toBe('old-app-running')
    expect(asked).toEqual([4242])
    expect(existsSync(join(newDir, 'afterloop.db'))).toBe(false)
  })

  it('leaves no half copy when something fails', () => {
    const { oldDir, newDir } = folders()
    mkdirSync(oldDir, { recursive: true })
    writeFileSync(join(oldDir, 'channeldeck.db'), 'not a database')

    expect(() => moveOldData({ oldDir, newDir, homeDir: HOME, isRunning: dead })).toThrow()
    expect(existsSync(join(newDir, 'afterloop.db'))).toBe(false)
    expect(existsSync(join(newDir, '.move-staging'))).toBe(false)
  })
})
