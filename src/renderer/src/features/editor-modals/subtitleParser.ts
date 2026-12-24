export type SubtitleFormat = "srt" | "lrc" | "ass";

export interface SubtitleCue {
  index: number;
  startMs: number;
  endMs: number;
  text: string;
}

const DEFAULT_LRC_TAIL_MS = 3000;
const SRT_RANGE_RE =
  /^(\d{1,2}):([0-5]\d):([0-5]\d)[,.](\d{1,3})[ \t]*-->[ \t]*(\d{1,2}):([0-5]\d):([0-5]\d)[,.](\d{1,3})(?:[ \t].*)?$/;
const LRC_TAG_RE = /\[(\d{1,2}):([0-5]\d)(?:[.:](\d{1,3}))?\]/g;
const LRC_LINE_START_RE = /^\[\d{1,2}:[0-5]\d(?:[.:]\d{1,3})?\]/;
const ASS_FORMAT_LINE_RE = /^Format[ \t]*:/i;
const ASS_DIALOGUE_LINE_RE = /^Dialogue[ \t]*:/i;
const ASS_TIME_RE = /^(\d{1,2}):([0-5]\d):([0-5]\d)[.,](\d{1,3})$/;
const DEFAULT_ASS_COLUMNS = [
  "Layer",
  "Start",
  "End",
  "Style",
  "Name",
  "MarginL",
  "MarginR",
  "MarginV",
  "Effect",
  "Text",
];

function stripBom(raw: string): string {
  return raw.charCodeAt(0) === 0xfeff ? raw.slice(1) : raw;
}

function normalizeNewlines(raw: string): string {
  return stripBom(raw).replace(/\r\n?/g, "\n");
}

function toMillis(hours: number, minutes: number, seconds: number, fracRaw: string): number {
  const padded = fracRaw.length === 1 ? `${fracRaw}00` : fracRaw.length === 2 ? `${fracRaw}0` : fracRaw.slice(0, 3);
  const ms = Number.parseInt(padded || "0", 10);
  return ((hours * 60 + minutes) * 60 + seconds) * 1000 + ms;
}

export function detectSubtitleFormat(raw: string): SubtitleFormat {
  const lines = normalizeNewlines(raw).split("\n");
  let hasSrtRange = false;
  let hasLrcLine = false;

  for (const rawLine of lines) {
    const line = rawLine.trimStart();
    if (!line) continue;
    if (line.slice(0, 13).toLowerCase() === "[script info]" || ASS_DIALOGUE_LINE_RE.test(line)) {
      return "ass";
    }
    if (!hasSrtRange && SRT_RANGE_RE.test(line.trimEnd())) {
      hasSrtRange = true;
    }
    if (!hasLrcLine && LRC_LINE_START_RE.test(line)) {
      hasLrcLine = true;
    }
  }

  if (hasLrcLine && !hasSrtRange) return "lrc";
  return "srt";
}

function parseSrt(raw: string): SubtitleCue[] {
  const blocks = normalizeNewlines(raw).split(/\n(?:[ \t]*\n)+/);
  const cues: SubtitleCue[] = [];

  for (const block of blocks) {
    const lines = block.split("\n");
    while (lines.length > 0 && !lines[0]!.trim()) lines.shift();
    while (lines.length > 0 && !lines[lines.length - 1]!.trim()) lines.pop();
    if (lines.length < 2) continue;

    let timeLineIdx = 0;
    if (/^\d+$/.test(lines[0]!.trim()) && lines[1] && SRT_RANGE_RE.test(lines[1].trim())) {
      timeLineIdx = 1;
    }

    const match = SRT_RANGE_RE.exec(lines[timeLineIdx]!.trim());
    if (!match) continue;

    const startMs = toMillis(
      Number.parseInt(match[1]!, 10),
      Number.parseInt(match[2]!, 10),
      Number.parseInt(match[3]!, 10),
      match[4]!,
    );
    const endMs = toMillis(
      Number.parseInt(match[5]!, 10),
      Number.parseInt(match[6]!, 10),
      Number.parseInt(match[7]!, 10),
      match[8]!,
    );
    if (!Number.isFinite(startMs) || !Number.isFinite(endMs) || endMs <= startMs) continue;

    const text = lines.slice(timeLineIdx + 1).join("\n").trim();
    if (!text) continue;

    cues.push({ index: cues.length + 1, startMs, endMs, text });
  }

  return cues;
}

function parseLrc(raw: string): SubtitleCue[] {
  const lines = normalizeNewlines(raw).split("\n");
  const entries: Array<{ startMs: number; text: string }> = [];

  for (const line of lines) {
    LRC_TAG_RE.lastIndex = 0;
    const timestamps: number[] = [];
    let lastEnd = 0;
    let match: RegExpExecArray | null;
    while ((match = LRC_TAG_RE.exec(line)) !== null) {
      if (match.index !== lastEnd && line.slice(lastEnd, match.index).trim()) {
        break;
      }
      const minutes = Number.parseInt(match[1]!, 10);
      const seconds = Number.parseInt(match[2]!, 10);
      const frac = match[3] ?? "0";
      timestamps.push(toMillis(0, minutes, seconds, frac));
      lastEnd = match.index + match[0].length;
    }
    if (timestamps.length === 0) continue;
    const text = line.slice(lastEnd).trim();
    for (const startMs of timestamps) {
      if (Number.isFinite(startMs)) entries.push({ startMs, text });
    }
  }

  entries.sort((a, b) => a.startMs - b.startMs);

  const cues: SubtitleCue[] = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i]!;
    if (!entry.text) continue;
    const next = entries.slice(i + 1).find((candidate) => candidate.startMs > entry.startMs);
    const endMs = next ? next.startMs : entry.startMs + DEFAULT_LRC_TAIL_MS;
    if (endMs <= entry.startMs) continue;
    cues.push({ index: cues.length + 1, startMs: entry.startMs, endMs, text: entry.text });
  }

  return cues;
}

