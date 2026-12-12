import {
  BarChart3,
  CalendarDays,
  Clapperboard,
  FileText,
  HeartPulse,
  ListVideo,
  type LucideIcon,
  MonitorPlay,
  Scissors,
  Settings,
  Zap
} from 'lucide-react'

export const PAGE_IDS = [
  'queue',
  'calendar',
  'autopost',
  'clips',
  'editor',
  'analytics',
  'channels',
  'templates',
  'settings',
  'health'
] as const
export type PageId = (typeof PAGE_IDS)[number]

/** The sidebar's headings, in order. */
export const PAGE_GROUPS = [
  { id: 'publishing', label: 'Publishing' },
  { id: 'workspace', label: 'Workspace' },
  { id: 'management', label: 'Management' }
] as const

export interface PageDef {
  id: PageId
  group: (typeof PAGE_GROUPS)[number]['id']
  label: string
  icon: LucideIcon
  /** Empty-state copy shown until the page's phase lands. */
  emptyTitle: string
  emptyBody: string
  /** The PLAN.md phase that builds this page. */
  phase: number
  /** Whether the empty state offers the "New post" action. */
  offersNewPost: boolean
}

export const PAGES: readonly PageDef[] = [
  {
    id: 'queue',
    group: 'publishing',
    label: 'Queue',
    icon: ListVideo,
    emptyTitle: 'Nothing in the queue yet',
    emptyBody:
      'Every post for every channel shows up here with its publish time, status and upload progress.',
    phase: 3,
    offersNewPost: true
  },
  {
    id: 'calendar',
    group: 'publishing',
    label: 'Schedule',
    icon: CalendarDays,
    emptyTitle: 'Nothing scheduled',
    emptyBody:
      'Scheduled posts and autoposts appear on a week or month calendar, colored by channel. Drag to reschedule.',
    phase: 8,
    offersNewPost: true
  },
  {
    id: 'autopost',
    group: 'publishing',
    label: 'Automation',
    icon: Zap,
    emptyTitle: 'No autopost rules',
    emptyBody:
      'Rules turn banked clips into Shorts or videos on the daily time slots you pick, with review before upload by default.',
    phase: 7,
    offersNewPost: false
  },
  {
    id: 'clips',
    group: 'workspace',
    label: 'Content Library',
    icon: Clapperboard,
    emptyTitle: 'No clips banked yet',
    emptyBody:
      'Connect a Twitch account and Afterloop saves every clip to disk, sorted oldest to newest, and keeps it in sync daily.',
    phase: 6,
    offersNewPost: false
  },
  {
    id: 'editor',
    group: 'workspace',
    label: 'Editor',
    icon: Scissors,
    emptyTitle: 'Edit a video',
    emptyBody: 'Trim, cut and join clips, switch layouts, and render the result.',
    phase: 11,
    offersNewPost: false
  },
  {
    id: 'analytics',
    group: 'management',
    label: 'Analytics',
    icon: BarChart3,
    emptyTitle: 'No analytics yet',
    emptyBody:
      'Views, watch time, subscribers and top videos for each connected channel, from YouTube Analytics.',
    phase: 10,
    offersNewPost: false
  },
  {
    id: 'channels',
    group: 'management',
    label: 'Connected Accounts',
    icon: MonitorPlay,
    emptyTitle: 'No channels connected',
    emptyBody:
      'Connect your YouTube channels and Twitch accounts here. Brand-account channels are added by running "Add channel" again.',
    phase: 2,
    offersNewPost: false
  },
  {
    id: 'templates',
    group: 'management',
    label: 'Templates',
    icon: FileText,
    emptyTitle: 'No templates or series',
    emptyBody:
      'Save reusable titles and descriptions, and numbered series such as "MW4 Day {{n}}" that count up for you.',
    phase: 8,
    offersNewPost: false
  },
  {
    id: 'settings',
    group: 'management',
    label: 'Settings',
    icon: Settings,
    emptyTitle: 'Settings',
    emptyBody: 'Google and Twitch credentials, clip folder, sync time, Dry Run and backups.',
    phase: 9,
    offersNewPost: false
  },
  {
    id: 'health',
    group: 'management',
    label: 'Health',
    icon: HeartPulse,
    emptyTitle: 'Health',
    emptyBody: 'Health dashboard — more coming soon',
    phase: 0,
    offersNewPost: false
  }
]

/** The pages the sidebar lists. Health is an Advanced setting and hidden until it is on. */
export function visiblePages({ showHealth }: { showHealth: boolean }): PageDef[] {
  return PAGES.filter((p) => p.id !== 'health' || showHealth)
}

export function getPage(id: PageId): PageDef {
  const page = PAGES.find((p) => p.id === id)
  if (!page) throw new Error(`Unknown page: ${id}`)
  return page
}
