import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';
import { HOLD_LABEL, releaseGate } from './lib/release-gate.mjs';

// Run by App (development) once dev has this commit: prints `gate=auto|approval|none` for $GITHUB_OUTPUT, which picks the
// environment App (production) releases it in (rules in lib/release-gate.mjs, docs/plans/production-deploy.md).
// Needs the whole history (fetch-depth: 0) and GH_TOKEN. A gate of approval needs the production-approval environment to
// have a required reviewer: without one it would release with no one asked, so this fails instead and nothing is released.
const head = process.env.GITHUB_SHA;
const repo = process.env.GITHUB_REPOSITORY;
const site = process.env.PRODUCTION_URL ?? 'https://paibot.app';
const APPROVAL_ENVIRONMENT = 'production-approval';
// More pull requests than this to look through is a release large enough to ask about anyway.
const MAX_COMMITS = 100;
if (!head || !repo) throw new Error('GITHUB_SHA and GITHUB_REPOSITORY are required');

const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
const gh = path => JSON.parse(execFileSync('gh', ['api', path], { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 }));

let deployed = null;
let files = [];
const held = new Set();
const notes = [];
try {
  const response = await fetch(`${site}/robots.txt?release-check=${Date.now()}`, { redirect: 'manual' });
  await response.body?.cancel();
  const version = response.headers.get('x-app-version');
  if (!/^[0-9a-f]{40}$/.test(version ?? '')) throw new Error(`${site} sent no commit as X-App-Version (${response.status} ${version})`);
  const ancestor = (a, b) => { try { execFileSync('git', ['merge-base', '--is-ancestor', a, b], { stdio: 'ignore' }); return true; } catch { return false; } };
  // Production already has this commit, in a newer release: releasing it would take production back.
  if (version !== head && ancestor(head, version)) {
    console.error(`Production serves ${version}, which already has ${head}.`);
    console.log('gate=none');
    process.exit(0);
  }
  if (!ancestor(version, head)) throw new Error(`${version}, which production serves, is not in ${head}'s history`);
  const commits = git('rev-list', `${version}..${head}`).split('\n').filter(Boolean);
  if (commits.length > MAX_COMMITS) throw new Error(`${commits.length} commits since ${version}`);
  files = git('diff', '--name-only', '--no-renames', version, head).split('\n').filter(Boolean);
  for (const commit of commits) {
    for (const pull of gh(`repos/${repo}/commits/${commit}/pulls`)) {
      if (pull.labels.some(label => label.name === HOLD_LABEL)) held.add(pull.number);
    }
  }
  deployed = version;
} catch (error) {
  notes.push(error.message);
}

const { gate, reasons } = releaseGate({ head, deployed, files, held: [...held].sort((a, b) => a - b) });
if (gate === 'approval') {
  let rules = [];
  try {
    rules = gh(`repos/${repo}/environments/${APPROVAL_ENVIRONMENT}`).protection_rules ?? [];
  } catch (error) {
    notes.push(error.message);
  }
  if (!rules.some(rule => rule.type === 'required_reviewers' && rule.reviewers?.length)) {
    console.error(`::error::${APPROVAL_ENVIRONMENT} has no required reviewer, so this release is not made (${reasons.join('; ')}). Run App (production) by hand.`);
    process.exit(1);
  }
}
const summary = [
  `### Release to production: ${gate}`,
  '',
  `Production serves ${deployed ?? 'an unknown commit'}; this is ${head}.`,
  ...reasons.map(reason => `- ${reason}`),
  ...notes.map(note => `- (${note})`),
  ...(gate === 'auto' ? ['- nothing held: released with no approval'] : []),
].join('\n');
console.error(summary);
if (process.env.GITHUB_STEP_SUMMARY) appendFileSync(process.env.GITHUB_STEP_SUMMARY, `${summary}\n`);
console.log(`gate=${gate}`);
