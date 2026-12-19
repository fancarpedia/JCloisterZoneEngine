Recorded AI games (scripts/ai-record.mjs): every move the AI picked and how every seat ranked
every position, at full precision. Recorded BEFORE the AI was reworked into AiCapabilities
(ai/capability/), from the LegacyRanking / MediumRanking classes of that time.

ai/capability/ai-replay.test.ts replays them: the AI must pick the same moves and rank the
positions with the very same numbers. A change that only moves AI code must keep them as they
are. A change that is meant to alter the play of a level in these setups re-records them:

  npm run build
  node scripts/ai-record.mjs --out engine-tests/ai --levels easy --configs all --seeds 1
  node scripts/ai-record.mjs --out engine-tests/ai --levels medium --configs all --players 3 --seeds 1
  node scripts/ai-record.mjs --out engine-tests/ai --levels medium --configs nofarm --seeds 1
