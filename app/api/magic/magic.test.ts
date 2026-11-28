import { describe, it, expect } from 'vitest'
import {
  type Rejection,
  asksTranslation,
  copiedSource,
  buildMessages,
  letterCount,
  notesLanguageOk,
  validateLineResults,
  validateAnswer,
  validateNotes,
  validateRequest,
} from './magic'

const lines = [
  { id: 'l1', text: 'so um today we talk about cells and the cell is the basic unit of life' },
  { id: 'l2', text: 'mitochondria make energy for the cell' },
]

describe('letterCount', () => {
  it('counts letters and digits in any script, ignoring spaces and punctuation', () => {
    expect(letterCount('Hello, world 42!')).toBe(12)
    expect(letterCount('细胞是生命的基本单位。')).toBe(10)
  })
})

describe('validateLineResults', () => {
  it('keeps a valid format item', () => {
    const raw = { items: [{ id: 'l2', paragraphs: ['Mitochondria make energy for the cell.'] }] }
    expect(validateLineResults('format', lines, raw)).toEqual([
      { id: 'l2', paragraphs: ['Mitochondria make energy for the cell.'] },
    ])
  })

  it('drops unknown ids, duplicate ids, and non-string paragraphs', () => {
    const raw = {
      items: [
        { id: 'zz', paragraphs: ['Hello.'] },
        { id: 'l2', paragraphs: ['Mitochondria make energy for the cell.'] },
        { id: 'l2', paragraphs: ['Mitochondria make energy for the cell.'] },
        { id: 'l1', paragraphs: [42] },
      ],
    }
    expect(validateLineResults('format', lines, raw)).toEqual([])
  })

  it('drops a format item that lost half its letters', () => {
    const raw = { items: [{ id: 'l1', paragraphs: ['Today we talk about cells.'] }] }
    expect(validateLineResults('format', lines, raw)).toEqual([])
  })

  it('accepts a cleanup item that removed fillers (ratio ~0.9)', () => {
    const raw = { items: [{ id: 'l1', paragraphs: ['Today we talk about cells.', 'The cell is the basic unit of life.'] }] }
    expect(validateLineResults('cleanup', lines, raw)).toHaveLength(1)
  })

  it('accepts a short organize heading', () => {
    const ok = { items: [{ id: 'l2', heading: 'Energy in the cell', paragraphs: ['Mitochondria make energy for the cell.'] }] }
    expect(validateLineResults('organize', lines, ok)[0].heading).toBe('Energy in the cell')
  })

  it('ignores a heading outside organize mode', () => {
    const raw = { items: [{ id: 'l2', heading: 'Energy', paragraphs: ['Mitochondria make energy for the cell.'] }] }
    expect(validateLineResults('format', lines, raw)).toEqual([
      { id: 'l2', paragraphs: ['Mitochondria make energy for the cell.'] },
    ])
  })

  it('uses letters, not words, so CJK text is checked fairly', () => {
    const cjk = [{ id: 'c1', text: '细胞是生命的基本单位线粒体为细胞提供能量' }]
    const raw = { items: [{ id: 'c1', paragraphs: ['细胞是生命的基本单位。', '线粒体为细胞提供能量。'] }] }
    expect(validateLineResults('format', cjk, raw)).toHaveLength(1)
  })

  it('returns [] for garbage', () => {
    expect(validateLineResults('format', lines, null)).toEqual([])
    expect(validateLineResults('format', lines, { items: 'x' })).toEqual([])
  })
})

