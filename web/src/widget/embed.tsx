import { createRoot } from 'react-dom/client'
import { setApiBase } from '../lib/api'
import { ChatWidget } from './ChatWidget'
import css from './widget.css?inline'

/**
 * Drop-in chat widget for a client's site:
 * <script src="https://.../widget.js" data-key="WIDGET_KEY" data-api="https://api.example.nl" defer></script>
 * Optional: data-theme="light" (dark is the default).
 * Add the client site's origin (e.g. https://klant.nl) to BD_ALLOWED_ORIGINS in api/.env, or the browser blocks the calls.
 */
export function mountFromScript(script: HTMLScriptElement): HTMLElement {
  const key = script.dataset.key
  if (!key) throw new Error('Black Division widget: data-key is required')
  if (script.dataset.api) setApiBase(script.dataset.api)

  const host = document.createElement('div')
  host.id = 'black-division-chat'
  if (script.dataset.theme === 'light') host.dataset.theme = 'light'
  document.body.appendChild(host)

  const shadow = host.attachShadow({ mode: 'open' })
  const style = document.createElement('style')
  style.textContent = css
  const mount = document.createElement('div')
  shadow.append(style, mount)

  createRoot(mount).render(<ChatWidget widgetKey={key} />)
  return host
}

const current = document.currentScript
if (current instanceof HTMLScriptElement && current.dataset.key) {
  const script = current
  const start = () => mountFromScript(script)
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start)
  else start()
}
