import assert from 'node:assert/strict';
import { test } from 'node:test';
import { snapshotExtras } from '../src/data/snapshotExtras.ts';

const candidate = { id: 'candidate', username: 'rival', avatar_tone: 'ink' };
const record = { wins: 1, losses: 2 };
const avatar = { id: 'friend', avatar_path: 'friend/a.jpg' };
const legacy = { cards: [], candidates: [candidate], records: {} };
const upgraded = { ...legacy, avatars: [avatar], records: { candidate: record } };

function fixture() {
  const calls = [];
  const controller = new AbortController();
  const signed = new Map();
  const client = {
    rpc(name, args) {
      calls.push([name, args?.ids]);
      return {
        abortSignal(signal) {
          assert.equal(signal, controller.signal);
          const data = { rivalry_records: { candidate: record }, public_cards: [], friend_avatars: [avatar] };
          return { data: data[name], error: null };
        },
      };
    },
    storage: {
      from(bucket) {
        assert.equal(bucket, 'avatars');
        return {
          async createSignedUrls(paths) {
            calls.push(['sign', paths]);
            return { data: paths.map((path) => ({ path, signedUrl: 'signed' })) };
          },
        };
      },
    },
  };
  const load = (snapshot, ids = []) => snapshotExtras(client, snapshot, ids, signed, controller.signal);
  return { calls, load, controller, signed, client };
}

test('legacy league and combined snapshot return the same records and photos, without empty queries', async () => {
  const { load, calls } = fixture();
  const original = await load(legacy);
  assert.deepEqual(calls.splice(0), [
    ['rivalry_records', ['candidate']], ['friend_avatars', undefined], ['sign', [avatar.avatar_path]],
  ]);
  assert.deepEqual(await load(upgraded), original);
  assert.deepEqual(calls, []);
  assert.equal((await load({ ...upgraded, avatars: [] })).faces.size, 0, 'a cached URL cannot restore revoked access');
  assert.deepEqual(calls, []);
});

test('only unresolved searched IDs need follow-up reads and absent cards stay absent', async () => {
  const { load, calls } = fixture();
  const result = await load({ ...upgraded, avatars: [] }, ['candidate', 'hidden']);
  assert.deepEqual(calls, [['rivalry_records', ['hidden']], ['public_cards', ['hidden']]]);
  assert.deepEqual(result.cards, []);
  assert.deepEqual(result.records, upgraded.records);
});

test('aborting a stalled signing request releases the snapshot and discards late URLs', async () => {
  const { load, controller, signed, client } = fixture();
  const signing = Promise.withResolvers();
  client.storage.from = () => ({ createSignedUrls: () => signing.promise });
  const pending = load(upgraded);
  controller.abort();
  assert.equal((await pending).faces.size, 0);
  signing.resolve({ data: [{ path: avatar.avatar_path, signedUrl: 'late' }] });
  await signing.promise;
  assert.equal(signed.size, 0);
});
