const { getTimeSpan } = require('./mdParser');

const EVENT_PATTERN = /^\*(?: \[[\w ]+\])? (?<date>[\d/-]+)\s?: \[(?<name>[^\]]*)\]\(\S*\)(?: - (?<place>[^<\n]*))?/;

// "DevFest 2026 Malta" and "DevFest Malta 2026" both become "devfest malta"
const normalize = (text) => text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/\b20\d{2}\b/g, ' ')
    .split(/[^\p{L}\p{N}]+/u)
    .filter(word => word)
    .sort()
    .join(' ');

const parseEvent = (confLine) => {
    const match = confLine.content.match(EVENT_PATTERN);
    if (!match || !confLine.year || !(confLine.month >= 0)) return null;

    const [start, end = start] = getTimeSpan(confLine.year, confLine.month, match.groups.date);
    const name = normalize(match.groups.name);
    if (!name || Number.isNaN(start) || Number.isNaN(end)) return null;

    return { confLine, start, end, key: `${name} - ${normalize(match.groups.place || '')}` };
};

// Finds events with the same name and place whose dates overlap. The year, the
// word order, the case, the accents and the punctuation are ignored. Editions
// of the same event at other dates are not duplicates.
const findSimilarEvents = (confLines) => {
    const eventsByKey = new Map();
    for (const event of confLines.map(parseEvent)) {
        if (!event) continue;
        eventsByKey.set(event.key, [...(eventsByKey.get(event.key) || []), event]);
    }

    const duplicates = [];
    for (const events of eventsByKey.values()) {
        events.sort((a, b) => a.start - b.start);

        let group = [];
        let groupEnd;
        for (const event of events) {
            if (group.length > 0 && event.start <= groupEnd) {
                group.push(event.confLine);
                groupEnd = Math.max(groupEnd, event.end);
                continue;
            }
            if (group.length > 1) duplicates.push(group);
            group = [event.confLine];
            groupEnd = event.end;
        }
        if (group.length > 1) duplicates.push(group);
    }
    return duplicates;
};

module.exports = { findSimilarEvents };
