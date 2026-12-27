const fs = require("fs");

const ROOT = "../";
const MAIN_INPUT = ROOT + "README.md";
const TAGS_INPUT = ROOT + "TAGS.csv";
const METADATA_INPUT = ROOT + "METADATA.csv";
const CFP_INPUT = ROOT + "CFP.csv";
const MAIN_OUTPUT = ROOT + "page/src/misc/all-events.json";
const CFP_OUTPUT = ROOT + "page/src/misc/all-cfps.json";
const MONTHS_NAMES =
  "january,february,march,april,may,june,july,august,september,october,november,december".split(
    ","
  );
const MONTHS_SHORTNAMES = MONTHS_NAMES.map((m) => m.slice(0, 3));

const getTimeStamp = (year,month,day) => new Date(Date.UTC(year,month,day,0,0,0)).getTime()

// Splits a CSV row at its commas. A comma inside "..." does not split, and ""
// inside quotes is a quote. Quotes only count at the start of a field or right
// after its key (recording:"..."), so a quote inside a name stays as it is.
const splitRow = (line) => {
  const parts = [''];
  let quoted = false;

  for (let i = 0; i < line.length; i++) {
    const char = line[i];
    const last = parts.length - 1;

    if (quoted && char === '"' && line[i + 1] === '"') {
      parts[last] += '"';
      i++;
    } else if (quoted && char === '"') {
      quoted = false;
    } else if (char === '"' && /^(?:\w+:)?$/.test(parts[last])) {
      quoted = true;
    } else if (char === ',' && !quoted) {
      parts.push('');
    } else {
      parts[last] += char;
    }
  }

  if (quoted) console.warn(`Quote is never closed: ${line}`);
  return parts;
};

// Event ids may contain commas without being quoted (e.g.
// "2025-06-27-The Perl & Raku Conference in Greenville, SC 2025"), so the id
// ends where the first "key:" field starts.
const splitEventRow = (line, keys) => {
  const field = new RegExp(`^\\s*(?:${keys.join('|')}):`);
  const parts = splitRow(line);
  const firstField = parts.findIndex((part) => field.test(part));
  const end = firstField === -1 ? parts.length : firstField;

  return { eventId: parts.slice(0, end).join(','), fields: parts.slice(end) };
};

const parseTags = () => {
  try {
    const tagsContent = fs.readFileSync(TAGS_INPUT, 'utf8');
    const lines = tagsContent.split('\n').filter(line => line.trim() !== '');
    const tagsMap = new Map();
    
    for (let i = 1; i < lines.length; i++) { // Skip header row
      const line = lines[i].trim();
      if (!line) continue;
      
      const { eventId, fields } = splitEventRow(line, ['tech', 'topic', 'language']);
      const tags = fields
        .map(tag => tag.trim())
        .filter(tag => tag !== '' && tag.includes(':'))
        .map(tag => {
          const [key, value] = tag.split(':');
          return { key: key.trim(), value: value.trim() };
        });
      tagsMap.set(eventId, tags);
    }
    
    return tagsMap;
  } catch (error) {
    console.warn('TAGS.csv not found or invalid, continuing without tags');
    return new Map();
  }
}

// A recording value holds one or more entries separated by "|".
// Each entry is "[label](url)" or a bare url.
const parseRecordings = (value) => {
  const entries = [];
  for (const part of value.split('|')) {
    const text = part.trim();
    if (!text) continue;

    const link = text.match(/^\[([^\]]*)\]\((https?:\/\/[^)\s]+)\)$/);
    if (link) {
      entries.push({ label: link[1].trim(), url: link[2].trim() });
    } else if (/^https?:\/\/[^\s|]+$/.test(text)) {
      entries.push({ label: '', url: text });
    }
  }

  return entries;
};

const splitMetadataLine = (line) => {
  const { eventId, fields: parts } = splitEventRow(line, ['attendees', 'recording']);
  const fields = [];
  for (const part of parts) {
    // An unquoted label may contain commas too, so join what they split.
    if (/^\s*(?:attendees|recording):/.test(part)) fields.push(part);
    else fields[fields.length - 1] += `,${part}`;
  }

  return { eventId: eventId.trim(), fields };
};

