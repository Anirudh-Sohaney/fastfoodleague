import { test } from 'node:test';
import { mkdtempSync, readdirSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { createServer } from 'node:net';

const bin = process.env.PG_BIN ?? '/opt/homebrew/opt/postgresql@17/bin';
const run = (name, args, input) => {
  const result = spawnSync(join(bin, name), args, { input, encoding: 'utf8', maxBuffer: 8 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(`${name}: ${result.stderr || result.error}\n${result.stdout}`);
  return result.stdout;
};
test('all migrations and Supabase authorization / social scenarios on isolated PG17', async () => {
  const server = createServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise((resolve) => server.close(resolve));
  const dir = mkdtempSync(join(tmpdir(), 'ffl-pg-'));
  let started = false;
  const sql = (input) =>
    run('psql', ['-h', '127.0.0.1', '-p', String(port), '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-X', '-q'], input);
  try {
    run('initdb', ['-D', dir, '-A', 'trust', '--no-locale', '--encoding=UTF8']);
    run('pg_ctl', [
      '-D',
      dir,
      '-l',
      join(dir, 'server.log'),
      '-o',
      `-p ${port} -h 127.0.0.1 -k ${dir} -c wal_level=logical`,
      '-w',
      'start',
    ]);
    started = true;
    sql(`create role anon; create role authenticated; create role service_role bypassrls;
      create schema auth; create table auth.users(id uuid primary key, email text);
      create function auth.uid() returns uuid language sql stable as
        $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
      grant usage on schema auth to anon,authenticated,service_role;
      grant execute on function auth.uid() to anon,authenticated,service_role;
      create publication supabase_realtime;`);
    for (const file of readdirSync('supabase/migrations')
      .filter((f) => f.endsWith('.sql'))
      .sort()) {
      sql(readFileSync(join('supabase/migrations', file), 'utf8'));
    }
    sql(readFileSync(new URL('./social-scenarios.sql', import.meta.url), 'utf8'));
    sql(readFileSync(new URL('./badge-scenarios.sql', import.meta.url), 'utf8'));
    sql(readFileSync(new URL('./receipt-scenarios.sql', import.meta.url), 'utf8'));
    sql(readFileSync(new URL('./chat-scenarios.sql', import.meta.url), 'utf8'));
    // Check SQL identity against the shared TypeScript module on aliases and edge spellings.
    const { chainKey, chainName, KNOWN } = await import('../src/lib/chains.ts');
    const names = KNOWN.flatMap(([display, ...aliases]) => [
      display,
      ...aliases,
      display.toUpperCase() + ' #1234',
      display + ' Restaurant 0417',
    ]).concat([
      'Café & Grill #42',
      'cafe and grill',
      'Jack in the Box',
      'Taco Bell Cantina Downtown',
      'Wendy’s old fashioned hamburgers',
      '5 Guys',
      'Mystery Shop 123',
      '   Mystery   Shop   ',
    ]);
    const quote = (v) => "'" + v.replaceAll("'", "''") + "'";
    sql(
      names
        .map(
          (name) =>
            `do $$ begin if not exists(select 1 from private.chain_identity(${quote(name)}) where key=${quote(chainKey(name))} and display=${quote(chainName(name))}) then raise exception 'chain mismatch: %',${quote(name)}; end if; end $$;`,
        )
        .join('\n'),
    );
  } finally {
    if (started) run('pg_ctl', ['-D', dir, '-m', 'immediate', '-w', 'stop']);
    rmSync(dir, { recursive: true, force: true });
  }
});
