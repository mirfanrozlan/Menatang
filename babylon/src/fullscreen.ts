// Hide the browser's bars on phones and hold the screen sideways. Browsers only
// allow this from a tap. iPhones that refuse it can use the home screen icon.
type Root = HTMLElement & { webkitRequestFullscreen?: () => void }
type Turn = ScreenOrientation & { lock?: (to: string) => Promise<void> }

export async function fullscreen() {
  const root = document.documentElement as Root
  try {
    if (!document.fullscreenElement) {
      if (root.requestFullscreen) await root.requestFullscreen({ navigationUI: 'hide' })
      else root.webkitRequestFullscreen?.()
    }
    await (screen.orientation as Turn | undefined)?.lock?.('landscape')
  } catch {
    // Not supported or not allowed here. The game still plays in the window.
  }
}

export function keepFullscreen(touch: () => boolean) {
  // Leaving for another app drops full screen, so take it back on the first tap
  // after returning. Someone who closes it on purpose is left alone.
  let returning = false
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) returning = true
  })
  document.addEventListener('click', (e) => {
    const at = e.target as Element
    if (!touch() || !(returning || at.closest('#play, #rotate-phone'))) return
    returning = false
    void fullscreen()
  }, { capture: true })
}
