// A change to a separate script or stylesheet reaches every open document of its root, on both
// lanes, and nothing outside the root.
const { createRootLive } = require('../../src/main/utils/root-live');

const connection = () => {
  const writes = [];
  return { writes, write: (chunk) => { writes.push(String(chunk)); return true; }, on() {}, end() {} };
};

const noticesOf = (res) => res.writes
  .map((chunk) => chunk.split('\n').find((line) => line.startsWith('data: ')))
  .filter(Boolean)
  .map((line) => JSON.parse(line.slice('data: '.length)))
  .filter((payload) => payload.data && payload.data.kind === 'file-changed');

// Fails if the fan-out misses a lane or a document, crosses into another root, or sends a disk
// path instead of the URL path.
test('every open document of the root hears about a changed script, on both lanes', () => {
  const live = createRootLive({ id: 'root-fc', kind: 'team' });
  const other = createRootLive({ id: 'root-fc-other', kind: 'team' });
  const editor = connection();
  const viewer = connection();
  const stranger = connection();
  live.subscribe('index.html', editor, { lane: 'live' });
  live.subscribe('notes/page.html', viewer, { lane: 'saved' });
  other.subscribe('index.html', stranger, { lane: 'live' });

  live.notifyFileChanged('demos/edit kit.js', { change: 'change', stamp: '1733456789123' });

  for (const res of [editor, viewer]) {
    const notices = noticesOf(res);
    expect(notices).toHaveLength(1);
    expect(notices[0]).toMatchObject({
      type: 'notification', msgType: 'info', msg: 'A file this page uses changed, so reload to get the update.',
      data: { kind: 'file-changed', path: '/demos/edit%20kit.js', change: 'change', stamp: '1733456789123' },
    });
  }
  expect(noticesOf(stranger)).toHaveLength(0);

  live.unsubscribe('index.html', editor);
  live.unsubscribe('notes/page.html', viewer);
  other.unsubscribe('index.html', stranger);
});

// Fails if a closed tab's channel is still notified (a notice into an empty channel is recorded for
// replay against a document nobody has open).
test('a document whose last tab closed is not notified', () => {
  const live = createRootLive({ id: 'root-fc-closed', kind: 'team' });
  const tab = connection();
  live.subscribe('index.html', tab, { lane: 'live' });
  live.unsubscribe('index.html', tab);
  const spy = jest.spyOn(require('livesync-hyperclay').liveSync, 'notify');
  live.notifyFileChanged('app.css', { change: 'change', stamp: '1' });
  expect(spy).not.toHaveBeenCalled();
  spy.mockRestore();
  expect(noticesOf(tab)).toHaveLength(0);
});
