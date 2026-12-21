import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'

const reportRendererFailure = (source, error) => {
  const message = error?.message || String(error || "Unexpected application error");
  void window.tyepDesktop?.logRendererError({
    source,
    message,
    stack: error?.stack || "",
  }).catch((logError) => console.error("Could not save the application error log:", logError))
  window.dispatchEvent(new CustomEvent("tyep-app-error", {
    detail: { message: "Tyep hit an unexpected error. Your saved orders are safe. Retry or reload the screen." },
  }))
}

window.addEventListener('error', (event) => {
  reportRendererFailure("window.error", event.error || event.message)
})
window.addEventListener('unhandledrejection', (event) => {
  reportRendererFailure("unhandledrejection", event.reason)
})

const hideStartupSplash = () => {
  const splash = document.getElementById('startup-splash')
  if (!splash) return
  splash.classList.add('is-hidden')
  window.setTimeout(() => splash.remove(), 180)
}

window.addEventListener('tyep-first-interactive', hideStartupSplash, { once: true })

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
