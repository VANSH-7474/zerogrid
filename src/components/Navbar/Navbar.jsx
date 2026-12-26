import { Sun, Moon, X, CircleHelp } from 'lucide-react'
import logo from '../../assets/logo.png'
import { useState, useEffect, useRef } from 'react'
import s from './Navbar.module.css'

export default function Navbar() {
  const dialog = useRef(null)
  const [dark, setDark] = useState(() => {
    try {
      return localStorage.getItem('theme') !== 'light'
    } catch {
      return true
    }
  })
  useEffect(() => {
    const theme = dark ? 'dark' : 'light'
    document.documentElement.dataset.theme = theme
    try {
      localStorage.setItem('theme', theme)
    } catch {
      /* Private browsing may block storage. */
    }
  }, [dark])
  return (
    <nav className={s.nav}>
      <strong>
        <img src={logo} alt="" />
        ZeroGrid
      </strong>
      <div>
        <button onClick={() => dialog.current.showModal()}>
          <CircleHelp size={17} />
          How it works
        </button>
        {import.meta.env.VITE_REPO_URL?.startsWith('https://github.com/') && (
          <a href={import.meta.env.VITE_REPO_URL}>GitHub</a>
        )}
        <button
          aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
          onClick={() => setDark(!dark)}
        >
          {dark ? <Sun size={21} /> : <Moon size={21} />}
        </button>
      </div>
      <dialog ref={dialog} aria-labelledby="guide">
        <button aria-label="Close" onClick={() => dialog.current.close()}>
          <X />
        </button>
        <h2 id="guide">How it works</h2>
        <p>
          1. Choose files or drag them into Send. You can add more files or
          remove individual ones.
        </p>
        <p>
          2. Share the room code or invite link with the receiver. Keep the sender page open.
        </p>
        <p>
          3. The receiver enters the code and saves the files after the transfer completes.
        </p>
      </dialog>
    </nav>
  )
}
