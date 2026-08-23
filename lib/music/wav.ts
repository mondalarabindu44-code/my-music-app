/** 16-bit PCM WAV encoding + waveform peak extraction for rendered AudioBuffers. */

export function encodeWav(buffer: AudioBuffer): Blob {
  const channels = buffer.numberOfChannels
  const frames = buffer.length
  const bytesPerSample = 2
  const blockAlign = channels * bytesPerSample
  const dataSize = frames * blockAlign
  const view = new DataView(new ArrayBuffer(44 + dataSize))

  const writeString = (offset: number, value: string) => {
    for (let i = 0; i < value.length; i++) view.setUint8(offset + i, value.charCodeAt(i))
  }

  writeString(0, 'RIFF')
  view.setUint32(4, 36 + dataSize, true)
  writeString(8, 'WAVE')
  writeString(12, 'fmt ')
  view.setUint32(16, 16, true)
  view.setUint16(20, 1, true) // PCM
  view.setUint16(22, channels, true)
  view.setUint32(24, buffer.sampleRate, true)
  view.setUint32(28, buffer.sampleRate * blockAlign, true)
  view.setUint16(32, blockAlign, true)
  view.setUint16(34, 8 * bytesPerSample, true)
  writeString(36, 'data')
  view.setUint32(40, dataSize, true)

  const data: Float32Array[] = []
  for (let c = 0; c < channels; c++) data.push(buffer.getChannelData(c))

  let offset = 44
  for (let i = 0; i < frames; i++) {
    for (let c = 0; c < channels; c++) {
      const sample = Math.max(-1, Math.min(1, data[c][i]))
      view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7fff, true)
      offset += bytesPerSample
    }
  }

  return new Blob([view.buffer], { type: 'audio/wav' })
}

/** Downsamples the buffer into `count` normalized peaks (0..1) for the waveform UI. */
export function extractPeaks(buffer: AudioBuffer, count = 220): number[] {
  const channel = buffer.getChannelData(0)
  const step = Math.floor(channel.length / count) || 1
  const peaks: number[] = []
  let max = 0

  for (let i = 0; i < count; i++) {
    const start = i * step
    let sum = 0
    for (let j = 0; j < step; j += 8) {
      const v = channel[start + j] ?? 0
      sum += v * v
    }
    const rms = Math.sqrt(sum / Math.max(1, Math.ceil(step / 8)))
    peaks.push(rms)
    if (rms > max) max = rms
  }

  return peaks.map((p) => (max > 0 ? Math.min(1, p / max) : 0))
}
