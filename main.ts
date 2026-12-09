// A working entry for a make.fun boost-posts bounty (Node 22, standard library only): it validates POSTS.json
// from the repository root, copies it to /output/POSTS.json, and also writes a small deterministic summary to
// /output/posts.summary.json. The entry is the posts themselves: posts of your own on X, all from one account,
// each quoting or replying directly to a different one of make.fun's newest posts on x.com/makefunai, make.fun
// or @makefunai and your play code in each one's own words; the house reads POSTS.json from the repository, and
// their reposts, quotes and likes from X. Nothing this program writes is scored — the validation here only
// catches a malformed list before the house refuses it, and the summary is a human-readable record of what was
// handed in. The house writes /output/posts.counts.json itself after the program runs; this program never
// touches that file.
//
// Outside the grader's container, MAKEFUN_BOT_DIR and MAKEFUN_OUTPUT_DIR stand in for /bot and /output:
//   mkdir -p out && MAKEFUN_BOT_DIR=. MAKEFUN_OUTPUT_DIR=out node main.ts

import { copyFileSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? '/bot';
const OUTPUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

// One post address: https://x.com/<handle>/status/<digits>. Handles on X are 1-15 word characters;
// the status id is digits only.
const POST_URL = /^https:\/\/x\.com\/([A-Za-z0-9_]{1,15})\/status\/(\d+)$/;

function fail(message: string): never {
  console.error(`POSTS.json is invalid: ${message}`);
  process.exit(1);
}

const postsPath = join(BOT_DIR, 'POSTS.json');
let raw: string;
try {
  raw = readFileSync(postsPath, 'utf8');
} catch (err) {
  console.error(`POSTS.json could not be read from ${BOT_DIR}: ${(err as Error).message}`);
  process.exit(1);
}

let data: unknown;
try {
  data = JSON.parse(raw);
} catch (err) {
  fail(`not valid JSON (${(err as Error).message})`);
}

if (typeof data !== 'object' || data === null || Array.isArray(data) || !('posts' in data)) {
  fail('top level must be an object of the form {"posts": [...]}');
}
const posts = (data as { posts: unknown }).posts;
if (!Array.isArray(posts)) {
  fail('"posts" must be an array of post URLs');
}
if (posts.length < 1 || posts.length > 4) {
  fail(`"posts" must hold 1 to 4 entries, got ${posts.length}`);
}

const handles = new Set<string>();
const ids = new Set<string>();
posts.forEach((entry, i) => {
  if (typeof entry !== 'string') {
    fail(`posts[${i}] is not a string: ${JSON.stringify(entry)}`);
  }
  const match = POST_URL.exec(entry);
  if (!match) {
    fail(`posts[${i}] is not a valid X post URL (expected https://x.com/<handle>/status/<digits>): ${entry}`);
  }
  const [, handle, id] = match;
  handles.add(handle);
  if (ids.has(id)) {
    fail(`posts[${i}] repeats status id ${id}`);
  }
  ids.add(id);
  console.log(`validated post ${i + 1}/${posts.length}: @${handle} status ${id}`);
});
if (handles.size !== 1) {
  fail(`all posts must come from one X account, found ${handles.size}: ${[...handles].join(', ')}`);
}
const handle = [...handles][0];

mkdirSync(OUTPUT_DIR, { recursive: true });
try {
  copyFileSync(postsPath, join(OUTPUT_DIR, 'POSTS.json'));
} catch (err) {
  console.error(`POSTS.json could not be copied from ${BOT_DIR}: ${(err as Error).message}`);
  process.exit(1);
}

// Deterministic summary of what was handed in. It keeps the validated URLs themselves, not just
// their ids, so the record stands on its own without cross-referencing POSTS.json. Never
// posts.counts.json: the house writes that file itself after this program runs, from its own
// reading of the posts.
const summary = {
  count: posts.length,
  handle,
  ids: [...ids],
  posts: [...(posts as string[])],
};
writeFileSync(join(OUTPUT_DIR, 'posts.summary.json'), `${JSON.stringify(summary, null, 2)}\n`, 'utf8');
console.log(`validated ${posts.length} post(s) from @${handle}; wrote POSTS.json and posts.summary.json to ${OUTPUT_DIR}`);
