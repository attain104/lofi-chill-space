#!/usr/bin/env node
/**
 * Lo-Fi Chill Space — Route D Offline Static Voice Pack Generator
 *
 * Pre-generates offline MP3 voice clips for:
 *   1) All 24 dual-line & hidden story chapters (character base lines + choice replies)
 *      -> public/audio/story/<packId>/<chapterId>/<baseLineIdx>.mp3
 *      -> public/audio/story/<packId>/<chapterId>/<baseLineIdx>-c<choiceIdx>-r<replyIdx>.mp3
 *   2) All built-in daily companion desk dialogues & break choice replies
 *      -> public/audio/bubbles/<packId>/<dialogueId>.mp3
 *      -> public/audio/bubbles/<packId>/<dialogueId>-r<choiceIdx>.mp3
 *
 * Security: API key is read strictly from `SILICONFLOW_API_KEY` (or `TTS_API_KEY`)
 * environment variable and is never written to disk or repository files.
 *
 * Usage:
 *   node scripts/generate-voice-pack.mjs --dry-run
 *   $env:SILICONFLOW_API_KEY="pk-..."; node scripts/generate-voice-pack.mjs --scope=all
 */

import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT = path.resolve(__dirname, '..');

const DEFAULT_ENDPOINT =
  process.env.TTS_ENDPOINT || 'https://api.siliconflow.cn/v1/audio/speech';
const DEFAULT_MODEL =
  process.env.TTS_MODEL || 'FunAudioLLM/CosyVoice2-0.5B';

const PACK_VOICE_PROFILES = {
  xiaoyu: {
    voice: process.env.TTS_VOICE_XIAOYU || `${DEFAULT_MODEL}:anna`,
    speed: 0.98,
  },
  eri: {
    voice: process.env.TTS_VOICE_ERI || `${DEFAULT_MODEL}:claire`,
    speed: 0.96,
  },
};

function parseArgs(argv) {
  const opts = {
    dryRun: false,
    force: false,
    scope: 'all', // 'story' | 'bubbles' | 'all'
    includeNarrator: false,
    concurrency: 3,
  };
  for (const arg of argv) {
    if (arg === '--dry-run') opts.dryRun = true;
    else if (arg === '--force') opts.force = true;
    else if (arg === '--include-narrator') opts.includeNarrator = true;
    else if (arg.startsWith('--scope=')) opts.scope = arg.slice('--scope='.length);
    else if (arg.startsWith('--concurrency=')) {
      const n = Number(arg.slice('--concurrency='.length));
      if (Number.isFinite(n) && n >= 1 && n <= 8) opts.concurrency = Math.floor(n);
    }
  }
  return opts;
}

async function loadCatalogFromTs() {
  const res = await build({
    stdin: {
      contents: `
        import { ALL_STORY_CHAPTERS } from './src/config/companionStory.ts';
        import {
          BREAK_TOPICS,
          ERI_BREAK_TOPICS,
          CHAT_TOPICS,
          ERI_CHAT_TOPICS,
          EXTRA_STATIC_BUBBLE_CLIPS,
        } from './src/config/companionDialogues.ts';
        import { XIAOYU_RIG_MANIFEST, ERI_RIG_MANIFEST } from './src/engines/rig/manifest.ts';
        export const catalog = {
          chapters: ALL_STORY_CHAPTERS,
          breakXy: BREAK_TOPICS,
          breakEri: ERI_BREAK_TOPICS,
          chatXy: CHAT_TOPICS,
          chatEri: ERI_CHAT_TOPICS,
          extraBubbles: EXTRA_STATIC_BUBBLE_CLIPS,
          propsXy: XIAOYU_RIG_MANIFEST.deskProps ?? [],
          propsEri: ERI_RIG_MANIFEST.deskProps ?? [],
        };
      `,
      resolveDir: ROOT,
      loader: 'ts',
    },
    bundle: true,
    write: false,
    format: 'esm',
    platform: 'node',
  });

  const code = res.outputFiles[0].text;
  const modUrl = `data:text/javascript;base64,${Buffer.from(code, 'utf8').toString('base64')}`;
  const mod = await import(modUrl);
  return mod.catalog;
}

