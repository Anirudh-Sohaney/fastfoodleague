import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkMessage } from '../supabase/functions/_shared/filter.ts';

test('chat filter refuses slurs, including disguised ones', () => {
  for (const text of ['ur a f4ggot', 'n i g g a', 'N.I.G.G.E.R', 'stop being a retard', 'kys', 'go kill yourself',
    'go k i l l your self', 'you fag']) {
    assert.equal(checkMessage(text), 'slur', text);
  }
});

test('chat filter refuses contact info', () => {
  for (const text of ['add me on snap', 'snapchat is jake22', 'my number is 479-555-0123', 'call 4 7 9 5 5 5 0 1 2 3',
    'go to www.example.org', 'https://x.co/abc', 'check out sketchy.xyz', 'email me jake@example.com', 'whats app me',
    'site dot com no wait sketchy(dot)com']) {
    assert.equal(checkMessage(text), 'contact', text);
  }
});

test('chat filter lets normal friend talk through', () => {
  for (const text of ['taco bell at 2am again?? 💀', 'damn you passed me', 'that was a shit order lol',
    'I moved to Nigeria last year', 'fire retardant suit', 'the sky’s the limit', 'I spent $1,234.56 this month',
    'meet at 12:30 on 12/20', 'you are killing it this week', 'ok', 'Snap, I forgot my wallet', 'sunni grad party',
    '1284 points']) {
    assert.equal(checkMessage(text), '', text);
  }
});
