import { tool } from 'webmcp-tools'
import allEvents from 'misc/all-events.json'
import { filterConferences, filterOpenCfps } from 'utils/webmcp-filters'

if (import.meta.env.DEV) {
  import('webmcp-tools/devtools').then(({ initDevtools }) => initDevtools())
}

tool('search_conferences', {
  description:
    'Search developer conferences by topic, country, or date range. ' +
    'Defaults to the current calendar year. Pass date_from to include past or future years. ' +
    'Returns up to 100 results with dates, locations, and CFP info when available.',
  input: {
    type: 'object',
    properties: {
      topic: {
        type: 'string',
        description: 'Technology or topic keyword (e.g. "kubernetes", "javascript", "rust")',
      },
      country: {
        type: 'string',
        description: 'Country name or partial match (e.g. "France", "United States")',
      },
      date_from: {
        type: 'string',
        description: 'Earliest conference start date, ISO format YYYY-MM-DD. Defaults to January 1 of the current year.',
      },
      date_to: {
        type: 'string',
        description: 'Latest conference start date, ISO format YYYY-MM-DD',
      },
    },
  },
  readOnly: true,
  run(args) {
    const currentYearFloor = `${new Date().getFullYear()}-01-01`
    return filterConferences(allEvents, { date_from: currentYearFloor, ...args })
  },
})

tool('search_open_cfps', {
  description:
    'Find developer conferences with an open call for papers (CFP). ' +
    'Results are sorted by CFP deadline (soonest first).',
  input: {
    type: 'object',
    properties: {
      topic: {
        type: 'string',
        description: 'Technology or topic keyword',
      },
      country: {
        type: 'string',
        description: 'Country name or partial match',
      },
      min_days_before_deadline: {
        type: 'integer',
        minimum: 0,
        description: 'Minimum days remaining before the CFP closes',
      },
    },
  },
  readOnly: true,
  run(args) {
    return filterOpenCfps(allEvents, args)
  },
})