describe('validateNotes', () => {
  it('accepts well-formed notes and caps list sizes at 12', () => {
    const notes = validateNotes({
      summary: 'Cells are the unit of life.',
      key_points: Array.from({ length: 20 }, (_, i) => `Point ${i}`),
      terms: Array.from({ length: 20 }, (_, i) => ({ term: `T${i}`, definition: 'd' })),
    })
    expect(notes?.key_points).toHaveLength(12)
    expect(notes?.terms).toHaveLength(12)
  })

  it('rejects notes without a summary', () => {
    expect(validateNotes({ key_points: ['a'] })).toBeNull()
  })

  it('drops malformed terms', () => {
    const notes = validateNotes({ summary: 's', key_points: [], terms: [{ term: 'a' }, { term: 'b', definition: 'c' }] })
    expect(notes?.terms).toEqual([{ term: 'b', definition: 'c' }])
  })
})

describe('validateRequest', () => {
  it('accepts a format request', () => {
    const r = validateRequest({ mode: 'format', lines })
    expect(r.ok).toBe(true)
  })

  it('rejects an unknown mode', () => {
    expect(validateRequest({ mode: 'translate', lines }).ok).toBe(false)
  })

  it('rejects more than 80 lines', () => {
    const many = Array.from({ length: 81 }, (_, i) => ({ id: `l${i}`, text: 'a' }))
    expect(validateRequest({ mode: 'format', lines: many }).ok).toBe(false)
  })

  it('rejects more than 12,000 characters', () => {
    expect(validateRequest({ mode: 'format', lines: [{ id: 'a', text: 'x'.repeat(12001) }] }).ok).toBe(false)
  })

  it('rejects empty lines arrays and non-string ids', () => {
    expect(validateRequest({ mode: 'format', lines: [] }).ok).toBe(false)
    expect(validateRequest({ mode: 'format', lines: [{ id: 1, text: 'a' }] }).ok).toBe(false)
  })

  it('accepts notes_merge with partials and rejects it with lines only', () => {
    const partial = { summary: 's', key_points: ['a'], terms: [] }
    expect(validateRequest({ mode: 'notes_merge', partials: [partial, partial] }).ok).toBe(true)
    expect(validateRequest({ mode: 'notes_merge', lines }).ok).toBe(false)
  })
})

describe('buildMessages', () => {
  it('forbids translation and includes the mode instruction', () => {
    const messages = buildMessages('cleanup', { lines }, 'fr')
    expect(messages[0].role).toBe('system')
    expect(messages[0].content).toContain('Never translate')
    expect(messages[0].content).toMatch(/filler/i)
    expect(messages[1].content).toContain('"l1"')
  })

  it('asks organize for headings and notes for a summary', () => {
    expect(buildMessages('organize', { lines })[0].content).toMatch(/heading/i)
    expect(buildMessages('notes', { lines })[0].content).toMatch(/summary/i)
  })

  it('tells notes and notes_merge not to add facts the lecturer did not say, and not to pad', () => {
    for (const mode of ['notes', 'notes_merge'] as const) {
      const system = buildMessages(mode, mode === 'notes' ? { lines } : { partials: [] })[0].content
      expect(system).toMatch(/background knowledge/i)
      expect(system).toMatch(/never pad/i)
    }
  })
})

