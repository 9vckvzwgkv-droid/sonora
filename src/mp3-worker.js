importScripts("../vendor/lamejs-1.2.1.min.js");

const BLOCK_SIZE = 1152;

function toPcm16(samples, start, end) {
  const pcm = new Int16Array(end - start);
  for (let index = start; index < end; index += 1) {
    const sample = Math.max(-1, Math.min(1, samples[index]));
    pcm[index - start] = sample < 0 ? Math.round(sample * 32768) : Math.round(sample * 32767);
  }
  return pcm;
}

self.onmessage = ({ data }) => {
  try {
    const left = new Float32Array(data.left);
    const right = new Float32Array(data.right);
    const encoder = new lamejs.Mp3Encoder(2, data.sampleRate, data.bitRate || 192);
    const chunks = [];

    for (let start = 0; start < left.length; start += BLOCK_SIZE) {
      const end = Math.min(start + BLOCK_SIZE, left.length);
      const encoded = encoder.encodeBuffer(toPcm16(left, start, end), toPcm16(right, start, end));
      if (encoded?.length) chunks.push(new Uint8Array(encoded));
      if (start % (BLOCK_SIZE * 24) === 0) {
        self.postMessage({ type: "progress", value: end / left.length });
      }
    }

    const finalChunk = encoder.flush();
    if (finalChunk?.length) chunks.push(new Uint8Array(finalChunk));

    const length = chunks.reduce((total, chunk) => total + chunk.length, 0);
    const output = new Uint8Array(length);
    let offset = 0;
    chunks.forEach((chunk) => {
      output.set(chunk, offset);
      offset += chunk.length;
    });
    self.postMessage({ type: "complete", buffer: output.buffer }, [output.buffer]);
  } catch (error) {
    self.postMessage({ type: "error", message: error?.message || "L'encodage MP3 a échoué." });
  }
};
