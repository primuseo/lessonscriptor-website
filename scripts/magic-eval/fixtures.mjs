// Lecture transcripts for the Magic model eval. The English ones are real TED
// captions from eval/fixtures; the French, Spanish and Japanese ones are written
// to sound like spoken lectures run through speech recognition.
import { readFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..')

// [{ start: seconds, text }] from a WebVTT file.
export function readVtt(name) {
  const raw = readFileSync(path.join(root, 'eval/fixtures', name), 'utf8')
  const cues = []
  for (const block of raw.split(/\n\n+/)) {
    const lines = block.trim().split('\n')
    const timing = lines.findIndex(l => l.includes('-->'))
    if (timing < 0) continue
    const [h, m, s] = lines[timing].split(' --> ')[0].split(':')
    const text = lines.slice(timing + 1).join(' ').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim()
    if (text) cues.push({ start: +h * 3600 + +m * 60 + parseFloat(s), text })
  }
  return cues
}

const joinCues = cues => cues.map(c => c.text).join(' ')

// Cut at the last sentence end before `max` characters.
function clip(text, max) {
  if (text.length <= max) return text
  const cut = text.slice(0, max)
  const end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('? '), cut.lastIndexOf('! '))
  return end > max / 2 ? cut.slice(0, end + 1) : cut
}

// Timestamps on: one line per ~minute of video, like the extension's 60 s stamps.
function linesPerMinute(cues, maxChars) {
  const lines = []
  let current = []
  let lineStart = cues[0]?.start ?? 0
  let total = 0
  for (const cue of cues) {
    if (current.length && cue.start - lineStart >= 30) {
      const text = joinCues(current)
      if (total + text.length > maxChars) break
      lines.push(text)
      total += text.length
      current = []
      lineStart = cue.start
    }
    current.push(cue)
  }
  return lines
}

