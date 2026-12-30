import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { MemoryRouter } from 'react-router-dom'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import CfpView from '../CfpView/CfpView'
import ListView from './ListView'

const mocks = vi.hoisted(() => ({ filters: {} }))

const event = {
  name: 'Example Conf',
  date: [Date.UTC(2027, 2, 1), Date.UTC(2027, 2, 2)],
  location: 'Boston (USA)',
  country: 'USA',
  misc: '',
  cfp: { link: 'https://example.com/cfp', until: '01-February-2027', untilDate: Date.UTC(2027, 1, 1) }
}

vi.mock('app.hooks', () => ({
  useCfpEvents: () => [event],
  useFilters: () => ({ filters: mocks.filters, toggleTag: vi.fn() }),
  useYearEvents: () => [event]
}))
vi.mock('contexts/LanguageContext', () => ({
  useTranslation: () => ({ t: (key) => (key.startsWith('months.month') ? '{month}' : key) })
}))
vi.mock('../../contexts/FavoritesContext', () => ({ useFavoritesContext: () => ({ isFavorite: () => false }) }))
vi.mock('components/TagBadges/TagBadges', () => ({ default: () => null }))
vi.mock('components/EditEventForm/EditEventInlineForm', () => ({ default: () => null }))

const getMonths = (view) => [...renderToStaticMarkup(<MemoryRouter>{view}</MemoryRouter>).matchAll(/<h1>(.*?)<\/h1>/g)].map((match) => match[1])

describe('month sections in a time zone behind UTC', () => {
  beforeEach(() => vi.stubEnv('TZ', 'America/New_York'))
  afterEach(() => vi.unstubAllEnvs())

  it('lists an event that starts on the 1st under its own month', () => {
    mocks.filters = {}

    expect(getMonths(<ListView />)).toEqual(['months.march'])
  })

  it('groups CFPs by the month they close in', () => {
    mocks.filters = { sort: 'cfp' }

    expect(getMonths(<ListView />)).toEqual(['months.february'])
    expect(getMonths(<CfpView />)).toEqual(['months.february'])
  })
})
