import Navbar from './components/Navbar/Navbar'
import Hero from './components/Hero/Hero'
import TransferPanel from './components/TransferPanel/TransferPanel'
export default function App() {
  return (
    <>
      <Navbar />
      <main>
        <Hero />
        <TransferPanel />
      </main>
    </>
  )
}