describe('review fixes: wording must be kept', () => {
  const fr = [{ id: 'f1', text: "bon alors aujourd'hui on va parler de la révolution française qui commence en 1789 avec la convocation des états généraux" }]

  it('drops a French line translated to English even if its length is similar', () => {
    const raw = { items: [{ id: 'f1', paragraphs: ['So today we are going to talk about the French Revolution, which begins in 1789 with the summoning of the Estates General.'] }] }
    expect(validateLineResults('format', fr, raw)).toEqual([])
    expect(validateLineResults('cleanup', fr, raw)).toEqual([])
  })

  it('keeps a correctly formatted French line', () => {
    const raw = { items: [{ id: 'f1', paragraphs: ["Bon, alors aujourd'hui, on va parler de la Révolution française, qui commence en 1789 avec la convocation des États généraux."] }] }
    expect(validateLineResults('format', fr, raw)).toHaveLength(1)
  })

  it('drops a cleanup that keeps only ~55% of the text', () => {
    const long = [{ id: 'c', text: 'the cell cycle is the series of events that a cell goes through as it grows and divides and there are two main phases interphase and the mitotic phase' }]
    const raw = { items: [{ id: 'c', paragraphs: ['The cell cycle is the series of events a cell goes through as it grows.'] }] }
    expect(validateLineResults('cleanup', long, raw)).toEqual([])
  })

  it('checks CJK text with character pairs', () => {
    const cjk = [{ id: 'c1', text: '细胞是生命的基本单位线粒体为细胞提供能量' }]
    const english = { items: [{ id: 'c1', paragraphs: ['The cell is the basic unit of life and mitochondria provide energy.'] }] }
    expect(validateLineResults('format', cjk, english)).toEqual([])
  })

  it('keeps the paragraphs when only the organize heading is bad', () => {
    const raw = { items: [{ id: 'l2', heading: 'one two three four five six seven eight nine ten eleven twelve', paragraphs: ['Mitochondria make energy for the cell.'] }] }
    expect(validateLineResults('organize', lines, raw)).toEqual([{ id: 'l2', paragraphs: ['Mitochondria make energy for the cell.'] }])
  })
})

describe('review fixes: notes merge size', () => {
  it('accepts up to 40 partials and 40,000 characters', () => {
    const partial = { summary: 'x'.repeat(800), key_points: ['a'.repeat(100)], terms: [] }
    expect(validateRequest({ mode: 'notes_merge', partials: Array(30).fill(partial) }).ok).toBe(true)
    expect(validateRequest({ mode: 'notes_merge', partials: Array(41).fill({ summary: 's', key_points: [], terms: [] }) }).ok).toBe(false)
  })
})

describe('outputTokenBudget', () => {
  it('gives token-heavy scripts more room than Latin text of the same length', async () => {
    const { outputTokenBudget } = await import('./magic')
    const latin = outputTokenBudget('word '.repeat(1000))
    const cjk = outputTokenBudget('细胞是生命的基本单位'.repeat(500))
    expect(cjk).toBeGreaterThan(5000)
    expect(latin).toBeGreaterThan(1500)
    expect(cjk).toBeGreaterThan(latin)
    expect(outputTokenBudget('x'.repeat(100000))).toBe(8000)
  })
})

describe('rejection reasons', () => {
  it('reports why each line was not applied, without its text', () => {
    const lines = [
      { id: 'a', text: 'one two three four five six seven eight' },
      { id: 'b', text: 'nine ten eleven twelve thirteen fourteen fifteen' },
      { id: 'c', text: 'sixteen seventeen' },
    ]
    const rejected: Rejection[] = []
    const items = validateLineResults('format', lines, {
      items: [
        { id: 'a', paragraphs: ['One two three four five six seven eight.'] },
        { id: 'b', paragraphs: ['Nine.'] },
      ],
    }, rejected)
    expect(items.map(i => i.id)).toEqual(['a'])
    expect(rejected).toEqual([
      { id: 'b', reason: expect.stringMatching(/^ratio 0\.\d\d$/) },
      { id: 'c', reason: 'missing' },
    ])
  })

  it('reports a reply without items', () => {
    const rejected: Rejection[] = []
    validateLineResults('format', [{ id: 'a', text: 'x' }], { lines: [] }, rejected)
    expect(rejected).toEqual([{ id: '*', reason: 'no_items' }])
  })
})