const parseMetadata = () => {
  try {
    const content = fs.readFileSync(METADATA_INPUT, 'utf8');
    const lines = content.split('\n').filter(line => line.trim() !== '');
    const metadataMap = new Map();

    // skip header
    for (let i = 1; i < lines.length; i++) {
      const line = lines[i].trim();
      if (!line) continue;

      const { eventId, fields } = splitMetadataLine(line);
      const metadata = {};
      const recordings = [];

      fields.forEach((part) => {
        const separatorIndex = part.indexOf(':');
        if (separatorIndex === -1) return;

        const key = part.slice(0, separatorIndex).trim();
        const value = part.slice(separatorIndex + 1).trim();

        if (key === 'attendees') {
          const attendees = parseInt(value, 10);
          if (!isNaN(attendees)) {
            metadata.attendees = attendees;
          }
        }

        if (key === 'recording' && value) {
          recordings.push(...parseRecordings(value));
        }
      });

      if (recordings.length > 0) {
        metadata.recordings = recordings;
        // Derived from the first entry; kept for existing consumers.
        metadata.recording = recordings[0].url;
      }

      if (Object.keys(metadata).length > 0) {
        metadataMap.set(eventId, metadata);
      }
    }

    return metadataMap;
  } catch (error) {
    console.warn('METADATA.csv not found or invalid, continuing without metadata');
    return new Map();
  }
};



const generateEventId = (conf) => {
  const d = new Date(conf.date[0]);

  const year = d.getUTCFullYear();
  const month = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');

  return `${year}-${month}-${day}-${conf.name}`;
};

const extractArchiveFiles = (
  markdown //eg: " * [2017](archives/2017.md)"
) =>
  [...markdown.matchAll(/^\s*\*\s*\[.*\]\(archives\/.*\.md\)\s*$/gm)]
    .map((match) => match[0])
    .map(
      (archiveLine) =>
        ROOT + archiveLine.trim().replaceAll(/^.*(archives\/.*\.md).*$/g, "$1")
    );

const extractConfs = (markdown, source) =>
  extractYearBlocks(markdown, source).flatMap((y) =>
    extractMonthBlocks(y.markdown, source, y.year).flatMap((m) =>
      extractEvents(m.markdown, y.year, m.month)
    )
  );

