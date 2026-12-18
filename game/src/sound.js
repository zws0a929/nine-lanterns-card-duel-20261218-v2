// Paper, wood and lantern glass, synthesised with WebAudio — no files,
// no network. Every sound is a short envelope over a few oscillators.

let context = null;

function audio() {
  if (!context) context = new (window.AudioContext || window.webkitAudioContext)();
  if (context.state === "suspended") context.resume();
  return context;
}

function tone(freq, { type = "sine", gain = 0.12, decay = 0.25, delay = 0, slide = null } = {}) {
  const ctx = audio();
  const start = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const amp = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (slide) osc.frequency.exponentialRampToValueAtTime(slide, start + decay);
  amp.gain.setValueAtTime(gain, start);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + decay);
  osc.connect(amp).connect(ctx.destination);
  osc.start(start);
  osc.stop(start + decay + 0.02);
}

function paperSnap(delay = 0) {
  const ctx = audio();
  const start = ctx.currentTime + delay;
  const length = Math.floor(ctx.sampleRate * 0.09);
  const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = ctx.createBufferSource();
  source.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = 1900;
  const amp = ctx.createGain();
  amp.gain.value = 0.16;
  source.connect(filter).connect(amp).connect(ctx.destination);
  source.start(start);
}

/** Named cues the game calls; `muted` silences the whole table. */
export function playCue(name, muted) {
  if (muted) return;
  try {
    if (name === "deal") { paperSnap(); paperSnap(0.09); paperSnap(0.18); }
    else if (name === "pick") tone(660, { type: "triangle", gain: 0.06, decay: 0.12 });
    else if (name === "play") { paperSnap(); tone(392, { type: "triangle", gain: 0.1, decay: 0.2 }); }
    else if (name === "keeper") { paperSnap(0.02); tone(262, { type: "triangle", gain: 0.1, decay: 0.24 }); }
    else if (name === "clash") { tone(140, { type: "sine", gain: 0.22, decay: 0.5, slide: 70 }); paperSnap(0.05); }
    else if (name === "win") [523, 659, 784, 1047].forEach((f, i) => tone(f, { type: "triangle", gain: 0.13, decay: 0.5, delay: i * 0.13 }));
    else if (name === "lose") [392, 330, 262, 196].forEach((f, i) => tone(f, { type: "sine", gain: 0.13, decay: 0.55, delay: i * 0.16 }));
    else if (name === "denied") tone(185, { type: "square", gain: 0.045, decay: 0.14 });
  } catch {
    // A browser that refuses audio simply plays a quieter festival.
  }
}