function parseAssTime(raw: string): number | null {
  const match = ASS_TIME_RE.exec(raw.trim());
  if (!match) return null;
  return toMillis(
    Number.parseInt(match[1]!, 10),
    Number.parseInt(match[2]!, 10),
    Number.parseInt(match[3]!, 10),
    match[4]!,
  );
}

function splitAssFields(payload: string, fieldCount: number): string[] {
  const fields: string[] = [];
  let cursor = 0;
  for (let i = 0; i < fieldCount - 1; i += 1) {
    const comma = payload.indexOf(",", cursor);
    if (comma === -1) return fields;
    fields.push(payload.slice(cursor, comma));
    cursor = comma + 1;
  }
  fields.push(payload.slice(cursor));
  return fields;
}

function parseAss(raw: string): SubtitleCue[] {
  const lines = normalizeNewlines(raw).split("\n");
  let columns = DEFAULT_ASS_COLUMNS;
  let inEvents = false;
  let sawEventsHeader = false;
  const cues: SubtitleCue[] = [];

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith(";")) continue;

    if (line.startsWith("[") && line.endsWith("]")) {
      const section = line.slice(1, -1).trim().toLowerCase();
      inEvents = section === "events";
      if (inEvents) sawEventsHeader = true;
      continue;
    }

    if (sawEventsHeader && !inEvents) continue;

    if (ASS_FORMAT_LINE_RE.test(line)) {
      const parsedCols = line
        .slice(line.indexOf(":") + 1)
        .split(",")
        .map((col) => col.trim().toLowerCase());
      if (parsedCols.includes("start") && parsedCols.includes("end") && parsedCols.includes("text")) {
        columns = parsedCols;
      }
      continue;
    }

    if (!ASS_DIALOGUE_LINE_RE.test(line)) continue;
    const payload = line.slice(line.indexOf(":") + 1).trimStart();
    const fields = splitAssFields(payload, columns.length);
    if (fields.length < columns.length) continue;

    const lowerCols = columns.map((c) => c.toLowerCase());
    const startIdx = lowerCols.indexOf("start");
    const endIdx = lowerCols.indexOf("end");
    const textIdx = lowerCols.indexOf("text");
    if (startIdx === -1 || endIdx === -1 || textIdx === -1) continue;

    const startMs = parseAssTime(fields[startIdx]!);
    const endMs = parseAssTime(fields[endIdx]!);
    if (startMs === null || endMs === null || endMs <= startMs) continue;

    const cleanedText = fields[textIdx]!
      .replace(/\{[^}]*\}/g, "")
      .replace(/\\[Nn]/g, "\n")
      .replace(/\\h/g, " ")
      .trim();
    if (!cleanedText) continue;

    cues.push({ index: cues.length + 1, startMs, endMs, text: cleanedText });
  }

  return cues;
}

export function parseSubtitles(raw: string, format?: SubtitleFormat): SubtitleCue[] {
  if (!raw || typeof raw !== "string") return [];
  const effectiveFormat = format ?? detectSubtitleFormat(raw);
  if (effectiveFormat === "lrc") return parseLrc(raw);
  if (effectiveFormat === "ass") return parseAss(raw);
  return parseSrt(raw);
}

export function formatSrtTimestamp(ms: number): string {
  const safe = Math.max(0, Math.round(Number.isFinite(ms) ? ms : 0));
  const hours = Math.floor(safe / 3600000);
  const minutes = Math.floor((safe % 3600000) / 60000);
  const seconds = Math.floor((safe % 60000) / 1000);
  const millis = safe % 1000;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")},${String(millis).padStart(3, "0")}`;
}

export function serializeSrt(cues: readonly SubtitleCue[]): string {
  return cues
    .map((cue) => {
      const text = cue.text.trim();
      if (!text) return null;
      const startMs = Math.max(0, Number.isFinite(cue.startMs) ? cue.startMs : 0);
      const endMs = Math.max(startMs, Number.isFinite(cue.endMs) ? cue.endMs : startMs);
      return { startMs, endMs, text };
    })
    .filter((item): item is { startMs: number; endMs: number; text: string } => item !== null)
    .map(
      (item, idx) =>
        `${idx + 1}\n${formatSrtTimestamp(item.startMs)} --> ${formatSrtTimestamp(item.endMs)}\n${item.text}`,
    )
    .join("\n\n");
}

export function serializeTxt(cues: readonly SubtitleCue[]): string {
  return cues
    .map((cue) => cue.text.trim())
    .filter(Boolean)
    .join("\n");
}