function buildJobs(catalog, opts) {
  const jobs = [];

  if (opts.scope === 'story' || opts.scope === 'all') {
    for (const ch of catalog.chapters) {
      // Match StoryModal.tsx URL mapping: chapter.packId === 'eri' ? 'eri' : 'xiaoyu'
      const pathPackId = ch.packId === 'eri' ? 'eri' : 'xiaoyu';

      ch.lines.forEach((line, baseLineIdx) => {
        const isNarrator = line.speaker === '旁白';
        if (!isNarrator || opts.includeNarrator) {
          const voicePack =
            line.speaker === '绘里'
              ? 'eri'
              : line.speaker === '小屿'
                ? 'xiaoyu'
                : pathPackId;
          jobs.push({
            kind: 'story',
            relPath: path.join('public', 'audio', 'story', pathPackId, ch.id, `${baseLineIdx}.mp3`),
            voicePack,
            text: line.text,
            label: `story/${pathPackId}/${ch.id}/${baseLineIdx}`,
          });
        }

        if (Array.isArray(line.choices)) {
          line.choices.forEach((choice, choiceIdx) => {
            if (!Array.isArray(choice.replyLines)) return;
            choice.replyLines.forEach((replyLine, replyIdx) => {
              const rNarr = replyLine.speaker === '旁白';
              if (rNarr && !opts.includeNarrator) return;
              const voicePack =
                replyLine.speaker === '绘里'
                  ? 'eri'
                  : replyLine.speaker === '小屿'
                    ? 'xiaoyu'
                    : pathPackId;
              jobs.push({
                kind: 'story-reply',
                relPath: path.join(
                  'public',
                  'audio',
                  'story',
                  pathPackId,
                  ch.id,
                  `${baseLineIdx}-c${choiceIdx}-r${replyIdx}.mp3`,
                ),
                voicePack,
                text: replyLine.text,
                label: `story/${pathPackId}/${ch.id}/${baseLineIdx}-c${choiceIdx}-r${replyIdx}`,
              });
            });
          });
        }
      });
    }
  }

  if (opts.scope === 'bubbles' || opts.scope === 'all') {
    const bubbleGroups = [
      { pack: 'xiaoyu', items: [...catalog.breakXy, ...catalog.chatXy] },
      { pack: 'eri', items: [...catalog.breakEri, ...catalog.chatEri] },
    ];
    for (const group of bubbleGroups) {
      for (const item of group.items) {
        if (item.text && item.text.trim()) {
          jobs.push({
            kind: 'bubble',
            relPath: path.join('public', 'audio', 'bubbles', group.pack, `${item.id}.mp3`),
            voicePack: group.pack,
            text: item.text,
            label: `bubbles/${group.pack}/${item.id}`,
          });
        }
        if (Array.isArray(item.choices)) {
          item.choices.forEach((choice, choiceIdx) => {
            if (choice.reply && choice.reply.trim()) {
              jobs.push({
                kind: 'bubble-reply',
                relPath: path.join(
                  'public',
                  'audio',
                  'bubbles',
                  group.pack,
                  `${item.id}-r${choiceIdx}.mp3`,
                ),
                voicePack: group.pack,
                text: choice.reply,
                label: `bubbles/${group.pack}/${item.id}-r${choiceIdx}`,
              });
            }
          });
        }
      }
    }

    // Extra static bubbles: focus start, 25m focus complete, memory echoes, return greetings
    for (const extra of catalog.extraBubbles ?? []) {
      if (!extra.text || !extra.text.trim()) continue;
      jobs.push({
        kind: 'bubble-extra',
        relPath: path.join('public', 'audio', 'bubbles', extra.packId, `${extra.clipId}.mp3`),
        voicePack: extra.packId,
        text: extra.text,
        label: `bubbles/${extra.packId}/${extra.clipId}`,
      });
    }

    // All 16 interactive desk prop whisper lines (Xiaoyu + Eri)
    const propGroups = [
      { pack: 'xiaoyu', props: catalog.propsXy ?? [] },
      { pack: 'eri', props: catalog.propsEri ?? [] },
    ];
    for (const group of propGroups) {
      for (const prop of group.props) {
        if (!prop.interactionLines) continue;
        for (const [stateKey, lines] of Object.entries(prop.interactionLines)) {
          if (!Array.isArray(lines)) continue;
          lines.forEach((lineText, lineIdx) => {
            if (!lineText || !lineText.trim()) return;
            const clipId = `prop-${prop.id}-${stateKey}-${lineIdx}`;
            jobs.push({
              kind: 'bubble-prop',
              relPath: path.join('public', 'audio', 'bubbles', group.pack, `${clipId}.mp3`),
              voicePack: group.pack,
              text: lineText,
              label: `bubbles/${group.pack}/${clipId}`,
            });
          });
        }
      }
    }
  }

  return jobs;
}

function isValidMp3Buffer(buf) {
  if (!buf || buf.length < 2048) return false;
  const hasId3 = buf[0] === 0x49 && buf[1] === 0x44 && buf[2] === 0x33; // 'ID3'
  const hasMpegSync = buf[0] === 0xff && (buf[1] & 0xe0) === 0xe0;
  return hasId3 || hasMpegSync;
}

