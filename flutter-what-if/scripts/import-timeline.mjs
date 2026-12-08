#!/usr/bin/env node
// Convert a Chrome-format Flutter timeline (flutter run --trace-startup)
// into a labelled artefact. Never invents timings: every number comes from
// the trace. Frame times are Benchmark measured only when the caller says
// the process was a profile build.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parseArgs } from 'node:util';

const usage = `Usage: node scripts/import-timeline.mjs --in FILE [--out FILE] [--profile|--debug]

Reads a Chrome-format timeline JSON (traceEvents) written by Flutter and
writes a what-if/devtools@1 artefact. UI and raster microseconds are copied
from named events when both exist; otherwise only elapsed is stored.`;

function integer(value, label) {
  if (!Number.isSafeInteger(value) || value < 0) throw new Error(`${label} must be a nonnegative integer.`);
  return value;
}

function completeEvents(events) {
  const open = new Map();
  const complete = [];
  const pushOpen = (key, ts) => { (open.get(key) ?? (open.set(key, []), open.get(key))).push(ts); };
  const closeOpen = (key, ts, event) => {
    const stack = open.get(key);
    if (!stack?.length) return;
    const start = stack.pop();
    complete.push({ name: event.name, ts: start, dur: ts - start, args: event.args ?? {} });
  };
  for (const event of events) {
    if (!event || typeof event.name !== 'string') continue;
    if (event.ph === 'X' && Number.isFinite(event.ts) && Number.isFinite(event.dur)) {
      complete.push({ name: event.name, ts: event.ts, dur: event.dur, args: event.args ?? {} });
      continue;
    }
    if (!Number.isFinite(event.ts)) continue;
    if (event.ph === 'B') pushOpen(`${event.pid ?? 0}:${event.tid ?? 0}:${event.name}:${event.id ?? ''}`, event.ts);
    else if (event.ph === 'E') closeOpen(`${event.pid ?? 0}:${event.tid ?? 0}:${event.name}:${event.id ?? ''}`, event.ts, event);
    else if (event.ph === 'b') pushOpen(`async:${event.name}:${event.id ?? event.pid ?? 0}`, event.ts);
    else if (event.ph === 'e') closeOpen(`async:${event.name}:${event.id ?? event.pid ?? 0}`, event.ts, event);
  }
  return complete.filter(event => event.dur >= 0);
}

const startupFields = [
  'engineEnterTimestampMicros',
  'timeToFrameworkInitMicros',
  'timeToFirstFrameRasterizedMicros',
  'timeToFirstFrameMicros',
  'timeAfterFrameworkInitMicros',
];

/** Copy Flutter's start_up_info.json fields. Missing keys stay absent. */
export function importStartupInfo(info) {
  if (!info || typeof info !== 'object' || Array.isArray(info) || info.traceEvents) {
    throw new Error('Expected Flutter start_up_info.json (engineEnterTimestampMicros / timeToFirstFrameMicros).');
  }
  const startup = {};
  for (const field of startupFields) {
    if (info[field] == null) continue;
    startup[field] = integer(info[field], field);
  }
  if (!Object.keys(startup).length) throw new Error('start_up_info.json contained no startup timing fields.');
  return startup;
}

function containedIn(event, frame) {
  return event.ts >= frame.startTimeUs && event.ts + event.dur <= frame.startTimeUs + frame.elapsedUs;
}

/** Copy a split only when exactly one named event sits inside the Frame. */
function assignSplits(frames, events, field) {
  if (!events.length) return;
  for (const frame of frames) {
    const matches = events.filter(event => containedIn(event, frame));
    if (matches.length === 1) frame[field] = Math.round(matches[0].dur);
  }
}

export function importTimeline(snapshot, { profile = false } = {}) {
  const events = Array.isArray(snapshot) ? snapshot : snapshot?.traceEvents;
  if (!Array.isArray(events) || !events.length) {
    throw new Error('Expected a Chrome-format timeline with a non-empty traceEvents array.');
  }
  const complete = completeEvents(events);
  const frames = complete
    .filter(event => event.name === 'Frame' || event.name === 'Animator::BeginFrame' || event.name === 'PipelineItem')
    .sort((a, b) => a.ts - b.ts)
    .map((event, index) => {
      integer(Math.round(event.ts), `Frame ${index + 1} ts`);
      integer(Math.round(event.dur), `Frame ${index + 1} dur`);
      return {
        number: index + 1,
        startTimeUs: Math.round(event.ts),
        elapsedUs: Math.round(event.dur),
        uiUs: null,
        rasterUs: null,
      };
    });
  if (!frames.length) {
    throw new Error('The timeline contains no Frame events. Nothing was measured.');
  }
  const builds = complete.filter(event => event.name === 'BUILD' || event.name === 'Ui::Build');
  const rasters = complete.filter(event => event.name === 'GPURasterizer::Draw' || event.name === 'RASTERIZER');
  assignSplits(frames, builds, 'uiUs');
  assignSplits(frames, rasters, 'rasterUs');
  const layout = complete.filter(event => event.name === 'Layout').length;
  const paint = complete.filter(event => event.name === 'Paint' || event.name === 'Picture.paint').length;
  const extra = [];
  if (layout || paint) {
    extra.push(`The trace also named ${layout} Layout and ${paint} Paint events. Those counts are not copied into UI or raster columns.`);
  }
  return {
    schema: 'what-if/devtools@1',
    evidence: profile ? 'benchmark-measured' : 'experimentally-observed',
    capture: {
      tool: 'Flutter Chrome-format timeline',
      mode: profile ? 'profile' : 'debug or unspecified',
      frames: frames.length,
      namedEvents: complete.length,
    },
    frames,
    notes: [
      'Durations are copied from named timeline events. Missing UI or raster columns were not present in the trace and were not estimated.',
      profile
        ? 'The process was a profile build, so the durations are labelled Benchmark measured.'
        : 'The process was not a profile build, so the durations are not labelled Benchmark measured.',
      'This import never inserts frames or extrapolates beyond the recorded range.',
      ...extra,
    ],
  };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({ options: {
    in: { type: 'string' }, out: { type: 'string' }, profile: { type: 'boolean' }, debug: { type: 'boolean' },
    help: { type: 'boolean', short: 'h' },
  } });
  if (values.help || !values.in) { console.log(usage); process.exit(values.help ? 0 : 2); }
  const artefact = importTimeline(JSON.parse(readFileSync(values.in, 'utf8')), { profile: values.profile === true && values.debug !== true });
  const out = values.out ?? 'timeline.json';
  writeFileSync(out, JSON.stringify(artefact, null, 1));
  console.log(`${out}: ${artefact.frames.length} frames, ${artefact.evidence}, ${artefact.capture.mode}`);
}
