#!/usr/bin/env node
/**
 * Shadow Egg Incubator — Commit-driven & Interactive GitHub Profile Pet Engine
 * Zero external runtime dependencies (Node.js 20+ native fetch).
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');
const EGG_DIR = path.join(ROOT, 'egg');
const STATE_PATH = path.join(EGG_DIR, 'state.json');

const OWNER = process.env.EGG_OWNER || 'ulqrix';
const REPO = process.env.GITHUB_REPOSITORY || `${OWNER}/${OWNER}`;
const TOKEN = process.env.GITHUB_TOKEN || '';
const EVENT_NAME = process.env.EVENT_NAME || 'manual';
const ISSUE_TITLE = (process.env.ISSUE_TITLE || '').trim();
const ISSUE_NUMBER = process.env.ISSUE_NUMBER ? Number(process.env.ISSUE_NUMBER) : null;
const ISSUE_ACTOR = (process.env.ISSUE_ACTOR || OWNER).trim();
const DISPATCH_ACTION = (process.env.DISPATCH_ACTION || '').trim().toLowerCase();

const STAGES = [
  {
    id: 0,
    minXp: 0,
    nextXp: 100,
    rank: 'E',
    name: 'Shadow Egg',
    subtitle: 'Trứng Bóng Đêm',
    short: 'EGG',
    quotes: [
      '*wobble...* Warm me with commits!',
      'Faint mana pulses inside the shell...',
      'Waiting for your next git push...',
    ],
  },
  {
    id: 1,
    minXp: 100,
    nextXp: 250,
    rank: 'D',
    name: 'Cracking Egg',
    subtitle: 'Trứng Đang Nứt',
    short: 'CRACK',
    quotes: [
      '*CRACK!* Glowing eyes peek out!',
      'Almost hatching! Push a few commits!',
      'Arcane sparks leak from the shell!',
    ],
  },
  {
    id: 2,
    minXp: 250,
    nextXp: 550,
    rank: 'C',
    name: 'Shadow Kit',
    subtitle: 'Mèo Bóng Đêm',
    short: 'KIT',
    quotes: [
      'Meow~ Hatched into the shadow realm!',
      'Purring happily beside your code!',
      'Feed me fresh commits & mana!',
    ],
  },
  {
    id: 3,
    minXp: 550,
    nextXp: 1100,
    rank: 'B',
    name: 'Abyssal Familiar',
    subtitle: 'Linh Thú Hắc Ám',
    short: 'FAMILIAR',
    quotes: [
      'Shadow aura growing stronger...',
      'Guarding your repositories day & night.',
      'Ready to raid the next dungeon!',
    ],
  },
  {
    id: 4,
    minXp: 1100,
    nextXp: 2200,
    rank: 'A',
    name: 'Shadow Wyvern',
    subtitle: 'Ấu Long Bóng Đêm',
    short: 'WYVERN',
    quotes: [
      'Wings unfurled over the commit graph!',
      'Breathing violet flames of clean code.',
      'One step away from Monarch form!',
    ],
  },
  {
    id: 5,
    minXp: 2200,
    nextXp: 2200,
    rank: 'S',
    name: 'Sovereign Dragon',
    subtitle: 'Hắc Long Đế Vương',
    short: 'MONARCH',
    quotes: [
      'ARISE! Final Monarch form achieved!',
      'Ruler of the Shadow Repository.',
      'All bugs tremble before the Sovereign.',
    ],
  },
];

const ACTIONS = {
  warm: {
    label: 'Warm Egg',
    verb: 'warmed',
    emoji: '🔥',
    deltaXp: 20,
    warmth: 35,
    energy: 5,
    bond: 10,
  },
  feed: {
    label: 'Feed Mana',
    verb: 'fed',
    emoji: '🍖',
    deltaXp: 15,
    warmth: 5,
    energy: 40,
    bond: 10,
  },
  pet: {
    label: 'Pet Familiar',
    verb: 'petted',
    emoji: '✨',
    deltaXp: 10,
    warmth: 10,
    energy: 0,
    bond: 35,
  },
};

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function escapeXml(str) {
  return String(str)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&apos;');
}

function safeActor(actor) {
  const cleaned = String(actor || OWNER).replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 39);
  return cleaned || OWNER;
}

function loadState() {
  if (fs.existsSync(STATE_PATH)) {
    return JSON.parse(fs.readFileSync(STATE_PATH, 'utf8'));
  }
  const now = new Date().toISOString();
  return {
    owner: OWNER,
    name: 'UMBRA',
    bornAt: now,
    baselineContributions: 0,
    bonusXp: 0,
    warmth: 88,
    energy: 85,
    bond: 82,
    interactions: { warm: 0, feed: 0, pet: 0 },
    recentLog: [{ actor: OWNER, action: 'adopt', at: now, deltaXp: 30 }],
    cooldowns: {},
    lastUpdatedAt: now,
    lastStats: {
      calendarTotal: 0,
      commits: 0,
      prs: 0,
      issues: 0,
      reviews: 0,
      streakDays: 0,
      daysSinceLastCommit: 0,
    },
  };
}

async function fetchGitHubStats(login) {
  if (!TOKEN) {
    console.log('[egg] No GITHUB_TOKEN set; using cached stats.');
    return null;
  }

  const query = `
    query($login: String!) {
      user(login: $login) {
        contributionsCollection {
          totalCommitContributions
          totalPullRequestContributions
          totalIssueContributions
          totalPullRequestReviewContributions
          contributionCalendar {
            totalContributions
            weeks {
              contributionDays {
                date
                contributionCount
              }
            }
          }
        }
      }
    }
  `;

  try {
    const res = await fetch('https://api.github.com/graphql', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${TOKEN}`,
        'Content-Type': 'application/json',
        'User-Agent': 'ulqrix-shadow-egg',
      },
      body: JSON.stringify({ query, variables: { login } }),
    });

    if (!res.ok) {
      console.warn(`[egg] GraphQL HTTP ${res.status}`);
      return null;
    }

    const json = await res.json();
    const cc = json?.data?.user?.contributionsCollection;
    if (!cc) {
      console.warn('[egg] Unexpected GraphQL payload:', JSON.stringify(json?.errors || {}));
      return null;
    }

    const days = cc.contributionCalendar.weeks
      .flatMap((w) => w.contributionDays)
      .sort((a, b) => a.date.localeCompare(b.date));

    // Calculate streak & days since last contribution (using UTC+7 date boundary)
    const nowUtc7 = new Date(Date.now() + 7 * 3600 * 1000);
    const todayStr = nowUtc7.toISOString().slice(0, 10);

    let lastActiveDate = null;
    for (let i = days.length - 1; i >= 0; i--) {
      if (days[i].date <= todayStr && days[i].contributionCount > 0) {
        lastActiveDate = days[i].date;
        break;
      }
    }

    let daysSinceLastCommit = 0;
    if (lastActiveDate) {
      const tToday = Date.parse(`${todayStr}T00:00:00Z`);
      const tLast = Date.parse(`${lastActiveDate}T00:00:00Z`);
      daysSinceLastCommit = Math.max(0, Math.round((tToday - tLast) / 86400000));
    } else {
      daysSinceLastCommit = 7;
    }

    // Current streak (counting back from today, or yesterday if today has 0 so far)
    let streakDays = 0;
    const relevantDays = days.filter((d) => d.date <= todayStr);
    let idx = relevantDays.length - 1;
    if (idx >= 0 && relevantDays[idx].contributionCount === 0) {
      idx--;
    }
    while (idx >= 0 && relevantDays[idx].contributionCount > 0) {
      streakDays++;
      idx--;
    }

    return {
      calendarTotal: cc.contributionCalendar.totalContributions,
      commits: cc.totalCommitContributions,
      prs: cc.totalPullRequestContributions,
      issues: cc.totalIssueContributions,
      reviews: cc.totalPullRequestReviewContributions,
      streakDays,
      daysSinceLastCommit,
    };
  } catch (err) {
    console.warn('[egg] GraphQL fetch failed:', err.message);
    return null;
  }
}

async function commentAndCloseIssue(issueNumber, body) {
  if (!TOKEN || !issueNumber) return;
  const headers = {
    Authorization: `Bearer ${TOKEN}`,
    Accept: 'application/vnd.github+json',
    'Content-Type': 'application/json',
    'User-Agent': 'ulqrix-shadow-egg',
  };

  try {
    await fetch(`https://api.github.com/repos/${REPO}/issues/${issueNumber}/comments`, {
      method: 'POST',
      headers,
      body: JSON.stringify({ body }),
    });
    await fetch(`https://api.github.com/repos/${REPO}/issues/${issueNumber}`, {
      method: 'PATCH',
      headers,
      body: JSON.stringify({ state: 'closed', state_reason: 'completed' }),
    });
  } catch (err) {
    console.warn('[egg] Could not comment/close issue:', err.message);
  }
}

function getStage(totalXp) {
  let stage = STAGES[0];
  for (const s of STAGES) {
    if (totalXp >= s.minXp) stage = s;
  }
  return stage;
}

function getMood(state, stage) {
  const { warmth, energy, bond } = state;
  const avg = (warmth + energy + bond) / 3;
  if (warmth < 35) return { code: 'COLD', label: 'CHILLY', emoji: '❄️', accentKey: 'cyan', speech: stage.id < 2 ? '*shiver...* Warm the egg!' : 'Brrr... need warmth!' };
  if (energy < 35) return { code: 'HUNGRY', label: 'HUNGRY', emoji: '🍖', accentKey: 'gold', speech: 'Stomach rumbling for mana...' };
  if (bond < 35) return { code: 'LONELY', label: 'SLEEPY', emoji: '💤', accentKey: 'muted', speech: 'Zzz... come pet me soon...' };
  if (avg >= 85) return { code: 'AWAKENED', label: 'RADIANT', emoji: '⚡', accentKey: 'green', speech: stage.quotes[0] };
  if (avg >= 62) return { code: 'HAPPY', label: 'HAPPY', emoji: '✨', accentKey: 'lavender', speech: stage.quotes[1] };
  return { code: 'COZY', label: 'COZY', emoji: '💜', accentKey: 'lavender', speech: stage.quotes[2] };
}

function renderCreatureSvg(stageId, palette, moodCode) {
  const isSleepy = moodCode === 'LONELY' || moodCode === 'COLD';
  const eyeGlow = palette.eyeGlow;
  const shellMain = palette.shellMain;
  const shellDark = palette.shellDark;
  const shellHighlight = palette.shellHighlight;
  const runeColor = palette.rune;
  const auraColor = palette.accent;
  const flameColor = palette.cyan;

  if (stageId === 0) {
    // Stage 0: Shadow Egg with glowing arcane runes & wobble
    return `
      <g transform="translate(135, 162)">
        <ellipse cx="0" cy="56" rx="46" ry="10" fill="${auraColor}" opacity="0.22" class="shadow-pulse"/>
        <g class="egg-wobble">
          <!-- Egg Body -->
          <path d="M 0 -58 C 34 -58 50 -14 48 18 C 46 44 26 54 0 54 C -26 54 -46 44 -48 18 C -50 -14 -34 -58 0 -58 Z"
                fill="url(#eggGrad)" stroke="${runeColor}" stroke-width="2.2"/>
          <!-- Inner highlight -->
          <path d="M -18 -40 C -28 -22 -32 4 -26 24" fill="none" stroke="${shellHighlight}" stroke-width="4" stroke-linecap="round" opacity="0.35"/>
          <!-- Arcane Runes on shell -->
          <g stroke="${runeColor}" stroke-width="1.8" fill="none" opacity="0.9" class="rune-glow">
            <path d="M 0 -30 L 10 -14 L 0 2 L -10 -14 Z"/>
            <circle cx="0" cy="-14" r="3.2" fill="${eyeGlow}" stroke="none"/>
            <path d="M -24 6 L -14 14 L -22 24"/>
            <path d="M 24 6 L 14 14 L 22 24"/>
            <path d="M -12 34 Q 0 26 12 34"/>
          </g>
          <!-- Shell spots -->
          <ellipse cx="22" cy="-22" rx="5" ry="7" transform="rotate(-18 22 -22)" fill="${shellDark}" opacity="0.55"/>
          <ellipse cx="-26" cy="-8" rx="4" ry="6" transform="rotate(14 -26 -8)" fill="${shellDark}" opacity="0.55"/>
        </g>
      </g>`;
  }

  if (stageId === 1) {
    // Stage 1: Cracking Egg with glowing eyes peeking out
    return `
      <g transform="translate(135, 162)">
        <ellipse cx="0" cy="56" rx="48" ry="10" fill="${auraColor}" opacity="0.28" class="shadow-pulse"/>
        <g class="egg-shake">
          <!-- Glowing core leak -->
          <ellipse cx="0" cy="-4" rx="28" ry="18" fill="${flameColor}" opacity="0.22" class="rune-glow"/>
          <!-- Bottom Shell -->
          <path d="M -47 6 L -30 -4 L -16 8 L 0 -6 L 16 8 L 30 -3 L 47 6 C 48 36 28 54 0 54 C -28 54 -48 36 -47 6 Z"
                fill="url(#eggGrad)" stroke="${runeColor}" stroke-width="2.2"/>
          <!-- Top Shell (slightly lifted) -->
          <g class="shell-lid">
            <path d="M 0 -60 C 32 -60 46 -26 46 -4 L 30 -14 L 16 -3 L 0 -17 L -16 -3 L -30 -14 L -46 -4 C -46 -26 -32 -60 0 -60 Z"
                  fill="url(#eggGrad)" stroke="${runeColor}" stroke-width="2.2"/>
            <path d="M -16 -44 C -24 -32 -28 -20 -26 -12" fill="none" stroke="${shellHighlight}" stroke-width="3.5" stroke-linecap="round" opacity="0.35"/>
          </g>
          <!-- Peeking glowing eyes inside crack -->
          <g class="eye-blink">
            <ellipse cx="-11" cy="-2" rx="4.5" ry="${isSleepy ? '1.8' : '3.6'}" fill="${eyeGlow}"/>
            <ellipse cx="11" cy="-2" rx="4.5" ry="${isSleepy ? '1.8' : '3.6'}" fill="${eyeGlow}"/>
            <circle cx="-10" cy="-3" r="1.2" fill="#ffffff"/>
            <circle cx="12" cy="-3" r="1.2" fill="#ffffff"/>
          </g>
          <!-- Crack glow lines -->
          <path d="M -16 8 L -10 24 L -18 34 M 16 8 L 22 22" fill="none" stroke="${flameColor}" stroke-width="1.8" stroke-linecap="round" class="rune-glow"/>
        </g>
      </g>`;
  }

  if (stageId === 2) {
    // Stage 2: Shadow Kit (Cute badass shadow cat hatchling + cracked eggshell)
    return `
      <g transform="translate(135, 166)">
        <ellipse cx="0" cy="52" rx="48" ry="10" fill="${auraColor}" opacity="0.28" class="shadow-pulse"/>
        <!-- Broken shell pieces -->
        <path d="M -64 46 L -50 32 L -40 44 L -32 36 L -28 50 Q -48 56 -64 46 Z" fill="${shellDark}" stroke="${runeColor}" stroke-width="1.4" opacity="0.85"/>
        <path d="M 38 48 L 46 36 L 56 44 L 64 38 L 62 50 Q 50 54 38 48 Z" fill="${shellDark}" stroke="${runeColor}" stroke-width="1.4" opacity="0.85"/>
        <g class="float-idle">
          <!-- Wispy Shadow Tail -->
          <path d="M 28 24 C 52 22 60 -4 44 -16 C 36 -22 34 -8 40 -2 C 44 6 36 16 26 16 Z" fill="${auraColor}" opacity="0.85" class="tail-wag"/>
          <!-- Body -->
          <path d="M -28 38 C -34 10 -24 -8 0 -8 C 24 -8 34 10 28 38 C 20 46 -20 46 -28 38 Z" fill="url(#petGrad)" stroke="${runeColor}" stroke-width="2"/>
          <!-- Ears -->
          <path d="M -28 -18 L -34 -50 L -8 -32 Z" fill="${shellDark}" stroke="${runeColor}" stroke-width="2" stroke-linejoin="round"/>
          <path d="M 28 -18 L 34 -50 L 8 -32 Z" fill="${shellDark}" stroke="${runeColor}" stroke-width="2" stroke-linejoin="round"/>
          <path d="M -25 -24 L -28 -41 L -14 -31 Z" fill="${auraColor}" opacity="0.55"/>
          <path d="M 25 -24 L 28 -41 L 14 -31 Z" fill="${auraColor}" opacity="0.55"/>
          <!-- Head -->
          <ellipse cx="0" cy="-16" rx="33" ry="26" fill="url(#petGrad)" stroke="${runeColor}" stroke-width="2"/>
          <!-- Forehead mini rune -->
          <path d="M 0 -34 L 4 -27 L 0 -20 L -4 -27 Z" fill="${flameColor}" class="rune-glow"/>
          <!-- Eyes -->
          <g class="eye-blink">
            <ellipse cx="-13" cy="-14" rx="5.5" ry="${isSleepy ? '2' : '6'}" fill="${eyeGlow}"/>
            <ellipse cx="13" cy="-14" rx="5.5" ry="${isSleepy ? '2' : '6'}" fill="${eyeGlow}"/>
            <circle cx="-11.5" cy="-16" r="1.8" fill="#ffffff"/>
            <circle cx="14.5" cy="-16" r="1.8" fill="#ffffff"/>
          </g>
          <!-- Cute mouth & blush -->
          <path d="M -4 -5 Q 0 -1 4 -5" fill="none" stroke="${runeColor}" stroke-width="1.8" stroke-linecap="round"/>
          <ellipse cx="-21" cy="-7" rx="4" ry="2" fill="#f38ba8" opacity="0.45"/>
          <ellipse cx="21" cy="-7" rx="4" ry="2" fill="#f38ba8" opacity="0.45"/>
          <!-- Paws -->
          <ellipse cx="-14" cy="40" rx="8" ry="5" fill="${shellDark}" stroke="${runeColor}" stroke-width="1.5"/>
          <ellipse cx="14" cy="40" rx="8" ry="5" fill="${shellDark}" stroke="${runeColor}" stroke-width="1.5"/>
        </g>
      </g>`;
  }

  if (stageId === 3) {
    // Stage 3: Abyssal Familiar (Evolved mystic wolf/fox shadow beast with crescent crest)
    return `
      <g transform="translate(135, 166)">
        <ellipse cx="0" cy="52" rx="52" ry="10" fill="${auraColor}" opacity="0.32" class="shadow-pulse"/>
        <g class="float-idle">
          <!-- Floating Crescent Crest -->
          <path d="M -10 -66 A 12 12 0 1 0 10 -66 A 9 9 0 1 1 -10 -66 Z" fill="${flameColor}" class="rune-glow"/>
          <!-- Twin Shadow Flame Tails -->
          <path d="M 24 22 C 58 14 66 -22 46 -34 C 44 -14 38 -2 22 8 Z" fill="${auraColor}" opacity="0.85" class="tail-wag"/>
          <path d="M -24 22 C -58 14 -66 -22 -46 -34 C -44 -14 -38 -2 -22 8 Z" fill="${auraColor}" opacity="0.65" class="tail-wag"/>
          <!-- Shadow Cloak Body -->
          <path d="M -32 42 L -24 -4 L 24 -4 L 32 42 L 16 34 L 0 46 L -16 34 Z" fill="url(#petGrad)" stroke="${runeColor}" stroke-width="2" stroke-linejoin="round"/>
          <!-- Chest gem -->
          <polygon points="0,4 7,14 0,24 -7,14" fill="${flameColor}" class="rune-glow"/>
          <!-- Sharp Ears -->
          <path d="M -26 -24 L -38 -60 L -8 -36 Z" fill="${shellDark}" stroke="${runeColor}" stroke-width="2" stroke-linejoin="round"/>
          <path d="M 26 -24 L 38 -60 L 8 -36 Z" fill="${shellDark}" stroke="${runeColor}" stroke-width="2" stroke-linejoin="round"/>
          <!-- Head -->
          <path d="M -32 -20 C -34 -42 34 -42 32 -20 C 30 -2 14 6 0 6 C -14 6 -30 -2 -32 -20 Z" fill="url(#petGrad)" stroke="${runeColor}" stroke-width="2"/>
          <!-- Fierce Glowing Eyes -->
          <g class="eye-blink">
            <polygon points="-20,-22 -8,-18 -14,-13" fill="${eyeGlow}"/>
            <polygon points="20,-22 8,-18 14,-13" fill="${eyeGlow}"/>
          </g>
        </g>
      </g>`;
  }

  if (stageId === 4) {
    // Stage 4: Shadow Wyvern (Winged dragon with flapping wings)
    return `
      <g transform="translate(135, 168)">
        <ellipse cx="0" cy="52" rx="56" ry="10" fill="${auraColor}" opacity="0.34" class="shadow-pulse"/>
        <g class="float-idle">
          <!-- Left Wing -->
          <g class="wing-left">
            <path d="M -18 -4 L -78 -48 L -64 4 L -48 -10 L -42 18 L -20 12 Z" fill="${shellDark}" stroke="${runeColor}" stroke-width="2" stroke-linejoin="round"/>
            <path d="M -24 -2 L -66 -34 M -22 4 L -54 -4" stroke="${auraColor}" stroke-width="1.5" opacity="0.7"/>
          </g>
          <!-- Right Wing -->
          <g class="wing-right">
            <path d="M 18 -4 L 78 -48 L 64 4 L 48 -10 L 42 18 L 20 12 Z" fill="${shellDark}" stroke="${runeColor}" stroke-width="2" stroke-linejoin="round"/>
            <path d="M 24 -2 L 66 -34 M 22 4 L 54 -4" stroke="${auraColor}" stroke-width="1.5" opacity="0.7"/>
          </g>
          <!-- Dragon Body -->
          <path d="M -22 42 C -26 8 -20 -12 0 -12 C 20 -12 26 8 22 42 C 10 48 -10 48 -22 42 Z" fill="url(#petGrad)" stroke="${runeColor}" stroke-width="2"/>
          <polygon points="0,0 8,14 0,28 -8,14" fill="${flameColor}" class="rune-glow"/>
          <!-- Horns -->
          <path d="M -16 -40 L -32 -66 L -6 -44 Z" fill="${runeColor}"/>
          <path d="M 16 -40 L 32 -66 L 6 -44 Z" fill="${runeColor}"/>
          <!-- Head -->
          <path d="M -24 -24 C -24 -46 24 -46 24 -24 L 14 -6 L 0 -2 L -14 -6 Z" fill="url(#petGrad)" stroke="${runeColor}" stroke-width="2"/>
          <!-- Glowing Eyes -->
          <g class="eye-blink">
            <polygon points="-16,-26 -6,-22 -11,-18" fill="${eyeGlow}"/>
            <polygon points="16,-26 6,-22 11,-18" fill="${eyeGlow}"/>
          </g>
        </g>
      </g>`;
  }

  // Stage 5: Sovereign Shadow Dragon (Max Monarch Form with Crown & Halo)
  return `
    <g transform="translate(135, 168)">
      <ellipse cx="0" cy="54" rx="60" ry="11" fill="${auraColor}" opacity="0.4" class="shadow-pulse"/>
      <g class="float-idle">
        <!-- Monarch Halo Ring -->
        <circle cx="0" cy="-26" r="46" fill="none" stroke="#f9e2af" stroke-width="1.6" stroke-dasharray="8 6" opacity="0.75" class="halo-spin"/>
        <!-- Wings -->
        <g class="wing-left">
          <path d="M -18 -4 L -86 -56 L -70 8 L -52 -8 L -44 24 L -20 14 Z" fill="${shellDark}" stroke="${runeColor}" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M -24 -2 L -74 -42 M -22 6 L -58 2" stroke="${flameColor}" stroke-width="1.6" opacity="0.8"/>
        </g>
        <g class="wing-right">
          <path d="M 18 -4 L 86 -56 L 70 8 L 52 -8 L 44 24 L 20 14 Z" fill="${shellDark}" stroke="${runeColor}" stroke-width="2.2" stroke-linejoin="round"/>
          <path d="M 24 -2 L 74 -42 M 22 6 L 58 2" stroke="${flameColor}" stroke-width="1.6" opacity="0.8"/>
        </g>
        <!-- Body -->
        <path d="M -24 44 C -28 8 -22 -14 0 -14 C 22 -14 28 8 24 44 C 12 52 -12 52 -24 44 Z" fill="url(#petGrad)" stroke="${runeColor}" stroke-width="2.2"/>
        <polygon points="0,-2 10,14 0,30 -10,14" fill="${flameColor}" class="rune-glow"/>
        <!-- Golden Sovereign Crown -->
        <polygon points="-18,-50 -14,-68 -5,-56 0,-72 5,-56 14,-68 18,-50" fill="#f9e2af" stroke="#eab308" stroke-width="1.4" stroke-linejoin="round"/>
        <!-- Horns & Head -->
        <path d="M -18 -42 L -36 -64 L -8 -44 Z" fill="${runeColor}"/>
        <path d="M 18 -42 L 36 -64 L 8 -44 Z" fill="${runeColor}"/>
        <path d="M -25 -24 C -25 -48 25 -48 25 -24 L 15 -6 L 0 -1 L -15 -6 Z" fill="url(#petGrad)" stroke="${runeColor}" stroke-width="2.2"/>
        <!-- Sovereign Eyes -->
        <g class="eye-blink">
          <polygon points="-17,-26 -6,-22 -12,-17" fill="${flameColor}"/>
          <polygon points="17,-26 6,-22 12,-17" fill="${flameColor}"/>
        </g>
      </g>
    </g>`;
}

function renderSvg(state, totalXp, stage, mood, mode) {
  const isDark = mode === 'dark';
  const palette = isDark
    ? {
        bg1: '#0b0917',
        bg2: '#150d2b',
        panelBg: '#120d24',
        border: '#3b1f6e',
        accent: '#8a2be2',
        lavender: '#cba6f7',
        text: '#ece8ff',
        muted: '#9e95be',
        trackBg: '#22173d',
        green: '#a6e3a1',
        gold: '#f9e2af',
        cyan: '#74c7ec',
        rose: '#f38ba8',
        shellMain: '#2a1252',
        shellDark: '#16092e',
        shellHighlight: '#cba6f7',
        rune: '#b794f6',
        eyeGlow: '#74c7ec',
      }
    : {
        bg1: '#faf8ff',
        bg2: '#efe8ff',
        panelBg: '#ffffff',
        border: '#cbb8f5',
        accent: '#7c3aed',
        lavender: '#6d28d9',
        text: '#1e1638',
        muted: '#5f5482',
        trackBg: '#e4daf9',
        green: '#15803d',
        gold: '#b45309',
        cyan: '#0284c7',
        rose: '#be123c',
        shellMain: '#4c1d95',
        shellDark: '#2e1065',
        shellHighlight: '#ddd6fe',
        rune: '#7c3aed',
        eyeGlow: '#38bdf8',
      };

  const isMaxStage = stage.id === STAGES.length - 1;
  const stageSpan = Math.max(1, stage.nextXp - stage.minXp);
  const stageProgress = isMaxStage ? 1 : clamp((totalXp - stage.minXp) / stageSpan, 0, 1);
  const pct = Math.round(stageProgress * 100);
  const xpBarW = Math.round(520 * stageProgress);

  const ageDays = Math.max(1, Math.floor((Date.now() - Date.parse(state.bornAt)) / 86400000) + 1);
  const totalCare = (state.interactions.warm || 0) + (state.interactions.feed || 0) + (state.interactions.pet || 0);
  const lastLog = state.recentLog?.[0] || { actor: OWNER, action: 'adopt' };
  const commitXpDelta = Math.max(0, (state.lastStats?.calendarTotal || 0) - (state.baselineContributions || 0));

  const warmthW = Math.round(154 * (clamp(state.warmth, 0, 100) / 100));
  const energyW = Math.round(154 * (clamp(state.energy, 0, 100) / 100));
  const bondW = Math.round(154 * (clamp(state.bond, 0, 100) / 100));

  const moodColor = palette[mood.accentKey] || palette.lavender;
  const creatureSvg = renderCreatureSvg(stage.id, palette, mood.code);

  // Evolution track nodes (6 stages)
  const trackNodes = STAGES.map((s, idx) => {
    const x = 318 + idx * 95;
    const unlocked = idx <= stage.id;
    const current = idx === stage.id;
    const fill = current ? palette.cyan : unlocked ? palette.accent : palette.trackBg;
    const stroke = current ? palette.lavender : unlocked ? palette.rune : palette.border;
    const textFill = current ? palette.text : unlocked ? palette.lavender : palette.muted;
    return `
      <g>
        ${idx < STAGES.length - 1 ? `<line x1="${x + 10}" y1="244" x2="${x + 85}" y2="244" stroke="${idx < stage.id ? palette.accent : palette.trackBg}" stroke-width="2.5"/>` : ''}
        <circle cx="${x}" cy="244" r="${current ? 8.5 : 6.5}" fill="${fill}" stroke="${stroke}" stroke-width="2"/>
        ${current ? `<circle cx="${x}" cy="244" r="13" fill="none" stroke="${palette.cyan}" stroke-width="1.2" opacity="0.65" class="shadow-pulse"/>` : ''}
        <text x="${x}" y="264" text-anchor="middle" font-size="9" font-weight="${current ? '700' : '600'}" fill="${textFill}">${escapeXml(s.short)}</text>
      </g>`;
  }).join('');

  return `<svg xmlns="http://www.w3.org/2000/svg" width="860" height="316" viewBox="0 0 860 316" role="img" aria-label="${escapeXml(state.name)} - ${escapeXml(stage.name)} (Stage ${stage.id}/5, ${totalXp} XP)">
  <defs>
    <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.bg1}"/>
      <stop offset="100%" stop-color="${palette.bg2}"/>
    </linearGradient>
    <linearGradient id="eggGrad" x1="20%" y1="0%" x2="80%" y2="100%">
      <stop offset="0%" stop-color="${palette.shellMain}"/>
      <stop offset="100%" stop-color="${palette.shellDark}"/>
    </linearGradient>
    <linearGradient id="petGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="${palette.shellMain}"/>
      <stop offset="100%" stop-color="${palette.shellDark}"/>
    </linearGradient>
    <linearGradient id="xpGrad" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%" stop-color="${palette.accent}"/>
      <stop offset="60%" stop-color="${palette.lavender}"/>
      <stop offset="100%" stop-color="${palette.cyan}"/>
    </linearGradient>
    <radialGradient id="chamberGlow" cx="50%" cy="55%" r="55%">
      <stop offset="0%" stop-color="${palette.accent}" stop-opacity="${isDark ? '0.32' : '0.18'}"/>
      <stop offset="100%" stop-color="${palette.accent}" stop-opacity="0"/>
    </radialGradient>
    <clipPath id="xpClip">
      <rect x="296" y="122" width="520" height="14" rx="7"/>
    </clipPath>
  </defs>

  <style>
    text { font-family: 'Segoe UI', 'Fira Code', ui-monospace, SFMono-Regular, Menlo, monospace; }
    @keyframes eggWobble {
      0%, 100% { transform: rotate(0deg); }
      20% { transform: translateY(-2px) rotate(-4.5deg); }
      40% { transform: rotate(4deg); }
      55% { transform: translateY(-1px) rotate(-2deg); }
      70% { transform: rotate(0deg); }
    }
    @keyframes eggShake {
      0%, 60%, 100% { transform: rotate(0deg); }
      65% { transform: translate(-2px, -2px) rotate(-5.5deg); }
      72% { transform: translate(2px, -2px) rotate(5.5deg); }
      80% { transform: translate(-1px, -1px) rotate(-3deg); }
      88% { transform: translate(1px, 0px) rotate(2deg); }
    }
    @keyframes shellLid {
      0%, 60%, 100% { transform: translate(0, 0) rotate(0deg); }
      72% { transform: translate(0, -5px) rotate(-4deg); }
      84% { transform: translate(0, -2px) rotate(2deg); }
    }
    @keyframes floatIdle {
      0%, 100% { transform: translateY(0px); }
      50% { transform: translateY(-7px); }
    }
    @keyframes shadowPulse {
      0%, 100% { opacity: 0.25; transform: scale(1); }
      50% { opacity: 0.48; transform: scale(1.06); }
    }
    @keyframes runeGlow {
      0%, 100% { opacity: 0.65; }
      50% { opacity: 1; }
    }
    @keyframes eyeBlink {
      0%, 92%, 100% { transform: scaleY(1); }
      96% { transform: scaleY(0.12); }
    }
    @keyframes moteRise {
      0% { transform: translateY(18px); opacity: 0; }
      25% { opacity: 0.85; }
      80% { opacity: 0.6; }
      100% { transform: translateY(-48px); opacity: 0; }
    }
    @keyframes wingL {
      0%, 100% { transform: rotate(0deg); }
      50% { transform: rotate(10deg); }
    }
    @keyframes wingR {
      0%, 100% { transform: rotate(0deg); }
      50% { transform: rotate(-10deg); }
    }
    @keyframes tailWag {
      0%, 100% { transform: rotate(0deg); }
      50% { transform: rotate(7deg); }
    }
    @keyframes haloSpin {
      0% { transform: rotate(0deg); }
      100% { transform: rotate(360deg); }
    }
    .egg-wobble { animation: eggWobble 3.4s ease-in-out infinite; transform-origin: 0 38px; }
    .egg-shake { animation: eggShake 2.6s ease-in-out infinite; transform-origin: 0 38px; }
    .shell-lid { animation: shellLid 2.6s ease-in-out infinite; transform-origin: 0 -10px; }
    .float-idle { animation: floatIdle 3s ease-in-out infinite; }
    .shadow-pulse { animation: shadowPulse 3s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
    .rune-glow { animation: runeGlow 2.2s ease-in-out infinite; }
    .eye-blink { animation: eyeBlink 4.2s ease-in-out infinite; transform-box: fill-box; transform-origin: center; }
    .wing-left { animation: wingL 2.2s ease-in-out infinite; transform-origin: -18px 0; }
    .wing-right { animation: wingR 2.2s ease-in-out infinite; transform-origin: 18px 0; }
    .tail-wag { animation: tailWag 2.8s ease-in-out infinite; transform-origin: 24px 18px; }
    .halo-spin { animation: haloSpin 14s linear infinite; transform-origin: 0 -26px; }
    .m1 { animation: moteRise 3.2s linear infinite; }
    .m2 { animation: moteRise 4.1s linear 0.9s infinite; }
    .m3 { animation: moteRise 3.7s linear 1.8s infinite; }
    .m4 { animation: moteRise 4.5s linear 2.4s infinite; }
    @media (prefers-reduced-motion: reduce) {
      * { animation: none !important; }
    }
  </style>

  <!-- Outer Card -->
  <rect x="2" y="2" width="856" height="312" rx="16" fill="url(#bgGrad)" stroke="${palette.border}" stroke-width="2"/>
  <!-- Corner Accents -->
  <path d="M 18 2 L 2 2 L 2 18 M 842 2 L 858 2 L 858 18 M 2 298 L 2 314 L 18 314 M 858 298 L 858 314 L 842 314"
        fill="none" stroke="${palette.accent}" stroke-width="2.5" opacity="0.85"/>

  <!-- Left Incubator Chamber -->
  <rect x="18" y="18" width="246" height="280" rx="12" fill="${palette.panelBg}" stroke="${palette.border}" stroke-width="1.5"/>
  <rect x="18" y="18" width="246" height="280" rx="12" fill="url(#chamberGlow)"/>

  <!-- Chamber Top Tag -->
  <text x="141" y="39" text-anchor="middle" font-size="10" font-weight="700" letter-spacing="1.6" fill="${palette.lavender}">SHADOW INCUBATOR</text>
  <line x1="48" y1="47" x2="234" y2="47" stroke="${palette.border}" stroke-width="1" opacity="0.7"/>

  <!-- Altar Ring -->
  <ellipse cx="135" cy="222" rx="74" ry="18" fill="none" stroke="${palette.accent}" stroke-width="1.4" stroke-dasharray="6 5" opacity="0.55"/>
  <ellipse cx="135" cy="222" rx="54" ry="12" fill="none" stroke="${palette.cyan}" stroke-width="1" opacity="0.4"/>

  <!-- Rising Mana Particles -->
  <circle cx="72" cy="200" r="2.5" fill="${palette.lavender}" class="m1"/>
  <circle cx="198" cy="192" r="2.2" fill="${palette.cyan}" class="m2"/>
  <circle cx="96" cy="164" r="1.8" fill="${palette.gold}" class="m3"/>
  <circle cx="176" cy="158" r="2.3" fill="${palette.lavender}" class="m4"/>

  <!-- Creature / Egg -->
  ${creatureSvg}

  <!-- Speech / Status Pill at bottom of chamber -->
  <rect x="30" y="254" width="222" height="32" rx="8" fill="${palette.bg1}" stroke="${palette.border}" stroke-width="1"/>
  <text x="141" y="274" text-anchor="middle" font-size="10.5" font-weight="600" fill="${palette.text}">${escapeXml(mood.speech)}</text>

  <!-- Right HUD Panel -->
  <!-- Header Row -->
  <text x="296" y="42" font-size="11" font-weight="700" letter-spacing="1.5" fill="${palette.lavender}">[ SYSTEM // FAMILIAR STATUS ]</text>
  <rect x="738" y="24" width="78" height="24" rx="6" fill="${palette.accent}" opacity="0.2" stroke="${palette.accent}" stroke-width="1.3"/>
  <text x="777" y="40" text-anchor="middle" font-size="11.5" font-weight="800" fill="${palette.lavender}">RANK ${escapeXml(stage.rank)}</text>

  <!-- Name + Stage + Mood -->
  <text x="296" y="76" font-size="25" font-weight="800" fill="${palette.text}">${escapeXml(state.name)}</text>
  <text x="410" y="75" font-size="13" font-weight="700" fill="${palette.cyan}">${escapeXml(stage.name)} · ${escapeXml(stage.subtitle)}</text>

  <text x="296" y="96" font-size="11.5" fill="${palette.muted}">Stage ${stage.id}/5 · Age: Day ${ageDays} · Owner: @${escapeXml(state.owner)}</text>
  <rect x="706" y="80" width="110" height="22" rx="11" fill="${moodColor}" fill-opacity="0.16" stroke="${moodColor}" stroke-width="1"/>
  <text x="761" y="95" text-anchor="middle" font-size="10.5" font-weight="700" fill="${moodColor}">${escapeXml(mood.label)}</text>

  <!-- Hatch / Evolution Progress Bar -->
  <text x="296" y="116" font-size="11" font-weight="700" fill="${palette.text}">${stage.id < 2 ? 'HATCH PROGRESS' : isMaxStage ? 'SOVEREIGN MASTERY' : 'EVOLUTION XP'}</text>
  <text x="816" y="116" text-anchor="end" font-size="11" font-weight="700" fill="${palette.lavender}">${isMaxStage ? `${totalXp} XP (MAX)` : `${totalXp} / ${stage.nextXp} XP (${pct}%)`}</text>
  <rect x="296" y="122" width="520" height="14" rx="7" fill="${palette.trackBg}"/>
  <rect x="296" y="122" width="${Math.max(12, xpBarW)}" height="14" rx="7" fill="url(#xpGrad)" clip-path="url(#xpClip)"/>

  <!-- 3 Tamagotchi Vital Bars -->
  <!-- Warmth -->
  <g transform="translate(296, 152)">
    <rect x="0" y="0" width="166" height="52" rx="9" fill="${palette.panelBg}" stroke="${palette.border}" stroke-width="1.2"/>
    <text x="12" y="20" font-size="10" font-weight="700" fill="${palette.muted}">WARMTH</text>
    <text x="154" y="20" text-anchor="end" font-size="11" font-weight="800" fill="${palette.rose}">${Math.round(state.warmth)}%</text>
    <rect x="6" y="32" width="154" height="10" rx="5" fill="${palette.trackBg}"/>
    <rect x="6" y="32" width="${Math.max(6, warmthW)}" height="10" rx="5" fill="${palette.rose}"/>
  </g>

  <!-- Energy / Mana -->
  <g transform="translate(473, 152)">
    <rect x="0" y="0" width="166" height="52" rx="9" fill="${palette.panelBg}" stroke="${palette.border}" stroke-width="1.2"/>
    <text x="12" y="20" font-size="10" font-weight="700" fill="${palette.muted}">MANA</text>
    <text x="154" y="20" text-anchor="end" font-size="11" font-weight="800" fill="${palette.cyan}">${Math.round(state.energy)}%</text>
    <rect x="6" y="32" width="154" height="10" rx="5" fill="${palette.trackBg}"/>
    <rect x="6" y="32" width="${Math.max(6, energyW)}" height="10" rx="5" fill="${palette.cyan}"/>
  </g>

  <!-- Bond / Mood -->
  <g transform="translate(650, 152)">
    <rect x="0" y="0" width="166" height="52" rx="9" fill="${palette.panelBg}" stroke="${palette.border}" stroke-width="1.2"/>
    <text x="12" y="20" font-size="10" font-weight="700" fill="${palette.muted}">BOND</text>
    <text x="154" y="20" text-anchor="end" font-size="11" font-weight="800" fill="${palette.green}">${Math.round(state.bond)}%</text>
    <rect x="6" y="32" width="154" height="10" rx="5" fill="${palette.trackBg}"/>
    <rect x="6" y="32" width="${Math.max(6, bondW)}" height="10" rx="5" fill="${palette.green}"/>
  </g>

  <!-- Evolution Roadmap -->
  <text x="296" y="226" font-size="10" font-weight="700" letter-spacing="1.2" fill="${palette.muted}">EVOLUTION PATH</text>
  ${trackNodes}

  <!-- Footer Telemetry -->
  <line x1="296" y1="276" x2="816" y2="276" stroke="${palette.border}" stroke-width="1" opacity="0.7"/>
  <text x="296" y="295" font-size="10.5" fill="${palette.muted}">Activity: +${commitXpDelta} contribs · Streak: ${state.lastStats?.streakDays || 0}d · Care: ${totalCare}x</text>
  <text x="816" y="295" text-anchor="end" font-size="10.5" fill="${palette.lavender}">Last care: @${escapeXml(lastLog.actor)} (${escapeXml(lastLog.action)})</text>
</svg>
`;
}

async function main() {
  fs.mkdirSync(EGG_DIR, { recursive: true });
  const state = loadState();
  const now = new Date();
  const nowIso = now.toISOString();
  const prevMs = Date.parse(state.lastUpdatedAt || nowIso);
  const elapsedHours = Math.max(0, (now.getTime() - prevMs) / 3600000);

  // 1. Gentle time decay (capped so pet never dies outright)
  if (elapsedHours >= 0.5) {
    state.warmth = clamp(state.warmth - elapsedHours * 0.35, 20, 100);
    state.energy = clamp(state.energy - elapsedHours * 0.42, 20, 100);
    state.bond = clamp(state.bond - elapsedHours * 0.25, 25, 100);
  }

  // 2. Sync live GitHub contributions
  const liveStats = await fetchGitHubStats(state.owner || OWNER);
  if (liveStats) {
    const prevTotal = state.lastStats?.calendarTotal ?? liveStats.calendarTotal;
    const newContribs = Math.max(0, liveStats.calendarTotal - prevTotal);
    if (newContribs > 0) {
      state.warmth = clamp(state.warmth + newContribs * 15, 0, 100);
      state.energy = clamp(state.energy + newContribs * 18, 0, 100);
      state.bond = clamp(state.bond + newContribs * 12, 0, 100);
      state.recentLog = [
        { actor: state.owner, action: `commit(+${newContribs})`, at: nowIso, deltaXp: newContribs * 15 },
        ...(state.recentLog || []),
      ].slice(0, 8);
    }
    state.lastStats = liveStats;
  }

  // 3. Determine interactive action (from Issue or workflow_dispatch)
  let requestedAction = null;
  let actor = safeActor(ISSUE_ACTOR);

  if (EVENT_NAME === 'issues') {
    const match = ISSUE_TITLE.toLowerCase().match(/^egg:(warm|feed|pet|reset)$/);
    if (!match) {
      console.log(`[egg] Issue "${ISSUE_TITLE}" is not an egg command. Skipping.`);
      return;
    }
    requestedAction = match[1];
  } else if (EVENT_NAME === 'workflow_dispatch' && ['warm', 'feed', 'pet', 'reset'].includes(DISPATCH_ACTION)) {
    requestedAction = DISPATCH_ACTION;
    actor = safeActor(OWNER);
  }

  let issueReply = null;

  if (requestedAction === 'reset') {
    if (actor.toLowerCase() !== (state.owner || OWNER).toLowerCase()) {
      issueReply = `⛔ Only **@${state.owner}** can reset **${state.name}**'s Shadow Egg.`;
    } else {
      const currentTotal = state.lastStats?.calendarTotal || 0;
      state.bornAt = nowIso;
      state.baselineContributions = Math.max(0, currentTotal - 2);
      state.bonusXp = 0;
      state.warmth = 90;
      state.energy = 90;
      state.bond = 90;
      state.interactions = { warm: 0, feed: 0, pet: 0 };
      state.cooldowns = {};
      state.recentLog = [{ actor, action: 'reset', at: nowIso, deltaXp: 30 }];
      issueReply = `🥚 **New Shadow Egg laid!** **${state.name}** has been reset to **Stage 0 (Shadow Egg)**.`;
    }
  } else if (requestedAction && ACTIONS[requestedAction]) {
    const cfg = ACTIONS[requestedAction];
    const isOwner = actor.toLowerCase() === (state.owner || OWNER).toLowerCase();
    const cooldownMs = isOwner ? 10 * 1000 : 30 * 60 * 1000;
    const lastActorTs = state.cooldowns?.[actor] ? Date.parse(state.cooldowns[actor]) : 0;

    if (now.getTime() - lastActorTs < cooldownMs) {
      const waitMin = Math.ceil((cooldownMs - (now.getTime() - lastActorTs)) / 60000);
      issueReply = `⏳ **@${actor}**, **${state.name}** is resting! Try again in ~${waitMin} minute(s).`;
    } else {
      state.bonusXp = (state.bonusXp || 0) + cfg.deltaXp;
      state.warmth = clamp(state.warmth + cfg.warmth, 0, 100);
      state.energy = clamp(state.energy + cfg.energy, 0, 100);
      state.bond = clamp(state.bond + cfg.bond, 0, 100);
      state.interactions[requestedAction] = (state.interactions[requestedAction] || 0) + 1;
      state.cooldowns = { ...(state.cooldowns || {}), [actor]: nowIso };
      state.recentLog = [
        { actor, action: requestedAction, at: nowIso, deltaXp: cfg.deltaXp },
        ...(state.recentLog || []),
      ].slice(0, 8);

      const contribsAfterBase = Math.max(0, (state.lastStats?.calendarTotal || 0) - (state.baselineContributions || 0));
      const newTotalXp = contribsAfterBase * 15 + (state.bonusXp || 0);
      const newStage = getStage(newTotalXp);

      issueReply = [
        `${cfg.emoji} Thank you **@${actor}**! You **${cfg.verb}** **${state.name}** (+${cfg.deltaXp} XP).`,
        '',
        `- **Stage:** ${newStage.name} (${newStage.subtitle}) — Rank **${newStage.rank}**`,
        `- **Total XP:** \`${newTotalXp} XP\``,
        `- **Vitals:** 🔥 Warmth \`${Math.round(state.warmth)}%\` · 🍖 Mana \`${Math.round(state.energy)}%\` · 💜 Bond \`${Math.round(state.bond)}%\``,
        '',
        `Return to [github.com/${state.owner}](https://github.com/${state.owner}) to see the updated Shadow Incubator!`,
      ].join('\n');
    }
  }

  state.lastUpdatedAt = nowIso;

  // 4. Compute Total XP, Stage, Mood
  const contribsSinceAdopt = Math.max(0, (state.lastStats?.calendarTotal || 0) - (state.baselineContributions || 0));
  const totalXp = contribsSinceAdopt * 15 + (state.bonusXp || 0);
  const stage = getStage(totalXp);
  const mood = getMood(state, stage);

  // 5. Write state & render dark/light SVGs
  fs.writeFileSync(STATE_PATH, `${JSON.stringify(state, null, 2)}\n`, 'utf8');
  fs.writeFileSync(path.join(EGG_DIR, 'incubator-dark.svg'), renderSvg(state, totalXp, stage, mood, 'dark'), 'utf8');
  fs.writeFileSync(path.join(EGG_DIR, 'incubator-light.svg'), renderSvg(state, totalXp, stage, mood, 'light'), 'utf8');

  console.log(`[egg] Rendered ${state.name}: Stage ${stage.id} (${stage.name}), XP=${totalXp}, Mood=${mood.code}`);

  if (EVENT_NAME === 'issues' && ISSUE_NUMBER && issueReply) {
    await commentAndCloseIssue(ISSUE_NUMBER, issueReply);
  }
}

main().catch((err) => {
  console.error('[egg] Fatal error:', err);
  process.exit(1);
});
