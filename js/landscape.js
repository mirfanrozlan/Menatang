// Shared by both playable builds. A modal keeps the game and any open
// nickname or collection dialog intact underneath the rotation prompt.
export function landscapeGate(clearInput, signal) {
  const portrait = matchMedia('(orientation: portrait)')
  const touch = matchMedia('(pointer: coarse)')
  const gate = document.createElement('dialog')
  gate.id = 'rotate-phone'
  gate.setAttribute('aria-labelledby', 'rotate-title')
  gate.innerHTML = `
    <style>
      #rotate-phone {
        inset:0;margin:auto;width:min(86vw,380px);max-height:94dvh;padding:38px 22px;
        text-align:center;color:#fff3cf;background:linear-gradient(145deg,#315b40,#123429);
        border:3px solid #ffda87;border-radius:34px;outline:0;
        box-shadow:inset 0 0 0 2px #8c6737,0 14px 48px #07191488;
        font:600 16px/1.45 system-ui,sans-serif
      }
      #rotate-phone::backdrop {background:radial-gradient(ellipse at 45% 24%,#37673f,#092924 82%)}
      #rotate-phone svg {width:116px;height:102px;display:block;margin:0 auto 18px;color:#ffdc82}
      #rotate-phone h2 {font:bold clamp(23px,6.7vw,30px) Georgia,serif;color:#fff2c6;margin:0}
      #rotate-phone p {margin:12px auto 0;max-width:25ch;color:#e1eed8;font:inherit}
      #rotate-phone strong {display:block;margin-bottom:24px;letter-spacing:.16em;color:#ffe092;text-transform:uppercase;font-size:12px}
    </style>
    <strong>Creature Rancher</strong>
    <svg viewBox="0 0 120 105" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
      <rect x="16" y="7" width="44" height="81" rx="9" opacity=".32"/>
      <path d="M73 10Q94 13 99 32M88 26L100 34L106 21"/>
      <rect x="20" y="44" width="90" height="50" rx="10" fill="#133c2f"/>
      <path d="M100 65V73"/>
      <g stroke="none" fill="#ffdb73">
        <ellipse cx="50" cy="66" rx="3.2" ry="4"/><ellipse cx="58" cy="61" rx="3.2" ry="4"/>
        <ellipse cx="66" cy="61" rx="3.2" ry="4"/><ellipse cx="74" cy="66" rx="3.2" ry="4"/>
        <path d="M62 67C55 67 46 84 57 80Q62 78 67 80C78 84 69 67 62 67"/>
      </g>
    </svg>
    <h2 id="rotate-title">Rotate your phone</h2>
    <p>Turn your phone sideways to play in landscape.</p>`
  document.body.append(gate)
  gate.oncancel = event => event.preventDefault()
  function refresh() {
    const blocked = portrait.matches && (touch.matches || navigator.maxTouchPoints > 0)
    if (blocked && !gate.open) {
      clearInput()
      gate.showModal()
    } else if (!blocked && gate.open) gate.close()
  }
  portrait.addEventListener('change', refresh, { signal })
  touch.addEventListener('change', refresh, { signal })
  signal?.addEventListener('abort', () => gate.remove(), { once: true })
  refresh()
  return gate
}