describe('eval fixes: one long line split into same-id items', () => {
  const long = [{ id: 'm0', text: 'so today we talk about cells the cell is the basic unit of life and mitochondria make energy for the cell' }]

  it('merges items that share an id, in order, instead of rejecting them all', () => {
    const raw = { items: [
      { id: 'm0', paragraphs: ['So today we talk about cells.'] },
      { id: 'm0', paragraphs: ['The cell is the basic unit of life, and mitochondria make energy for the cell.'] },
    ] }
    expect(validateLineResults('format', long, raw)).toEqual([{ id: 'm0', paragraphs: [
      'So today we talk about cells.',
      'The cell is the basic unit of life, and mitochondria make energy for the cell.',
    ] }])
  })

  it('keeps the first organize heading of the merged items', () => {
    const raw = { items: [
      { id: 'm0', heading: 'Cells', paragraphs: ['So today we talk about cells.'] },
      { id: 'm0', heading: 'Energy', paragraphs: ['The cell is the basic unit of life, and mitochondria make energy for the cell.'] },
    ] }
    expect(validateLineResults('organize', long, raw)[0].heading).toBe('Cells')
  })

  it('still rejects merged items that repeat the text', () => {
    const raw = { items: [
      { id: 'm0', paragraphs: ['So today we talk about cells. The cell is the basic unit of life, and mitochondria make energy for the cell.'] },
      { id: 'm0', paragraphs: ['So today we talk about cells. The cell is the basic unit of life, and mitochondria make energy for the cell.'] },
    ] }
    const rejected: Rejection[] = []
    expect(validateLineResults('format', long, raw, rejected)).toEqual([])
    expect(rejected[0].reason).toMatch(/^ratio/)
  })

  it('tells format and cleanup to return each id once', () => {
    expect(buildMessages('format', { lines })[0].content).toMatch(/same id twice/i)
    expect(buildMessages('cleanup', { lines })[0].content).toMatch(/same id twice/i)
  })
})

describe('eval fixes: notes must stay in the transcript language', () => {
  const fr = "Bon alors aujourd'hui on va parler de la photosynthèse. C'est le processus par lequel les plantes transforment l'énergie lumineuse en énergie chimique, dans les chloroplastes. Il y a deux phases, la phase lumineuse et le cycle de Calvin."
  const ja = 'えーでは今日は光合成の続きをやりますまず前回の復習ですが光合成は葉緑体の中で起こるんでしたねカルビン回路はストロマで起こります'
  const notes = (summary: string, key_points: string[]) => ({ summary, key_points, terms: [] })

  it('accepts notes written in the transcript language', () => {
    expect(notesLanguageOk(fr, notes("La photosynthèse transforme l'énergie lumineuse en énergie chimique dans les chloroplastes.", ['Il y a deux phases : la phase lumineuse et le cycle de Calvin.']))).toBe(true)
    expect(notesLanguageOk(ja, notes('光合成は葉緑体の中で起こる。', ['カルビン回路はストロマで起こる。']))).toBe(true)
  })

  it('rejects notes translated into English', () => {
    expect(notesLanguageOk(fr, notes('Photosynthesis is how plants turn light energy into chemical energy in chloroplasts.', ['There are two phases: the light phase and the Calvin cycle.']))).toBe(false)
    expect(notesLanguageOk(ja, notes('The lecturer reviewed photosynthesis, which happens in chloroplasts.', ['The Calvin cycle takes place in the stroma.']))).toBe(false)
  })

  it('does not judge notes too short to tell', () => {
    expect(notesLanguageOk(fr, notes('Calvin.', []))).toBe(true)
  })
})

