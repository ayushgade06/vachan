// Runs on the audio thread: gathers about 20 ms of sound and hands it over as 16-bit samples.
class Recorder extends AudioWorkletProcessor {
  constructor() {
    super()
    this.size = Math.round(sampleRate * 0.02)
    this.buffer = new Int16Array(this.size)
    this.n = 0
  }
  process(inputs) {
    const channel = inputs[0][0]
    if (!channel) return true
    for (const x of channel) {
      this.buffer[this.n++] = Math.max(-1, Math.min(1, x)) * 32767
      if (this.n === this.size) {
        this.port.postMessage(this.buffer, [this.buffer.buffer])
        this.buffer = new Int16Array(this.size)
        this.n = 0
      }
    }
    return true
  }
}
registerProcessor('recorder', Recorder)
