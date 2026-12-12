import { useAppStore } from "../store/useAppStore";
import type { NoiseType } from "../types";
import { loadAudioDataUrl } from "./noiseFile";

interface Channel {
  type: NoiseType;
  source: AudioBufferSourceNode;
  gain: GainNode;
}

// One shared graph: source → gain → master → highpass → lowshelf → lowpass → out.
// High-pass frequency differs per scene; lowshelf / lowpass follow the user's
// bass and tone sliders so every sound (including a custom file) is shaped.
let ctx: AudioContext | null = null;
let master: GainNode | null = null;
let highPass: BiquadFilterNode | null = null;
let lowShelf: BiquadFilterNode | null = null;
let lowPass: BiquadFilterNode | null = null;
let current: Channel | null = null;

// Decoded custom (local file) audio, cached by path.
let custom: { path: string; buffer: AudioBuffer } | null = null;
let customToken = 0;

const HIGH_PASS_HZ: Record<NoiseType, number> = {
  off: 0,
  light_rain: 700,
  medium_rain: 420,
  heavy_rain: 180,
  campfire: 55,
  forest: 340,
  classroom: 120,
  library: 90,
  custom: 40,
};

function ensureGraph(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctx) {
    const Ctor =
      window.AudioContext ||
      (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    ctx = new Ctor();
    master = ctx.createGain();
    master.gain.value = 0;
    highPass = ctx.createBiquadFilter();
    highPass.type = "highpass";
    highPass.frequency.value = HIGH_PASS_HZ.off;
    highPass.Q.value = 0.6;
    lowShelf = ctx.createBiquadFilter();
    lowShelf.type = "lowshelf";
    lowShelf.frequency.value = 320;
    lowShelf.gain.value = 0;
    lowPass = ctx.createBiquadFilter();
    lowPass.type = "lowpass";
    lowPass.frequency.value = 12000;
    master.connect(highPass).connect(lowShelf).connect(lowPass).connect(ctx.destination);
  }
  return ctx;
}

interface RainParams {
  seconds: number;
  bedGain: number;
  bedBright: number;
  dropletRate: number;
  dropletLen: number;
  dropletAmp: number;
  dropletAmpVar: number;
  splashRate: number;
  splashLen: number;
  splashAmp: number;
}

/**
 * Three-layer rain: a smoothed "shower" bed, a soft low rumble, and many small
 * droplet transients with random length / amplitude / decay. The droplets give
 * the pitter-patter granularity that a flat filtered noise bed lacks.
 */
function rainBuffer(context: AudioContext, p: RainParams): AudioBuffer {
  const length = Math.floor(context.sampleRate * p.seconds);
  const data = new Float32Array(length);
  let hiss = 0;
  let rumble = 0;
  let dropTimer = 0;
  let dropLen = 1;
  let dropAmp = 0;
  let dropTau = 1;
  let splashTimer = 0;
  let splashLen = 1;
  let splashAmp = 0;
  for (let i = 0; i < length; i++) {
    const w = Math.random() * 2 - 1;
    hiss += p.bedBright * (w - hiss);
    rumble += 0.018 * (w - rumble);
    let v = hiss * p.bedGain + rumble * p.bedGain * 0.35;

    if (dropTimer > 0) {
      v += (Math.random() * 2 - 1) * dropAmp * Math.exp(-(dropLen - dropTimer) / dropTau);
      dropTimer--;
    } else if (Math.random() < p.dropletRate) {
      dropLen = Math.max(20, Math.floor(p.dropletLen * (0.5 + Math.random())));
      dropTimer = dropLen;
      dropAmp = p.dropletAmp + Math.random() * p.dropletAmpVar;
      dropTau = Math.max(8, dropLen * 0.32);
    }

    if (splashTimer > 0) {
      v += (Math.random() * 2 - 1) * splashAmp * Math.exp(-(splashLen - splashTimer) / 90);
      splashTimer--;
    } else if (p.splashRate > 0 && Math.random() < p.splashRate) {
      splashLen = Math.floor(p.splashLen * (0.6 + Math.random() * 0.8));
      splashTimer = splashLen;
      splashAmp = p.splashAmp * (0.7 + Math.random() * 0.6);
    }

    data[i] = v;
  }
  const buffer = context.createBuffer(1, length, context.sampleRate);
  buffer.copyToChannel(data, 0);
  return buffer;
}

