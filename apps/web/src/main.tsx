import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.tsx'
import { applyTheme, useTheme } from './store/themeStore'

// Set the saved theme before the first paint so the page doesn't flash the default one.
applyTheme(useTheme.getState().theme)

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