const extractYearBlocks = (markdown, source) => {
  const years = [...markdown.matchAll(/^## \d+$/gm)].map((m) => ({
    start: m.index,
    year: m[0].replaceAll(/^\D*(\d+)\D*$/g, "$1"),
  }));
  if (years.length === 0) {
    const wrongLevel = markdown.match(/^(#|#{3,}) *\d{4} *$/m);
    throw new Error(
      wrongLevel
        ? `${source}: titre d'année "${wrongLevel[0].trim()}" au mauvais niveau, utilisez "## ${wrongLevel[0].replaceAll(/\D/g, "")}"`
        : `${source}: aucun titre d'année "## YYYY" trouvé`
    );
  }
  for (let index = 0; index < years.length - 1; index++) {
    const year = years[index];
    year.markdown = markdown.slice(year.start, years[index + 1].start);
  }
  const lastYear = years[years.length - 1];
  lastYear.markdown = markdown.slice(lastYear.start);
  return years;
};

const extractMonthBlocks = (yearMarkdown, source, year) => {
  const months = [...yearMarkdown.matchAll(/^### \w+$/gm)]
    .map((m) => ({
      start: m.index,
      month_en: m[0].replaceAll(/^\W*(\w+)\W*$/g, "$1"),
    }))
    .map((month) => ({
      ...month,
      month: MONTHS_NAMES.indexOf(month.month_en.toLowerCase()),
    }));
  if (months.length === 0) {
    const wrongLevel = yearMarkdown.match(
      new RegExp(`^(#{1,2}|#{4,}) *(${MONTHS_NAMES.join("|")}) *$`, "im")
    );
    throw new Error(
      wrongLevel
        ? `${source} (${year}): titre de mois "${wrongLevel[0].trim()}" au mauvais niveau, utilisez "### Month"`
        : `${source} (${year}): aucun titre de mois "### Month" trouvé`
    );
  }
  for (let index = 0; index < months.length - 1; index++) {
    const month = months[index];
    month.markdown = yearMarkdown.slice(month.start, months[index + 1].start);
  }
  const lastMonth = months[months.length - 1];
  lastMonth.markdown = yearMarkdown.slice(lastMonth.start);
  return months;
};

const extractEvents = (monthMarkdown, year, month) => {
  // '* 31-03/02: [SnowCamp](https://snowcamp.io/fr/) - Grenoble (France)\n'
  const eventLines = monthMarkdown
    .match(/^\s*\*\s*(\[[^\]]*\])?\s*[0-9\/-]+:?.*$/gm)
  if (!eventLines) return [];
  return eventLines.map((eventLine) => {
      const links = eventLine.match(/<a[^>]*>.*?<\/a>/g) || [];
      const sponsoringLink = links.find(link => link.includes('alt="Sponsoring"')) || "";
      const sponsoringUrl = sponsoringLink.match(/href="([^"]+)"/)?.[1];

      const cfpLink = links.find(link => link.includes('alt="CFP"')) || "";

      const closedCaptionsLink = links.find(link => link.includes('alt="Closed Captions"')) || "";

      const miscContent = eventLine.includes("</a>")
        ? eventLine.trim().replaceAll(/^.*?(<a.*a>.*)$/g, "$1")
        : "";
      const misc = miscContent.replace(sponsoringLink, "").replace(cfpLink, "").replace(closedCaptionsLink, "").trim();

      const event = {
        name: eventLine.trim().replaceAll(/^.*[?0-9\/\-]+.*\[(.*)\].*$/g, "$1"),
        date: getTimeSpan(
          year,
          month,
          eventLine.trim().replaceAll(/^\s*\*\s*([0-9\/-]*).*$/g, "$1")
        ),
        hyperlink: eventLine.trim().replaceAll(/^.*\]\(([^)]*)\).*$/g, "$1"),
        location: eventLine
          .trim()
          .replaceAll(/^[^\]]*[^)]*[\P{Letter}]*([^<]*).*$/ug, "$1")
          .trim(),
        city: eventLine
          .trim()
          .replaceAll(/^[^\]]*[^)]*[\P{Letter}]*([^<]*).*$/ug, "$1")
          .trim()
          .replaceAll(/ \& Online/g, "")
          .replaceAll(/^([^(]*)\(.*$/g, "$1")
          .trim(),
        country: eventLine 
          .trim()
          .replaceAll(/^[^\]]*[^)]*[\P{Letter}]*([^<]*).*$/ug, "$1")
          .trim()
          .replaceAll(/ \& Online/g, "")
          .replaceAll(/^[^(]*\(([^)]*)\)$/g, "$1")
          .trim(),
        misc: misc,
        cfp: extractCfp(misc),
  sponsoring: sponsoringUrl,
  closedCaptions: eventLine.trim().match(/^.*(<img alt=.Closed Captions.).*$/) !== null,
  scholarship: eventLine.trim().match(/^.*(<img alt=.Scholarship.).*$/) !== null,
  sponsoringBadge: eventLine.trim().match(/^.*(<img alt=.Sponsoring.).*$/) !== null,
        status: eventLine.trim().startsWith("* [")
          ? eventLine.trim().replaceAll(/^[^[]*\[([\w\s]*)\].*$/g, "$1")
          : "open",
      };
    return event;
  });
}

const parseCfpDurations = () => {
  try {
    const lines = fs.readFileSync(CFP_INPUT, 'utf8').split('\n').slice(1);
    const durationsMap = new Map();

    for (const line of lines) {
      const { eventId, fields } = splitEventRow(line, ['talk', 'workshop']);
      const durations = fields
        .map(duration => duration.trim())
        .filter(duration => /^(talk|workshop):(?:\d+|half-day|full-day)$/.test(duration));
      if (durations.length > 0) durationsMap.set(eventId, durations);
    }

    return durationsMap;
  } catch (error) {
    console.warn('CFP.csv not found or invalid, continuing without CFP durations');
    return new Map();
  }
}

const getTimeSpan = (year, month, datespan) => {
  const [startDay, endDay] = datespan.split("-").map((d) => d.trim());
  if (!endDay) {
    return [ getTimeStamp(year,month,+startDay) ]
  }
  if (endDay.includes("/")) {
    //event ends next month "31-02/04"
    return [ getTimeStamp(year,month,+startDay), getTimeStamp(year,month+1,+endDay.split('/')[0])]
  }
  if (+startDay > +endDay) {
    //event ends next month "31-02"
    return [ getTimeStamp(year,month,+startDay), getTimeStamp(year,month+1,+endDay)]
  }
  return [ getTimeStamp(year,month,+startDay), getTimeStamp(year,month,+endDay,0,0,0)]
};

