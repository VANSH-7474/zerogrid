// UI fixture only. No connections, uploads or reads of file contents.
export function createRoomCode() {
  return String(
    100000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 900000),
  )
}
export function startTransfer({
  direction,
  code,
  files,
  onProgress,
  onComplete,
  onError,
}) {
  if (!code || (direction === 'send' && !files.length)) {
    onError('Choose files and a room before starting.')
    return () => {}
  }
  const total =
    direction === 'send'
      ? files.reduce((n, item) => n + item.file.size, 0)
      : 24 * 1024 ** 2
  const start = performance.now()
  const timer = setInterval(() => {
    const fraction = Math.min(1, (performance.now() - start) / 8000)
    onProgress({
      fraction,
      speed: total / 8,
      seconds: Math.ceil((1 - fraction) * 8),
    })
    if (fraction === 1) {
      clearInterval(timer)
      onComplete()
    }
  }, 120)
  return () => clearInterval(timer)
}
