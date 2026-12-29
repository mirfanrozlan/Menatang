// The logo, the Play Game button and the loading bar drawn over the title scene.
const frame = () =>
  new Promise<void>((done) => {
    // Let the title paint. Background tabs get no animation frames, so don't wait for one there.
    const timer = setTimeout(done, 250)
    requestAnimationFrame(() =>
      setTimeout(() => {
        clearTimeout(timer)
        done()
      }),
    )
  })
const wait = (ms: number) => new Promise<void>((done) => setTimeout(done, ms))

// Pictures the HUD, bag and creature cards use. Fetched here so none pop in later.
const pictures = [
  ...['normal', 'golden', 'albino', 'shadow', 'blossom', 'moonlight', 'C002', 'C003'].map((n) => './portraits/' + n + '.png'),
  ...['berry', 'carrot', 'golden', 'moonberry', 'shadowberry', 'spirit'].map((n) => './food/' + n + '.png'),
]
async function picture(src: string) {
  for (let attempt = 0; ; attempt++) {
    const image = new Image()
    image.src = src
    try {
      await image.decode()
      return image
    } catch {
      // The game is playable without a picture, so report it and carry on.
      if (attempt) return void console.warn('Could not load ' + src)
      await wait(400)
    }
  }
}

export class StartScreen {
  root = document.getElementById('start')!
  play = document.getElementById('play') as HTMLButtonElement
  journey = document.getElementById('journey')!
  label = document.getElementById('journey-label')!
  note = document.getElementById('start-note')!
  private total = 1
  private done = 0
  private kept: unknown[] = []

  // The scene is drawing. Lift the cover and offer the button.
  open() {
    this.root.classList.remove('booting')
    this.play.disabled = false
    this.note.textContent = ''
  }
  pressed() {
    return new Promise<void>((done) => this.play.addEventListener('click', () => done(), { once: true }))
  }
  // `stages` is the number of world-building steps that will be reported.
  async begin(stages: number) {
    this.total = pictures.length + stages
    this.done = 0
    this.play.disabled = true
    this.root.classList.add('loading')
    this.journey.hidden = false
    this.show(0)
    this.say('Preparing your adventure...')
    const loading = Promise.all(
      pictures.map(async (src) => {
        this.kept.push(await picture(src))
        this.advance()
      }),
    )
    await wait(320) // the button's press animation
    return loading
  }
  say(text: string) {
    if (this.label.textContent !== text) this.label.textContent = text
  }
  // Count finished work. Fractions are allowed for work that reports its own.
  advance(amount = 1) {
    this.done += amount
    this.show(Math.min(1, this.done / this.total))
  }
  private show(k: number) {
    this.journey.style.setProperty('--done', String(k))
    this.journey.setAttribute('aria-valuenow', String(Math.round(k * 100)))
  }
  step = async (stage?: string) => {
    if (stage) this.say(stage)
    this.advance()
    await frame()
  }
  frame = frame
  async cover() {
    this.show(1)
    await wait(280) // the bar glides to its end
    this.root.classList.add('leaving')
    await wait(520)
  }
  async reveal() {
    this.root.classList.add('gone')
    await wait(1100)
    this.root.remove()
  }
  // Leave the title running and turn the button into a retry.
  fail(message: string) {
    this.root.classList.remove('loading', 'leaving', 'booting')
    this.journey.hidden = true
    this.note.textContent = message
    this.play.disabled = false
    this.play.addEventListener('click', () => location.reload(), { once: true })
  }
}
