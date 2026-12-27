const test = require('node:test');
const assert = require('node:assert/strict');
const { parseRecordings, splitEventRow, splitMetadataLine } = require('./mdParser');

test('parses a single bare URL', () => {
  assert.deepEqual(parseRecordings('https://youtu.be/AAA'), [
    { label: '', url: 'https://youtu.be/AAA' }
  ]);
});

test('parses a labeled entry', () => {
  assert.deepEqual(parseRecordings('[Main](https://youtu.be/AAA)'), [
    { label: 'Main', url: 'https://youtu.be/AAA' }
  ]);
});

test('parses multiple bare entries separated by pipes', () => {
  const entries = parseRecordings('https://youtu.be/AAA | https://youtu.be/BBB | https://youtu.be/CCC');
  assert.deepEqual(entries.map((entry) => entry.url), [
    'https://youtu.be/AAA',
    'https://youtu.be/BBB',
    'https://youtu.be/CCC'
  ]);
  assert.deepEqual(entries.map((entry) => entry.label), ['', '', '']);
});

test('mixes labeled and bare entries', () => {
  assert.deepEqual(parseRecordings('[Main](https://youtu.be/AAA) | https://youtu.be/BBB'), [
    { label: 'Main', url: 'https://youtu.be/AAA' },
    { label: '', url: 'https://youtu.be/BBB' }
  ]);
});

test('drops entries that are not http(s) URLs', () => {
  assert.deepEqual(parseRecordings('[Main](javascript:alert(1)) | [Ok](https://youtu.be/BBB)'), [
    { label: 'Ok', url: 'https://youtu.be/BBB' }
  ]);
});

test('skips empty entries between pipes', () => {
  assert.deepEqual(parseRecordings('https://youtu.be/AAA |  | https://youtu.be/BBB'), [
    { label: '', url: 'https://youtu.be/AAA' },
    { label: '', url: 'https://youtu.be/BBB' }
  ]);
});

test('labels may contain commas', () => {
  assert.deepEqual(parseRecordings('[Day 1 — Monday, June 8, 2026](https://youtu.be/AAA)'), [
    { label: 'Day 1 — Monday, June 8, 2026', url: 'https://youtu.be/AAA' }
  ]);
});

test('splits an event id that contains commas', () => {
  const line = '2025-06-27-The Perl & Raku Conference in Greenville, SC 2025,attendees:300,recording:[Main](https://youtu.be/AAA)';
  const { eventId, fields } = splitMetadataLine(line);
  assert.equal(eventId, '2025-06-27-The Perl & Raku Conference in Greenville, SC 2025');
  assert.deepEqual(fields, ['attendees:300', 'recording:[Main](https://youtu.be/AAA)']);
});

test('returns no fields for a line without attendees:/recording:', () => {
  const { eventId, fields } = splitMetadataLine('2026-01-01-Example,200');
  assert.equal(eventId, '2026-01-01-Example,200');
  assert.deepEqual(fields, []);
});

test('keeps commas in a bare URL', () => {
  assert.deepEqual(parseRecordings('https://example.com/watch?a=1,2'), [
    { label: '', url: 'https://example.com/watch?a=1,2' }
  ]);
});

test('reads quoted event ids and recording values', () => {
  const line = '"2025-06-27-The Perl & Raku Conference in Greenville, SC 2025",attendees:300,recording:"[Day 1, Monday](https://youtu.be/AAA) | https://youtu.be/BBB"';
  assert.deepEqual(splitMetadataLine(line), {
    eventId: '2025-06-27-The Perl & Raku Conference in Greenville, SC 2025',
    fields: ['attendees:300', 'recording:[Day 1, Monday](https://youtu.be/AAA) | https://youtu.be/BBB']
  });
});

test('a doubled quote is a quote', () => {
  assert.equal(splitMetadataLine('"2026-01-01-The ""Big"" One, 2026",attendees:5').eventId, '2026-01-01-The "Big" One, 2026');
});

test('quotes inside an unquoted event id are kept', () => {
  assert.equal(splitMetadataLine('2026-01-01-The "Big" One,attendees:5').eventId, '2026-01-01-The "Big" One');
});

test('reads a field with a space before its key', () => {
  assert.deepEqual(splitMetadataLine('2026-01-01-Example, attendees:5'), { eventId: '2026-01-01-Example', fields: [' attendees:5'] });
});

test('keeps the trailing space of a tag row id, because the event name has it too', () => {
  assert.equal(splitEventRow('2025-11-21-Web Directions Next ,topic:web-development', ['topic']).eventId, '2025-11-21-Web Directions Next ');
});

test('warns about a quote that is never closed', (t) => {
  const warn = t.mock.method(console, 'warn', () => {});
  splitMetadataLine('"2026-01-01-Example, attendees:5');
  assert.equal(warn.mock.callCount(), 1);
  assert.match(warn.mock.calls[0].arguments[0], /2026-01-01-Example/);
});

test('finds the event id of a tag row, quoted or not', () => {
  const keys = ['tech', 'topic', 'language'];
  const expected = { eventId: '2026-10-23-DevFest Troy, NY 2026', fields: ['tech:python', 'language:english'] };
  assert.deepEqual(splitEventRow('2026-10-23-DevFest Troy, NY 2026,tech:python,language:english', keys), expected);
  assert.deepEqual(splitEventRow('"2026-10-23-DevFest Troy, NY 2026",tech:python,language:english', keys), expected);
});
