import React from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import CfpDeadline from './CfpDeadline'

vi.mock('contexts/LanguageContext', () => ({ useTranslation: () => ({ t: (key) => key }) }))

const deadline = Date.UTC(2027, 0, 15)
const render = () => renderToStaticMarkup(<CfpDeadline until="15-January-2027" untilDate={deadline} />)

describe.each(['America/New_York', 'UTC', 'Asia/Tokyo'])('CfpDeadline in %s', (timeZone) => {
  beforeEach(() => {
    vi.stubEnv('TZ', timeZone)
    vi.useFakeTimers()
  })

  afterEach(() => {
    vi.useRealTimers()
    vi.unstubAllEnvs()
  })

  it('shows the day the CFP closes', () => {
    vi.setSystemTime(new Date(2026, 11, 1, 12))

    expect(render()).toContain('15-months.january-2027')
  })

  it('is urgent on the closing day only', () => {
    vi.setSystemTime(new Date(2027, 0, 14, 12))
    expect(render()).toContain('cfp-closing-soon')
    expect(render()).not.toContain('cfp-urgent')

    vi.setSystemTime(new Date(2027, 0, 15, 12))
    expect(render()).toContain('cfp-urgent')
  })
})
