const test = require('node:test');
const assert = require('node:assert/strict');
const { findSimilarEvents } = require('./duplicateEvents');

const line = (content, month = 10, year = '2026') => ({ content, month, year });
const contents = (lines) => findSimilarEvents(lines).map((group) => group.map((event) => event.content));

test('finds a range and a second entry on its last day', () => {
  const range = '* 7-8: [OpenFest 2026](https://openfest.org/2026/en) - Sofia (Bulgaria)';
  const lastDay = '* 8: [OpenFest 2026](https://www.openfest.org/2026/bg/) - Sofia (Bulgaria)';
  assert.deepEqual(contents([line(range), line(lastDay)]), [[range, lastDay]]);
});

test('ignores the year, word order, case, accents and punctuation of the name', () => {
  for (const [first, second] of [
    ['DevFest 2026 Malta', 'DevFest Malta 2026'],
    ['Nerdearla México 2026', 'Nerdearla Mexico'],
    ['GHI CON', 'GHI-Con 2026'],
    ['GDG Addis DevFest ’26', "GDG Addis DevFest'26"],
  ]) {
    const lines = [first, second].map((name) => line(`* 7: [${name}](https://example.com) - Online`));
    assert.equal(findSimilarEvents(lines).length, 1, `${first} / ${second}`);
  }
});

test('finds an event that continues in the next month', () => {
  const lines = [
    line("* 29-02/07: [AI Engineer World's Fair 2026](https://example.com) - San Francisco, CA (USA)", 5),
    line("* 2: [AI Engineer World's Fair 2026](https://example.com) - San Francisco, CA (USA)", 6),
  ];
  assert.equal(findSimilarEvents(lines).length, 1);
});

test('reports three entries of the same event once', () => {
  const lines = ['18-20', '18-20', '20'].map((date) => line(`* ${date}: [Nerdearla](https://example.com) - Mexico City (Mexico)`));
  assert.deepEqual(findSimilarEvents(lines).map((group) => group.length), [3]);
});

test('accepts other dates, places and names', () => {
  assert.deepEqual(
    findSimilarEvents([
      line('* 10: [InfoQ Live](https://example.com) - Online', 5),
      line('* 14: [InfoQ Live](https://example.com) - Online', 6),
      line('* 7: [DevFest](https://example.com) - Lyon (France)'),
      line('* 7: [DevFest](https://example.com) - Paris (France)'),
      line('* 7: [Python Day](https://example.com) - Paris (France)'),
      line('* 7: [Java Day](https://example.com) - Paris (France)'),
      line('* 12: [KubeCon](https://example.com) - London (UK)'),
      line('* 12: [KubeCon](https://example.com) - London (UK)', 10, '2025'),
    ]),
    []
  );
});
