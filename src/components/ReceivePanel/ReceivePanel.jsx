import { useState } from 'react'
import { ArrowDownLeft, KeyRound } from 'lucide-react'
import s from './ReceivePanel.module.css'
export function readCode(value) {
  const raw = value.trim().split('#receive=').pop().replace(/[ -]/g, '')
  return /^\d{6}$/.test(raw) ? raw : ''
}
export default function ReceivePanel({ onJoin, code, setCode }) {
  const [error, setError] = useState('')
  function join(e) {
    e.preventDefault()
    const valid = readCode(code)
    if (!valid) {
      setError('Enter six digits or paste a ZeroGrid invite link.')
      return
    }
    onJoin(valid)
  }
  return (
    <form className={s.form} onSubmit={join}>
      <KeyRound size={32} color="var(--accent)" />
      <h2>Receive files</h2>
      <label htmlFor="room">Enter the sender’s code or paste a link.</label>
      <input
        id="room"
        autoComplete="one-time-code"
        inputMode="numeric"
        placeholder="000 000"
        value={code}
        onChange={(e) => {
          const input = e.target.value
          setCode(readCode(input) || input)
          setError('')
        }}
      />
      {error && <p role="alert">{error}</p>}
      <button className="primary">
        <ArrowDownLeft size={18} />
        Start receive
      </button>
    </form>
  )
}