async function fileHasContent(absPath) {
  try {
    const stat = await fs.stat(absPath);
    if (stat.size < 2048) return false;
    const fh = await fs.open(absPath, 'r');
    try {
      const head = Buffer.alloc(16);
      await fh.read(head, 0, 16, 0);
      return isValidMp3Buffer(Buffer.concat([head, Buffer.alloc(2048)]));
    } finally {
      await fh.close();
    }
  } catch {
    return false;
  }
}

async function synthesizeClip(job, apiKey, attempt = 1) {
  const profile = PACK_VOICE_PROFILES[job.voicePack] || PACK_VOICE_PROFILES.xiaoyu;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 35_000);
  try {
    const res = await fetch(DEFAULT_ENDPOINT, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        model: DEFAULT_MODEL,
        voice: profile.voice,
        input: job.text,
        response_format: 'mp3',
        sample_rate: 32000,
        speed: profile.speed,
      }),
      signal: controller.signal,
    });

    if (!res.ok) {
      const errText = await res.text().catch(() => '');
      const retryable = res.status === 429 || res.status >= 500;
      if (retryable && attempt < 4) {
        const waitMs = attempt * 1500;
        await new Promise((r) => setTimeout(r, waitMs));
        return synthesizeClip(job, apiKey, attempt + 1);
      }
      throw new Error(`HTTP ${res.status}: ${errText.slice(0, 180)}`);
    }

    const buf = Buffer.from(await res.arrayBuffer());
    if (!isValidMp3Buffer(buf)) {
      throw new Error(`Invalid or corrupt MP3 audio payload (${buf.length} bytes)`);
    }
    return buf;
  } catch (err) {
    if (attempt < 4 && (err.name === 'AbortError' || /fetch failed|ECONNRESET|ETIMEDOUT/i.test(String(err)))) {
      await new Promise((r) => setTimeout(r, attempt * 1500));
      return synthesizeClip(job, apiKey, attempt + 1);
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

async function main() {
  const opts = parseArgs(process.argv.slice(2));
  const catalog = await loadCatalogFromTs();
  const jobs = buildJobs(catalog, opts);
  const totalChars = jobs.reduce((sum, j) => sum + j.text.length, 0);

  const byKind = {};
  for (const j of jobs) byKind[j.kind] = (byKind[j.kind] || 0) + 1;

  console.log(
    `[voice-pack] scope=${opts.scope} clips=${jobs.length} chars=${totalChars} breakdown=${JSON.stringify(byKind)}`,
  );

  if (opts.dryRun) {
    console.log('[voice-pack] Dry run complete. First 5 jobs:');
    for (const j of jobs.slice(0, 5)) {
      console.log(`  - ${j.label} (${j.voicePack}, ${j.text.length} chars) -> ${j.relPath}`);
    }
    return;
  }

  const apiKey = (process.env.SILICONFLOW_API_KEY || process.env.TTS_API_KEY || '').trim();
  if (!apiKey) {
    console.error('[voice-pack] Missing SILICONFLOW_API_KEY (or TTS_API_KEY) env var.');
    process.exit(1);
  }

  let completed = 0;
  let skipped = 0;
  let failed = 0;
  let totalBytes = 0;
  let cursor = 0;

  async function worker() {
    while (true) {
      const idx = cursor++;
      if (idx >= jobs.length) return;
      const job = jobs[idx];
      const absPath = path.join(ROOT, job.relPath);
      if (!opts.force && (await fileHasContent(absPath))) {
        const st = await fs.stat(absPath);
        totalBytes += st.size;
        skipped += 1;
        completed += 1;
        continue;
      }
      try {
        const audioBuf = await synthesizeClip(job, apiKey);
        await fs.mkdir(path.dirname(absPath), { recursive: true });
        await fs.writeFile(absPath, audioBuf);
        totalBytes += audioBuf.length;
        completed += 1;
        if (completed % 15 === 0 || completed === jobs.length) {
          console.log(
            `[voice-pack] progress ${completed}/${jobs.length} (skipped=${skipped}, failed=${failed}, total=${(totalBytes / 1024 / 1024).toFixed(2)} MB)`,
          );
        }
      } catch (err) {
        failed += 1;
        completed += 1;
        console.error(`[voice-pack] FAILED ${job.label}: ${err.message}`);
      }
    }
  }

  await Promise.all(Array.from({ length: opts.concurrency }, () => worker()));
  console.log(
    `[voice-pack] DONE total=${jobs.length} generated=${jobs.length - skipped - failed} skipped=${skipped} failed=${failed} size=${(totalBytes / 1024 / 1024).toFixed(2)} MB`,
  );
  if (failed > 0) process.exit(1);
}

main().catch((err) => {
  console.error('[voice-pack] Fatal error:', err);
  process.exit(1);
});
