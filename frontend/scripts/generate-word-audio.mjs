import { mkdir, readdir, writeFile } from 'node:fs/promises'

const directory = new URL('../public/audio/words/', import.meta.url)
const files = (await readdir(directory, { withFileTypes: true }))
  .filter((entry) => entry.isFile() && entry.name.endsWith('.mp3'))
  .map((entry) => entry.name).sort()
const audio = Object.fromEntries(files.map((file) => [
  file.slice(0, -4).normalize('NFC').toLocaleLowerCase('sv-SE'),
  `/audio/words/${encodeURIComponent(file)}`,
]))
// Valt av Elisa: cykeln1 är inspelningen för det skrivna ordet Cykeln.
if (files.includes('cykeln1.mp3')) audio.cykeln = '/audio/words/cykeln1.mp3'

await mkdir(new URL('../src/data/', import.meta.url), { recursive: true })
await writeFile(new URL('../src/data/wordAudio.json', import.meta.url), JSON.stringify(audio, null, 2) + '\n')
console.log(`Ordljud: ${files.length} MP3-filer registrerade.`)
