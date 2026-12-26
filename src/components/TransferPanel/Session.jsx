import { useEffect, useRef, useState } from 'react'
import { QRCodeSVG } from 'qrcode.react'
import { startTransfer } from '../../transfer'
import s from './TransferPanel.module.css'
export default function Session({ session, files, close }) {
  const { direction, code } = session
  const send = direction === 'send'
  const link = location.origin + location.pathname + '#receive=' + code
  const [status, setStatus] = useState('Starting')
  const [ready, setReady] = useState(false)
  const [stats, setStats] = useState(null)
  const [error, setError] = useState('')
  const [done, setDone] = useState(false)
  const [received, setReceived] = useState([])
  const [copy, setCopy] = useState('')
  const urls = useRef([])
  useEffect(() => {
    let dispose = () => {}
    const timer = setTimeout(() => {
      dispose = startTransfer({
        direction, code, files: send ? files : [],
        onStatus: setStatus, onReady: () => setReady(true), onProgress: setStats,
        onFile: ({ name, blob }) => {
          const url = URL.createObjectURL(blob)
          urls.current.push(url)
          setReceived(previous => [...previous, { name, url, size: blob.size }])
        },
        onComplete: () => setDone(true),
        onError: message => setError(message),
      })
    }, 0)
    return () => { clearTimeout(timer); dispose(); urls.current.forEach(URL.revokeObjectURL); urls.current = [] }
  }, [direction, code, files, send])
  async function copyLink() {
    try { await navigator.clipboard.writeText(link); setCopy('copied') }
    catch { setCopy('manual') }
  }
  return (
    <div className={s.session} aria-live="polite">
      <h2>{error ? 'Transfer failed' : done ? 'Transfer complete' : status}</h2>
      {send && ready && !done && !error && (
        <>
          <QRCodeSVG value={link} size={148} marginSize={3} title="Receive link" />
          <strong>{code.slice(0, 3)} {code.slice(3)}</strong>
          <button onClick={copyLink}>{copy === 'copied' ? 'Copied' : 'Copy invite link'}</button>
          {copy === 'manual' && <input aria-label="Invite link" readOnly value={link} onFocus={event => event.target.select()} />}
          <p>Share this code or link with the receiver. Keep this page open.</p>
        </>
      )}
      {stats && (
        <>
          <progress max="1" value={stats.fraction} />
          <p>{Math.round(stats.fraction * 100)}% · {Math.round(stats.speed / 1024)} KiB/s</p>
        </>
      )}
      {received.length > 0 && (
        <div>
          <p>Save received files:</p>
          {received.map((file, index) => <p key={index}><a href={file.url} download={file.name}>{file.name}</a> ({file.size} bytes)</p>)}
        </div>
      )}
      {error && <p role="alert">{error}</p>}
      <button onClick={close}>{done || error ? 'Done' : 'Cancel'}</button>
    </div>
  )
}