const LIGHT_RAIN: RainParams = {
  seconds: 10,
  bedGain: 0.16,
  bedBright: 0.28,
  dropletRate: 1 / 3200,
  dropletLen: 160,
  dropletAmp: 0.2,
  dropletAmpVar: 0.16,
  splashRate: 0,
  splashLen: 0,
  splashAmp: 0,
};
const MEDIUM_RAIN: RainParams = {
  seconds: 10,
  bedGain: 0.32,
  bedBright: 0.32,
  dropletRate: 1 / 950,
  dropletLen: 190,
  dropletAmp: 0.3,
  dropletAmpVar: 0.26,
  splashRate: 0,
  splashLen: 0,
  splashAmp: 0,
};
const HEAVY_RAIN: RainParams = {
  seconds: 10,
  bedGain: 0.5,
  bedBright: 0.36,
  dropletRate: 1 / 240,
  dropletLen: 210,
  dropletAmp: 0.26,
  dropletAmpVar: 0.3,
  splashRate: 1 / 4500,
  splashLen: 700,
  splashAmp: 0.45,
};

function campfireBuffer(context: AudioContext): AudioBuffer {
  const length = context.sampleRate * 10;
  const data = new Float32Array(length);
  let rumble = 0;
  let flame = 0;
  let crackTimer = 0;
  let crackLen = 1;
  let crackAmp = 0;
  let crackTau = 1;
  for (let i = 0; i < length; i++) {
    const w = Math.random() * 2 - 1;
    rumble += 0.015 * (w - rumble);
    flame += 0.15 * (w - flame);
    let v = rumble * 0.55 + flame * 0.18;
    if (crackTimer > 0) {
      v += (Math.random() * 2 - 1) * crackAmp * Math.exp(-(crackLen - crackTimer) / crackTau);
      crackTimer--;
    } else if (Math.random() < 1 / 230) {
      crackLen = 8 + Math.floor(Math.random() * 55);
      crackTimer = crackLen;
      crackAmp = 0.25 + Math.random() * 0.55;
      crackTau = Math.max(3, crackLen * 0.3);
    } else if (Math.random() < 1 / 15000) {
      crackLen = 140;
      crackTimer = crackLen;
      crackAmp = 0.9;
      crackTau = 22;
    }
    data[i] = v;
  }
  const buffer = context.createBuffer(1, length, context.sampleRate);
  buffer.copyToChannel(data, 0);
  return buffer;
}

function forestBuffer(context: AudioContext): AudioBuffer {
  const length = context.sampleRate * 12;
  const data = new Float32Array(length);
  let wind = 0;
  let canopy = 0;
  let env = 0.4;
  let envTarget = 0.4;
  for (let i = 0; i < length; i++) {
    const w = Math.random() * 2 - 1;
    wind += 0.035 * (w - wind);
    canopy += 0.45 * (w - canopy);
    if (i % 2200 === 0) envTarget = 0.15 + Math.random() * 0.6;
    env += 0.0012 * (envTarget - env);
    data[i] = wind * 0.32 + canopy * env * 0.28;
  }
  const buffer = context.createBuffer(1, length, context.sampleRate);
  buffer.copyToChannel(data, 0);
  return buffer;
}

function classroomBuffer(context: AudioContext): AudioBuffer {
  const length = context.sampleRate * 10;
  const data = new Float32Array(length);
  let murmur = 0;
  for (let i = 0; i < length; i++) {
    const w = Math.random() * 2 - 1;
    murmur += 0.05 * (w - murmur);
    data[i] = murmur * 0.55 + (w - murmur) * 0.1;
  }
  const buffer = context.createBuffer(1, length, context.sampleRate);
  buffer.copyToChannel(data, 0);
  return buffer;
}

function libraryBuffer(context: AudioContext): AudioBuffer {
  const length = context.sampleRate * 10;
  const data = new Float32Array(length);
  let murmur = 0;
  for (let i = 0; i < length; i++) {
    const w = Math.random() * 2 - 1;
    murmur += 0.04 * (w - murmur);
    data[i] = murmur * 0.14;
  }
  const buffer = context.createBuffer(1, length, context.sampleRate);
  buffer.copyToChannel(data, 0);
  return buffer;
}

