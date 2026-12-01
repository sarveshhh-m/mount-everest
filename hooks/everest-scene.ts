// Everest, traced from the reference photo: five nested flat tones. The shader reads the tone
// from the red channel and paints it in the colours of the hour and the weather. This is also
// the finished picture when the shader is not playing.
import { TRACE } from './everest-trace'

const W = 1200
const H = 800
const TONES = ['rgb(40,52,78)', 'rgb(90,106,150)', 'rgb(140,160,205)', 'rgb(190,208,236)', 'rgb(240,246,255)'] as const

export function buildEverest(_levelIn: number, _usageIn: number): string {
  const shapes = TRACE.map((d, i) => `<path d="${d}" fill="${TONES[i] ?? '#fff'}" fill-rule="evenodd"/>`).join('')

  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid slice">` +
    `<defs><linearGradient id="esky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="rgb(0,40,150)"/><stop offset="1" stop-color="rgb(0,100,210)"/></linearGradient></defs>` +
    `<rect width="${W}" height="${H}" fill="url(#esky)" opacity=".97"/>` +
    shapes +
    `</svg>`
  )
}
