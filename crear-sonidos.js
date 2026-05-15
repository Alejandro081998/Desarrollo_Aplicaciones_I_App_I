const fs = require("fs");
const path = require("path");

const outDir = path.join(__dirname, "assets", "sounds");
fs.mkdirSync(outDir, { recursive: true });

const sampleRate = 44100;

function writeWav(fileName, samples) {
  const numChannels = 1;
  const bitsPerSample = 16;
  const byteRate = sampleRate * numChannels * (bitsPerSample / 8);
  const blockAlign = numChannels * (bitsPerSample / 8);
  const dataSize = samples.length * 2;
  const buffer = Buffer.alloc(44 + dataSize);

  buffer.write("RIFF", 0);
  buffer.writeUInt32LE(36 + dataSize, 4);
  buffer.write("WAVE", 8);
  buffer.write("fmt ", 12);
  buffer.writeUInt32LE(16, 16);
  buffer.writeUInt16LE(1, 20);
  buffer.writeUInt16LE(numChannels, 22);
  buffer.writeUInt32LE(sampleRate, 24);
  buffer.writeUInt32LE(byteRate, 28);
  buffer.writeUInt16LE(blockAlign, 32);
  buffer.writeUInt16LE(bitsPerSample, 34);
  buffer.write("data", 36);
  buffer.writeUInt32LE(dataSize, 40);

  samples.forEach((sample, index) => {
    const value = Math.max(-1, Math.min(1, sample));
    buffer.writeInt16LE(value * 32767, 44 + index * 2);
  });

  fs.writeFileSync(path.join(outDir, fileName), buffer);
}

function tone(freq, duration, volume = 0.25) {
  const total = Math.floor(sampleRate * duration);
  const samples = [];

  for (let i = 0; i < total; i++) {
    const t = i / sampleRate;
    const fade = Math.min(1, i / 800, (total - i) / 800);
    samples.push(Math.sin(2 * Math.PI * freq * t) * volume * fade);
  }

  return samples;
}

function silence(duration) {
  return Array(Math.floor(sampleRate * duration)).fill(0);
}

function concat(...parts) {
  return parts.flat();
}

writeWav(
  "correct.wav",
  concat(
    tone(660, 0.12, 0.8),
    tone(880, 0.16, 0.8)
  )
);

writeWav(
  "wrong.wav",
  concat(
    tone(220, 0.16, 0.85),
    silence(0.04),
    tone(160, 0.22, 0.85)
  )
);

writeWav(
  "timeout.wav",
  concat(
    tone(440, 0.12, 0.85),
    silence(0.05),
    tone(440, 0.12, 0.85),
    silence(0.05),
    tone(220, 0.25, 0.85)
  )
);

writeWav(
  "background.wav",
  concat(
    tone(261.63, 0.28, 0.25),
    tone(329.63, 0.28, 0.25),
    tone(392.0, 0.28, 0.25),
    tone(329.63, 0.28, 0.25),
    tone(293.66, 0.28, 0.25),
    tone(349.23, 0.28, 0.25),
    tone(440.0, 0.28, 0.25),
    tone(349.23, 0.28, 0.25)
  )
);

writeWav(
  "tick.wav",
  concat(
    tone(900, 0.055, 0.65),
    silence(0.035),
    tone(700, 0.045, 0.55)
  ));
  
writeWav(
  "finish.wav",
  concat(
    tone(523.25, 0.16, 0.8),
    tone(659.25, 0.16, 0.8),
    tone(783.99, 0.22, 0.85),
    silence(0.05),
    tone(1046.5, 0.35, 0.9)
  )
);

console.log("Sonidos creados correctamente en assets/sounds");