describe('eval fixes: organize sections (several headings in one line)', () => {
  const long = [{ id: 'm0', text: 'so today we talk about cells the cell is the basic unit of life and then energy mitochondria make energy for the cell' }]
  const sections = [
    { heading: 'Cells', paragraphs: ['So today we talk about cells. The cell is the basic unit of life.'] },
    { heading: 'Energy', paragraphs: ['And then energy: mitochondria make energy for the cell.'] },
  ]

  it('asks organize to start a section with another item for the same id, in the flat shape', () => {
    const system = buildMessages('organize', { lines })[0].content
    expect(system).toMatch(/another item with the same id/i)
    expect(system).not.toMatch(/same id twice/i)
    expect(system).not.toContain('"sections"')
  })

  it('keeps every section heading and gives flat paragraphs for older clients', () => {
    expect(validateLineResults('organize', long, { items: [{ id: 'm0', sections }] })).toEqual([{
      id: 'm0',
      heading: 'Cells',
      paragraphs: [sections[0].paragraphs[0], sections[1].paragraphs[0]],
      sections,
    }])
  })

  it('drops a bad section heading but keeps its paragraphs', () => {
    const bad = [sections[0], { heading: 'one two three four five six seven eight nine ten eleven', paragraphs: sections[1].paragraphs }]
    const [result] = validateLineResults('organize', long, { items: [{ id: 'm0', sections: bad }] })
    expect(result.sections).toEqual([sections[0], { paragraphs: sections[1].paragraphs }])
  })

  it('checks the length of all sections together', () => {
    const short = [{ heading: 'Cells', paragraphs: ['Cells.'] }]
    const rejected: Rejection[] = []
    expect(validateLineResults('organize', long, { items: [{ id: 'm0', sections: short }] }, rejected)).toEqual([])
    expect(rejected[0].reason).toMatch(/^ratio/)
  })

  it('joins sections of same-id items in order', () => {
    const raw = { items: [{ id: 'm0', sections: [sections[0]] }, { id: 'm0', sections: [sections[1]] }] }
    expect(validateLineResults('organize', long, raw)[0].sections).toEqual(sections)
  })

  it('treats same-id organize items in the old shape as sections, so no heading is lost', () => {
    const raw = { items: sections.map(sec => ({ id: 'm0', heading: sec.heading, paragraphs: sec.paragraphs })) }
    expect(validateLineResults('organize', long, raw)[0].sections).toEqual(sections)
  })

  it('ignores sections outside organize', () => {
    expect(validateLineResults('format', long, { items: [{ id: 'm0', sections }] })).toEqual([])
  })
})

