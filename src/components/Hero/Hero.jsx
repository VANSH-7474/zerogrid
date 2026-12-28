import s from './Hero.module.css'
export default function Hero() {
  return (
    <header className={s.hero}>
      <h1>
        Share files directly<span>.</span>
      </h1>
      <p>{import.meta.env.MODE === 'lan' ? 'Offline LAN · Trusted Wi-Fi or hotspot only' : 'Peer-to-peer file sharing. No account needed.'}</p>
    </header>
  )
}