// What auto-captions look like: no case, no punctuation, fillers, a stutter,
// a repeated phrase and a stray subtitle credit. Deterministic.
function messify(text) {
  const fillers = ['um', 'uh', 'you know', 'like', 'so']
  const words = text.toLowerCase().replace(/[.,!?;:"“”()]/g, '').replace(/—|–/g, ' ').split(/\s+/).filter(Boolean)
  const out = []
  words.forEach((w, i) => {
    if (i % 17 === 5) out.push(fillers[i % fillers.length])
    if (i % 41 === 20) out.push(w, w)
    else if (i % 53 === 30) out.push(`${w.slice(0, 2)}-`, w)
    else out.push(w)
    if (i % 97 === 60) out.push('i mean', 'i mean')
  })
  return `${out.join(' ')} thanks for watching`
}

const FR = `Bon alors aujourd'hui on va parler de la photosynthèse euh c'est un sujet que vous avez déjà vu au lycée mais on va aller un peu plus loin. Donc la photosynthèse c'est le processus par lequel les plantes les algues et certaines bactéries transforment l'énergie lumineuse en énergie chimique. Et ça se passe où ? Ça se passe dans les chloroplastes, enfin pour les plantes, dans les chloroplastes. À l'intérieur du chloroplaste vous avez les thylakoïdes, ce sont des petits sacs empilés qu'on appelle des grana, et autour vous avez le stroma qui est un liquide. Alors euh il faut bien retenir qu'il y a deux grandes phases. La première phase c'est la phase lumineuse, on l'appelle aussi phase claire, elle a lieu dans la membrane des thylakoïdes. Pendant cette phase la chlorophylle absorbe la lumière, surtout le bleu et le rouge, c'est pour ça que les feuilles sont vertes d'ailleurs, parce que le vert est réfléchi. L'eau est coupée, on parle de photolyse de l'eau, et ça libère de l'oxygène. Donc l'oxygène que vous respirez en ce moment il vient de l'eau, pas du CO2, c'est une erreur classique à l'examen, je la vois tous les ans. Cette phase produit aussi de l'ATP et du NADPH, qui sont en quelque sorte les batteries de la cellule. Ensuite la deuxième phase c'est le cycle de Calvin, qu'on appelait avant la phase sombre, mais attention ce nom est trompeur parce qu'elle ne se passe pas dans le noir, elle n'a juste pas besoin directement de lumière. Elle a lieu dans le stroma. Là l'enzyme clé c'est la Rubisco, qui fixe le CO2 sur une molécule à cinq carbones, le ribulose bisphosphate. Et grâce à l'ATP et au NADPH de la première phase on fabrique des sucres, du glycéraldéhyde trois phosphate, qui sert ensuite à faire du glucose. Bon la Rubisco c'est probablement la protéine la plus abondante sur Terre, mais elle est assez lente et elle se trompe parfois, elle fixe de l'oxygène au lieu du CO2, c'est ce qu'on appelle la photorespiration. On verra la semaine prochaine comment certaines plantes, les plantes en C4 comme le maïs, ont trouvé une solution à ce problème. Pour jeudi relisez le chapitre trois et faites les exercices un à cinq.`

const ES = `Muy bien, empezamos. Hoy vamos a ver la Revolución Industrial, que es o sea uno de los cambios más grandes de la historia humana. Empieza en Gran Bretaña a mediados del siglo dieciocho, más o menos hacia 1760, y luego se extiende a Bélgica, a Francia, a Alemania y a Estados Unidos. ¿Por qué Gran Bretaña? Bueno, hay varias razones. Primero tenía mucho carbón y mucho hierro, y además estaban cerca uno del otro. Segundo, había capital, había gente con dinero dispuesta a invertir, gracias al comercio colonial. Y tercero, la revolución agrícola anterior había liberado mano de obra del campo, entonces había gente que se iba a las ciudades buscando trabajo. El sector que arranca primero es el textil, con máquinas como la lanzadera volante o la hiladora, y después la gran innovación es la máquina de vapor, que mejora James Watt en 1769. Ojo, Watt no inventa la máquina de vapor, la mejora, eso es importante para el examen. Con el vapor ya no dependes de un río para mover las fábricas, puedes ponerlas donde quieras, cerca de las ciudades. Y después llega el ferrocarril, la primera línea de pasajeros es Liverpool Manchester en 1830. Las consecuencias sociales son enormes: nace la clase obrera, las ciudades crecen muy rápido y en malas condiciones, con jornadas de catorce horas y trabajo infantil. La próxima clase vamos a hablar de cómo respondieron los trabajadores, con los primeros sindicatos.`

const JA = `えーでは今日は光合成の続きをやりますまず前回の復習ですが光合成は葉緑体の中で起こるんでしたねでその葉緑体の中にはチラコイドという膜の袋がありましてこれが積み重なったものをグラナと呼びますチラコイドの膜では光エネルギーを使って水を分解しますこのとき酸素が出てきますつまり私たちが吸っている酸素は二酸化炭素からではなく水から来ているわけですここは試験によく出ますので注意してくださいそれから後半のカルビン回路ですがこれはストロマで起こりますルビスコという酵素が二酸化炭素を固定して最終的に糖が作られますはいじゃあ次回はC4植物の話をします`

export function buildCases() {
  const stress = readVtt('RcGyVTAoXEU.en.vtt')
  const sleep = readVtt('5MuIMqhT8DM.en.vtt')
  const suzuki = readVtt('BHY0FxzoKZE.en.vtt')
  // `text` is the transcript as one string (timestamps off, the default);
  // `lines` overrides it with one line per timestamp (timestamps on).
  return [
    { id: 'en-stress', label: 'EN psychology lecture, one long line', lang: 'en', text: clip(joinCues(stress), 3900) },
    { id: 'en-exercise-lines', label: 'EN neuroscience, timestamped lines', lang: 'en', lines: linesPerMinute(suzuki, 3600) },
    { id: 'en-sleep-messy', label: 'EN auto-captions, no punctuation, fillers', lang: 'en', text: messify(clip(joinCues(sleep), 2800)) },
    { id: 'fr-photosynthese', label: 'FR biology lecture', lang: 'fr', text: FR },
    { id: 'es-revolucion', label: 'ES history lecture', lang: 'es', text: ES },
    { id: 'ja-kougousei', label: 'JA biology, no punctuation', lang: 'ja', text: JA },
  ]
}

// Long lectures for notes_merge: notes per 11,000-character batch, then merged.
export function buildMergeSources() {
  return [
    { id: 'en-stress-full', lang: 'en', text: joinCues(readVtt('RcGyVTAoXEU.en.vtt')) },
    { id: 'en-sleep-full', lang: 'en', text: joinCues(readVtt('5MuIMqhT8DM.en.vtt')) },
  ]
}