function buildBuffer(context: AudioContext, type: NoiseType): AudioBuffer {
  switch (type) {
    case "light_rain":
      return rainBuffer(context, LIGHT_RAIN);
    case "medium_rain":
      return rainBuffer(context, MEDIUM_RAIN);
    case "heavy_rain":
      return rainBuffer(context, HEAVY_RAIN);
    case "campfire":
      return campfireBuffer(context);
    case "forest":
      return forestBuffer(context);
    case "classroom":
      return classroomBuffer(context);
    case "library":
      return libraryBuffer(context);
    default:
      return context.createBuffer(1, 1, context.sampleRate);
  }
}

function startBuffer(buffer: AudioBuffer, type: NoiseType): void {
  if (!ctx || !master) return;
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  source.loop = true;
  const gain = ctx.createGain();
  gain.gain.value = 0.9;
  source.connect(gain).connect(master);
  source.start();
  current = { type, source, gain };
}

function start(type: NoiseType): void {
  const context = ensureGraph();
  if (!context) return;
  startBuffer(buildBuffer(context, type), type);
}

function release(channel: Channel): void {
  if (!ctx) return;
  try {
    channel.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.25);
  } catch {
    /* ignore */
  }
  const stop = () => {
    try {
      channel.source.stop();
    } catch {
      /* ignore */
    }
  };
  setTimeout(stop, 400);
}

async function decodeCustom(context: AudioContext, path: string): Promise<AudioBuffer> {
  const dataUrl = await loadAudioDataUrl(path);
  const response = await fetch(dataUrl);
  if (!response.ok) throw new Error("audio fetch failed");
  return await context.decodeAudioData(await response.arrayBuffer());
}

/**
 * Applies the chosen sound to the running timer. `customNoise` is the stored
 * file path when `type` is `custom`; it is decoded on demand and cached so
 * pausing / resuming does not re-read the file.
 */
export function syncNoise(
  playing: boolean,
  type: NoiseType,
  volume: number,
  tone: number,
  bass: number,
  customNoise: string | null,
): void {
  const context = ensureGraph();
  if (!context || !master || !highPass || !lowShelf || !lowPass) return;

  if (!playing || type === "off") {
    if (current) {
      release(current);
      current = null;
    }
    return;
  }

  void context.resume();
  const now = context.currentTime;
  master.gain.setTargetAtTime(Math.max(0, Math.min(1, volume)), now, 0.4);
  highPass.frequency.setTargetAtTime(HIGH_PASS_HZ[type], now, 0.1);
  highPass.type = "highpass";
  lowShelf.gain.setTargetAtTime(Math.max(-12, Math.min(12, bass)), now, 0.1);
  lowPass.frequency.setTargetAtTime(300 + Math.max(0, Math.min(1, tone)) * 11700, now, 0.1);

  const sameChannel =
    current?.type === type && (type !== "custom" || custom?.path === customNoise);
  if (sameChannel) return;
  if (current) {
    release(current);
    current = null;
  }

  if (type === "custom") {
    if (!customNoise) return;
    if (custom?.path === customNoise) {
      startBuffer(custom.buffer, "custom");
      return;
    }
    const token = ++customToken;
    void (async () => {
      try {
        const buffer = await decodeCustom(context, customNoise);
        if (token !== customToken) return;
        custom = { path: customNoise, buffer };
        const { timer, settings } = useAppStore.getState();
        if (
          timer.running &&
          settings.noise === "custom" &&
          settings.customNoise === customNoise
        ) {
          startBuffer(buffer, "custom");
        }
      } catch {
        // File moved / unsupported codec: stay silent rather than crash.
      }
    })();
    return;
  }

  start(type);
}

/** Tears down the whole audio graph; call on window unload. */
export async function disposeNoise(): Promise<void> {
  if (current) {
    try {
      current.source.stop();
    } catch {
      /* ignore */
    }
    current = null;
  }
  custom = null;
  customToken++;
  if (ctx) {
    try {
      await ctx.close();
    } catch {
      /* ignore */
    }
    ctx = null;
    master = null;
    highPass = null;
    lowShelf = null;
    lowPass = null;
  }
}