const hasTrustedShieldsUrl = (text) => {
  const urls = text.match(/https?:\/\/[^\s"')>]+/g) || [];
  return urls.some((urlString) => {
    try {
      const host = new URL(urlString).hostname.toLowerCase();
      return host === "img.shields.io" || host === "shields.io";
    } catch {
      return false;
    }
  });
};

const extractCfp = (miscCode) => {
  // Isolate the CFP badge (with its wrapping link if any): other shields on the
  // same line (e.g. Closed Captions) would otherwise be matched by the greedy
  // label/message regexes below.
  const shieldCode = (
    miscCode.match(/<a[^>]*>\s*<img[^>]*label=CFP&[^>]*>\s*<\/a>/i)
    || miscCode.match(/<img[^>]*label=CFP&[^>]*>/i)
    || [miscCode]
  )[0];
  if (!hasTrustedShieldsUrl(shieldCode)) return {};
  const label = shieldCode.replaceAll(/^.*label=([^&]*)&.*$/g, "$1");
  if (!label.match(/cfp/i)) return {};

  const message = decodeURI(
    shieldCode.replaceAll(/^.*&message=([^&]*)&.*$/g, "$1")
  );
  const untilStr = decodeURI(
    shieldCode.replaceAll(/^.*&message=([^&]*)&.*$/g, "$1")
  )
    .replace(/^.*(until|to)\s/gi, "")
    .trim();
  const year = untilStr.replaceAll(/^.*(\d{4})$/g, "$1");
  const monthStr = untilStr.replaceAll(/[^a-zA-Z]/g, "");
  const month = MONTHS_SHORTNAMES.indexOf(monthStr.slice(0, 3).toLowerCase());
  const day = untilStr.replaceAll(/^\D*(\d{1,2}).*$/g, "$1");
  const untilDate = getTimeStamp(year, month, day)

  return {
    link: shieldCode.includes("href=")
      ? shieldCode.replaceAll(/^.*href="([^"]*)".*$/g, "$1")
      : "",
    until: untilStr,
    untilDate: untilDate,
  };
};

if (require.main === module) {
  //main file parsing
  const mainContent = fs.readFileSync(MAIN_INPUT).toString();
  const currentConfs = extractConfs(mainContent, MAIN_INPUT);

  //archives parsing
  const archives = extractArchiveFiles(mainContent);
  const archiveConfs = archives.flatMap((archive) =>
    extractConfs(fs.readFileSync(archive).toString(), archive)
  );

  //tags parsing
  const tagsMap = parseTags();

  //metadata parsing
  const metadataMap = parseMetadata();

  // CFP durations parsing
  const cfpDurationsMap = parseCfpDurations();

  //aggregation and tags integration
  const allConfs = archiveConfs.concat(currentConfs).map((conf) => {
    const eventId = generateEventId(conf);
    const tags = tagsMap.get(eventId) || [];
    const metadata = metadataMap.get(eventId) || {};
    const cfpDurations = cfpDurationsMap.get(eventId);

    return {
      ...conf,
      tags,
      ...metadata,
      cfp: cfpDurations ? { ...conf.cfp, durations: cfpDurations } : conf.cfp,
    };
  });

  // A row that matches no event is ignored, so say which ones.
  const eventIds = new Set(allConfs.map(generateEventId));
  [['TAGS.csv', tagsMap], ['METADATA.csv', metadataMap], ['CFP.csv', cfpDurationsMap]].forEach(([file, rows]) => {
    const unknown = [...rows.keys()].filter((eventId) => !eventIds.has(eventId));
    if (unknown.length > 0) console.warn(`${file}: ${unknown.length} rows match no event\n${unknown.join('\n')}`);
  });

  try {
    fs.writeFileSync(MAIN_OUTPUT, JSON.stringify(allConfs));
  } catch (error) {
    console.error("Error writing to file:", error);
  }

  const allCFPs = allConfs
    .filter((conf) => conf.cfp.untilDate)
    .map((conf) => ({
      ...conf.cfp,
      conf: {
        name: conf.name,
        date: conf.date,
        hyperlink: conf.hyperlink,
        status: conf.status,
        location: conf.location,
      },
    }))
    .sort((a, b) => a.untilDate - b.untilDate);
  fs.writeFileSync(CFP_OUTPUT, JSON.stringify(allCFPs));
}

module.exports = { getTimeSpan, parseRecordings, splitEventRow, splitMetadataLine };