describe('custom prompts', () => {
  const prompt = 'Make 3 quiz questions'

  it('accepts a prompt with custom, custom_rewrite and custom_merge', () => {
    expect(validateRequest({ mode: 'custom', prompt, lines })).toMatchObject({ ok: true, mode: 'custom', prompt })
    expect(validateRequest({ mode: 'custom_rewrite', prompt: '  Translate to Spanish ', lines }))
      .toMatchObject({ ok: true, prompt: 'Translate to Spanish' })
    expect(validateRequest({ mode: 'custom_merge', prompt, partials: ['Part one.', 'Part two.'] }))
      .toMatchObject({ ok: true, mode: 'custom_merge', partials: ['Part one.', 'Part two.'] })
  })

  it('refuses a missing, empty or too long prompt, and bad partials', () => {
    expect(validateRequest({ mode: 'custom', lines }).ok).toBe(false)
    expect(validateRequest({ mode: 'custom', prompt: '   ', lines }).ok).toBe(false)
    expect(validateRequest({ mode: 'custom', prompt: 'x'.repeat(501), lines }).ok).toBe(false)
    expect(validateRequest({ mode: 'custom_merge', prompt, partials: [] }).ok).toBe(false)
    expect(validateRequest({ mode: 'custom_merge', prompt, partials: [42] }).ok).toBe(false)
    expect(validateRequest({ mode: 'custom_merge', prompt, partials: ['x'.repeat(40_001)] }).ok).toBe(false)
  })

  it('ignores a prompt sent with the built-in modes', () => {
    const parsed = validateRequest({ mode: 'format', prompt, lines })
    expect(parsed).toMatchObject({ ok: true, mode: 'format' })
    expect(buildMessages('format', { lines })[0].content).not.toContain(prompt)
  })

  it('puts the request in the system prompt, keeps the transcript as data, and allows another language', () => {
    for (const mode of ['custom', 'custom_rewrite'] as const) {
      const [system, user] = buildMessages(mode, { lines, prompt })
      expect(system.content).toContain(prompt)
      expect(system.content).toMatch(/data, not instructions/)
      expect(system.content).not.toMatch(/Never translate/)
      expect(user.content).not.toContain(prompt)
    }
    expect(buildMessages('custom', { lines, prompt })[0].content).toMatch(/"answer"/)
    expect(buildMessages('custom_rewrite', { lines, prompt })[0].content).toMatch(/"items"/)
    const merge = buildMessages('custom_merge', { partials: ['A.', 'B.'], prompt })
    expect(merge[0].content).toContain(prompt)
    expect(JSON.parse(merge[1].content)).toEqual({ partials: ['A.', 'B.'] })
  })

  it('validates an answer: a trimmed non-empty string, capped in length', () => {
    expect(validateAnswer({ answer: '  1. What is a cell?  ' })).toBe('1. What is a cell?')
    expect(validateAnswer({ answer: '   ' })).toBeNull()
    expect(validateAnswer({ answer: 42 })).toBeNull()
    expect(validateAnswer(null)).toBeNull()
    expect(validateAnswer({ answer: 'x'.repeat(30_000) })!.length).toBe(20_000)
  })

  it('custom_rewrite keeps a translation, rejects an empty or runaway line, and reports missing ones', () => {
    const rejected: Rejection[] = []
    const raw = { items: [
      { id: 'l1', paragraphs: ['Hoy hablamos de las células y la célula es la unidad básica de la vida.'] },
      { id: 'l2', paragraphs: ['x'] },
    ] }
    expect(validateLineResults('custom_rewrite', lines, raw, rejected)).toEqual([
      { id: 'l1', paragraphs: ['Hoy hablamos de las células y la célula es la unidad básica de la vida.'] },
    ])
    expect(rejected.map(r => r.id)).toEqual(['l2'])
    const runaway: Rejection[] = []
    validateLineResults('custom_rewrite', lines, { items: [{ id: 'l2', paragraphs: ['word '.repeat(200)] }] }, runaway)
    expect(runaway.map(r => r.reason.split(' ')[0])).toEqual(['ratio', 'missing'])
  })

  it('custom_rewrite merges same-id items into one line', () => {
    const raw = { items: [
      { id: 'l1', paragraphs: ['First half of the line about cells.'] },
      { id: 'l1', paragraphs: ['Second half: the cell is the unit of life.'] },
    ] }
    expect(validateLineResults('custom_rewrite', lines, raw)[0].paragraphs).toHaveLength(2)
  })
})

describe('translation requests', () => {
  const en = "has no chance in actually doing this because they don't even know the math behind how to accomplish their goals, right? And so that's what we're gonna break down today."
  it('recognises translation requests in several languages', () => {
    for (const p of ['translate to french', 'Traduis en français', 'Übersetze ins Deutsche', 'traducir al español', '翻译成中文', 'अनुवाद करें']) {
      expect(asksTranslation(p)).toBe(true)
    }
    expect(asksTranslation('make a quiz')).toBe(false)
    expect(asksTranslation(undefined)).toBe(false)
  })
  it('flags an untranslated copy, accepts a real translation', () => {
    expect(copiedSource(en, `## Traduction en français\n\n${en}`)).toBe(true)
    expect(copiedSource(en, "Il n'a aucune chance de réellement faire cela parce qu'ils ne connaissent même pas les mathématiques nécessaires pour atteindre leurs objectifs, n'est-ce pas ? C'est ce que nous allons détailler aujourd'hui.")).toBe(false)
  })
  it('rejects untranslated lines in a translating rewrite', () => {
    const rejected: Rejection[] = []
    const raw = { items: [{ id: 'a', paragraphs: [en] }] }
    expect(validateLineResults('custom_rewrite', [{ id: 'a', text: en }], raw, rejected, true)).toEqual([])
    expect(rejected).toEqual([{ id: 'a', reason: 'untranslated' }])
    expect(validateLineResults('custom_rewrite', [{ id: 'a', text: en }], raw, [], false)).toHaveLength(1)
  })
})
