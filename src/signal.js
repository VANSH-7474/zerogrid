export async function encodeSignal({ type, sdp }) {
  const bytes = new Blob([sdp]).stream().pipeThrough(new CompressionStream('deflate'))
  const raw = new Uint8Array(await new Response(bytes).arrayBuffer())
  return 'ZG1.' + type + '.' + btoa(String.fromCharCode(...raw))
}

export async function decodeSignal(text, expected) {
  const prefix = 'ZG1.' + expected + '.'
  if (!text.startsWith(prefix) || text.length > 24000) throw Error('Wrong pairing code')
  const raw = Uint8Array.from(atob(text.slice(prefix.length)), c => c.charCodeAt(0))
  const reader = new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate')).getReader()
  const chunks = []
  let size = 0
  while (true) {
    const { done, value } = await reader.read()
    if (done) break
    size += value.length
    if (size > 65536) {
      await reader.cancel()
      throw Error('Code too large')
    }
    chunks.push(value)
  }
  const sdp = await new Blob(chunks).text()
  if (!sdp.startsWith('v=0') || !sdp.includes('m=application ') || /^m=(audio|video)/m.test(sdp)) throw Error('Invalid pairing data')
  return { type: expected, sdp }
}
