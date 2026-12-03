export function encodeAudioBufferMp3(audioBuffer, bitRate = 192, onProgress = () => {}) {
  return new Promise((resolve, reject) => {
    let worker;
    let settled = false;
    try {
      worker = new Worker(new URL("./mp3-worker.js", import.meta.url));
    } catch (error) {
      reject(new Error("L'encodage MP3 par Worker n'est pas disponible dans ce navigateur."));
      return;
    }

    const finish = (callback, value) => {
      if (settled) return;
      settled = true;
      worker.terminate();
      callback(value);
    };

    worker.onmessage = ({ data }) => {
      if (data.type === "progress") {
        try {
          onProgress(data.value);
        } catch (error) {
          finish(reject, error);
        }
      } else if (data.type === "complete") {
        finish(resolve, new Blob([data.buffer], { type: "audio/mpeg" }));
      } else if (data.type === "error") {
        finish(reject, new Error(data.message));
      }
    };
    worker.onerror = (event) => finish(reject, new Error(event.message || "Le Worker MP3 n'a pas pu démarrer."));
    worker.onmessageerror = () => finish(reject, new Error("La réponse de l'encodeur MP3 est illisible."));

    const left = new Float32Array(audioBuffer.getChannelData(0));
    const rightSource = audioBuffer.numberOfChannels > 1 ? audioBuffer.getChannelData(1) : audioBuffer.getChannelData(0);
    const right = new Float32Array(rightSource);
    try {
      worker.postMessage({ left: left.buffer, right: right.buffer, sampleRate: audioBuffer.sampleRate, bitRate }, [left.buffer, right.buffer]);
    } catch (error) {
      finish(reject, new Error(error.message || "L'export MP3 n'a pas pu être préparé."));
    }
  });
}
