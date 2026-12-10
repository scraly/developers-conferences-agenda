/**
 * Pure filter/projection functions for WebMCP tools.
 * No React, no hooks, no side-effects. Accepts event arrays and returns results.
 *
 * Event shape (from mdParser.js):
 *   name, hyperlink, location, country, date: [timestampMs, ...],
 *   cfp: { untilDate: timestampMs, link, until } | {},
 *   tags: [{ key, value }], closedCaptions, scholarship, sponsoring
 *
 * Security notes (OWASP LLM Top 10 + Agentic Top 10):
 *   - LLM01/LLM04 / ASI01/ASI06: event data is community-contributed; strings are
 *     stripped of HTML tags and markdown syntax before truncation to reduce agent
 *     goal-hijack and context-poisoning surface.
 *   - LLM05: URLs are validated to https:// to prevent javascript: or data: URIs
 *     from being returned to an AI that might navigate to them.
 *   - LLM10: results are hard-capped to prevent context flooding.
 *   - ASI04: supply chain risk — community PRs are the only gate before data reaches
 *     the agent context; no additional mitigation is possible at this layer.
 */

const MAX_RESULTS = 100
const MAX_STR = 200

// Strip HTML tags and common markdown syntax before truncating (ASI01/ASI06).
const safeStr = (s) => {
  if (typeof s !== 'string') return null
  return s
    .replace(/<[^>]*>/g, '')
    .replace(/[*_`#[\]]/g, '')
    .slice(0, MAX_STR)
}
const safeUrl = (u) => (typeof u === 'string' && /^https?:\/\//.test(u) ? u : null)

const matchesText = (event, text) => {
  const t = text.toLowerCase()
  return (
    event.name?.toLowerCase().includes(t) ||
    event.tags?.some((tag) => tag.value?.toLowerCase().includes(t))
  )
}

const matchesCountry = (event, country) =>
  event.country?.toLowerCase().includes(country.toLowerCase())

/**
 * @param {Object[]} events
 * @param {{ topic?: string, country?: string, date_from?: string, date_to?: string }} filters
 * @returns {Object[]}
 */
export const filterConferences = (events, { topic, country, date_from, date_to } = {}) => {
  let results = events

  if (country) results = results.filter((e) => matchesCountry(e, country))
  if (topic) results = results.filter((e) => matchesText(e, topic))

  if (date_from) {
    const from = new Date(date_from).getTime()
    results = results.filter((e) => e.date?.[0] != null && e.date[0] >= from)
  }

  if (date_to) {
    const to = new Date(date_to).getTime()
    results = results.filter((e) => e.date?.[0] != null && e.date[0] <= to)
  }

  return results.slice(0, MAX_RESULTS).map((e) => ({
    name: safeStr(e.name),
    url: safeUrl(e.hyperlink),
    location: safeStr(e.location),
    country: safeStr(e.country),
    date: e.date,
    cfp: e.cfp?.untilDate
      ? { deadline: e.cfp.untilDate, link: safeUrl(e.cfp.link) }
      : null,
    tags: (e.tags ?? []).map((t) => ({ key: safeStr(t.key), value: safeStr(t.value) })),
  }))
}

/**
 * @param {Object[]} events
 * @param {{ topic?: string, country?: string, min_days_before_deadline?: number }} filters
 * @param {Date} [now]
 * @returns {Object[]}
 */
export const filterOpenCfps = (events, { topic, country, min_days_before_deadline } = {}, now = new Date()) => {
  const nowMs = now.getTime()

  let results = events.filter((e) => {
    if (!e.cfp?.untilDate) return false
    const deadline = e.cfp.untilDate
    if (deadline < nowMs) return false
    if (min_days_before_deadline != null) {
      const daysLeft = Math.floor((deadline - nowMs) / 86400000)
      if (daysLeft < min_days_before_deadline) return false
    }
    return true
  })

  if (country) results = results.filter((e) => matchesCountry(e, country))
  if (topic) results = results.filter((e) => matchesText(e, topic))

  return results
    .slice(0, MAX_RESULTS)
    .map((e) => {
      const daysLeft = Math.floor((e.cfp.untilDate - nowMs) / 86400000)
      return {
        name: safeStr(e.name),
        url: safeUrl(e.hyperlink),
        location: safeStr(e.location),
        country: safeStr(e.country),
        date: e.date,
        cfp_deadline: e.cfp.untilDate,
        cfp_url: safeUrl(e.cfp.link),
        days_left: daysLeft,
      }
    })
    .sort((a, b) => a.days_left - b.days_left)
}
