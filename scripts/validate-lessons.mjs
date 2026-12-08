// Validates Sinag Lab content: lesson JSON Schema + cross-references between
// lessons, the material ontology (materials.json) and the Finder catalog (catalog.json).
// Usage: npm run lessons:validate
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const require = createRequire(join(root, 'apps/web/package.json'))
const Ajv = require('ajv')

const dir = join(root, 'lessons')
const read = (p) => JSON.parse(readFileSync(p, 'utf8'))
const errors = []
const warnings = []
const err = (where, msg) => errors.push(where + ': ' + msg)
const warn = (where, msg) => warnings.push(where + ': ' + msg)

// Classes the bundled detector can actually see (absent checks on other classes fall
// back to a self-report in the app, so they are warnings, not errors).
const modelLabels = new Set()
const modelsDir = join(root, 'apps/web/public/models')
if (existsSync(modelsDir))
  for (const f of readdirSync(modelsDir).filter((f) => f.endsWith('.labels.json')))
    for (const l of read(join(modelsDir, f)).labels ?? []) modelLabels.add(l)

const schema = read(join(dir, 'schema/lesson.schema.json'))
const ajv = new Ajv({ allErrors: true, strict: false })
const validate = ajv.compile(schema)

// Why an adult must watch (apps/web/src/content/types.ts SupervisionKind).
const SUPERVISION = new Set(['sharp', 'chemical', 'hot'])
const badSupervision = (v) => v !== undefined && !SUPERVISION.has(v)

// ---- materials.json
const materials = read(join(dir, 'materials.json'))
const materialIds = new Set()
for (const m of materials.materials) {
  if (materialIds.has(m.id)) err('materials.json', 'duplicate id ' + m.id)
  materialIds.add(m.id)
  if (!m.name?.en) err('materials.json', m.id + ' missing name.en')
  if (badSupervision(m.supervision))
    err('materials.json', m.id + ' supervision must be sharp, chemical or hot')
}
for (const m of materials.materials) {
  for (const s of m.substitutes ?? []) {
    if (!materialIds.has(s.id))
      err('materials.json', m.id + ' substitute ' + s.id + ' is not a material')
    if (!(s.quality > 0 && s.quality <= 1))
      err('materials.json', m.id + ' substitute quality must be in (0,1]')
    if (badSupervision(s.supervision))
      err(
        'materials.json',
        m.id + ' substitute ' + s.id + ' supervision must be sharp, chemical or hot',
      )
  }
}
// containedIn (P8-209): each class must be some material's detect class (a container the
// camera can confirm), and only for things that have no detect class of their own.
const allDetectClasses = new Set(materials.materials.flatMap((m) => m.detectClasses ?? []))
for (const m of materials.materials) {
  if (m.containedIn === undefined) continue
  if (!Array.isArray(m.containedIn) || !m.containedIn.length)
    err('materials.json', m.id + ' containedIn must be a non-empty list')
  for (const c of m.containedIn ?? [])
    if (!allDetectClasses.has(c))
      err('materials.json', m.id + ' containedIn ' + c + ' is not a detect class of any material')
}

// ---- catalog.json
const catalog = read(join(dir, 'catalog.json'))
const catalogIds = new Set()
for (const e of catalog.experiments) {
  const where = 'catalog.json#' + e.id
  if (catalogIds.has(e.id)) err(where, 'duplicate id')
  catalogIds.add(e.id)
  for (const id of [...e.required, ...e.optional])
    if (!materialIds.has(id)) err(where, 'unknown material ' + id)
  if (!['S1', 'S2'].includes(e.safety)) err(where, 'safety must be S1 or S2 (S3 is never allowed)')
  if (!e.title?.en || !e.summary?.en || !e.competency?.en)
    err(where, 'title, summary and competency need English text')
  if (e.hasLesson && !existsSync(join(dir, e.id, 'lesson.json')))
    err(where, 'hasLesson is true but lesson.json is missing')
  for (const [id, n] of Object.entries(e.quantities ?? {})) {
    if (!e.required.includes(id)) err(where, `quantity for ${id}, which is not required`)
    if (!Number.isInteger(n) || n < 1) err(where, `quantity for ${id} must be a whole number ≥ 1`)
  }
  for (const [id, subs] of Object.entries(e.substitutes ?? {})) {
    if (![...e.required, ...e.optional].includes(id))
      err(where, `substitutes for ${id}, which the experiment does not use`)
    for (const s of subs) {
      if (!materialIds.has(s.id)) err(where, `unknown substitute ${s.id}`)
      if (!(s.quality > 0 && s.quality <= 1))
        err(where, `substitute ${s.id} quality must be in (0, 1]`)
      if (badSupervision(s.supervision))
        err(where, `substitute ${s.id} supervision must be sharp, chemical or hot`)
    }
  }
  if (e.grades.some((g) => !Number.isInteger(g) || g < 1 || g > 12))
    err(where, 'grades must be whole numbers from 1 to 12')
}

// Liquid states in apps/web/src/features/bench/liquids.ts (BASE_LIQUIDS). A unit test
// (liquids.test.ts) checks this list against the table, so the two can't drift.
const BASE_LIQUIDS = new Set([
  'water',
  'vinegar',
  'calamansi',
  'baking_soda_solution',
  'soapy_water',
  'cabbage_extract',
  'baking_soda_powder',
  'fizzing_mixture',
  'chalk',
  'sugar_water',
  'iodine',
  'iodine_starch',
  'sand',
  'salt',
  'salt_water',
  'salt_crystals',
])

// ---- lessons
const lessonDirs = readdirSync(dir).filter(
  (d) => statSync(join(dir, d)).isDirectory() && existsSync(join(dir, d, 'lesson.json')),
)
for (const d of lessonDirs) {
  const where = d + '/lesson.json'
  const lesson = read(join(dir, d, 'lesson.json'))
  if (!validate(lesson)) {
    for (const e of validate.errors) err(where, (e.instancePath || '/') + ' ' + e.message)
    continue
  }
  if (lesson.id !== d) err(where, 'id must match folder name')
  if (!catalogIds.has(lesson.id)) err(where, 'lesson is not listed in catalog.json')
  // The Lab Book shows what each lesson teaches (P8-187), in both languages.
  if (!lesson.learned?.en || !lesson.learned?.fil) err(where, 'learned needs en and fil')

  const lessonMaterials = new Set(lesson.materials.map((m) => m.id))
  for (const m of lesson.materials)
    for (const id of m.materialIds)
      if (!materialIds.has(id)) err(where, 'material ' + m.id + ' -> unknown ontology id ' + id)
  const regions = new Set((lesson.colorGuide?.regions ?? []).map((r) => r.id))
  const labels = new Set((lesson.colorTable ?? []).map((c) => c.label))
  const notes = new Set(Object.keys(lesson.safety.notes))
  const predictions = new Set(lesson.predictions.map((p) => p.id))
  const reflections = new Set(lesson.reflections.map((r) => r.id))
  const steps = lesson.stages.flatMap((s) => s.steps)
  const stepIds = new Set()
  const checkIds = new Set()

  const dupes = (xs, what) => {
    const seen = new Set()
    for (const x of xs) {
      if (seen.has(x)) err(where, 'duplicate ' + what + ' id ' + x)
      seen.add(x)
    }
  }
  dupes(
    lesson.predictions.map((p) => p.id),
    'prediction',
  )
  dupes(
    lesson.reflections.map((r) => r.id),
    'reflection',
  )
  dupes(
    (lesson.colorTable ?? []).map((c) => c.label),
    'color label',
  )
  dupes(
    (lesson.colorGuide?.regions ?? []).map((r) => r.id),
    'region',
  )

  // Virtual bench (LESSON-SPEC §16): sources are lesson materials, liquids are known
  // states (base liquids in features/bench/liquids.ts, or this lesson's colour bands),
  // and a vessel with a colour region keeps the region's id.
  if (lesson.virtual) {
    const v = lesson.virtual
    // What the sun "adds" only starts a reaction (evaporation); it is never shown.
    const sunTriggers = new Set(
      Object.values(v.sources)
        .filter((s) => s.action === 'sun')
        .map((s) => s.liquid),
    )
    const known = (l) => BASE_LIQUIDS.has(l) || labels.has(l) || sunTriggers.has(l)
    for (const [id, src] of Object.entries(v.sources)) {
      // A source that is not a lesson material must name its steps (the player offers a
      // source on the steps it names, or on every step that lists its material).
      if (!lessonMaterials.has(id) && !src.steps)
        err(where, 'virtual source ' + id + ' is not a lesson material and names no steps')
      if (!known(src.liquid))
        err(where, 'virtual source ' + id + ' has unknown liquid ' + src.liquid)
      if (src.from && !v.vessels[src.from])
        err(where, 'virtual source ' + id + ' pours from unknown vessel ' + src.from)
      for (const t of src.into ?? [])
        if (!v.vessels[t]) err(where, 'virtual source ' + id + ' goes into unknown vessel ' + t)
      for (const l of src.keep ?? [])
        if (!known(l)) err(where, 'virtual source ' + id + ' keeps unknown liquid ' + l)
      if (src.keep && !src.from)
        err(where, 'virtual source ' + id + ' keeps liquids but has no from')
      if (src.action === 'attach' && !src.from)
        err(where, 'virtual source ' + id + ' attaches but names no vessel it comes from')
      for (const sid of src.steps ?? [])
        if (!steps.some((st) => st.id === sid))
          err(where, 'virtual source ' + id + ' names unknown step ' + sid)
    }
    for (const [id, vessel] of Object.entries(v.vessels)) {
      if (vessel.start && !known(vessel.start.liquid))
        err(where, 'virtual vessel ' + id + ' starts with unknown liquid ' + vessel.start.liquid)
      if (vessel.cover && !steps.some((st) => st.id === vessel.cover.fromStep))
        err(where, 'virtual vessel ' + id + ' cover names unknown step ' + vessel.cover.fromStep)
    }
    for (const r of regions)
      if (!v.vessels[r]) warn(where, 'colour region ' + r + ' has no virtual vessel')
    dupes(
      v.reactions.map((r) => r.id),
      'reaction',
    )
    for (const r of v.reactions) {
      for (const l of [
        ...r.needs,
        r.adds,
        r.result,
        ...(r.precipitate ? [r.precipitate] : []),
        ...(r.leaves ? [r.leaves.liquid] : []),
      ])
        if (!known(l)) err(where, 'reaction ' + r.id + ' uses unknown liquid ' + l)
      if (r.effects.includes('precipitate') && !r.precipitate)
        err(where, 'reaction ' + r.id + ' has the precipitate effect but no precipitate')
    }
  }

  for (const p of lesson.predictions) {
    if (!p.options.some((o) => o.id === p.answer))
      err(where, 'prediction ' + p.id + ' answer is not an option')
    for (const a of p.accept ?? [])
      if (!p.options.some((o) => o.id === a))
        err(where, 'prediction ' + p.id + ' accepts ' + a + ', which is not an option')
  }
  for (const r of lesson.reflections) {
    const opts = new Set((r.options ?? []).map((o) => o.id))
    for (const a of r.answer ?? [])
      if (!opts.has(a)) err(where, 'reflection ' + r.id + ' answer ' + a + ' is not an option')
  }

  // Lesson and Finder catalog must agree on grade band and on whether a lesson exists.
  const entry = catalog.experiments.find((e) => e.id === lesson.id)
  if (entry && !entry.hasLesson) err(where, 'catalog entry says hasLesson: false')
  if (entry) {
    const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x))
    if (!same([...entry.grades].sort(), [...lesson.gradeLevels].sort()))
      err(where, `grades ${lesson.gradeLevels} differ from the catalog (${entry.grades})`)
    // The Finder's "required" list must be exactly the lesson's required materials.
    const lessonRequired = lesson.materials.filter((m) => m.required).map((m) => m.materialIds[0])
    if (!same([...new Set(lessonRequired)], [...new Set(entry.required)]))
      err(
        where,
        `required materials [${lessonRequired}] differ from the catalog [${entry.required}]`,
      )
  }

  for (const step of steps) {
    const w = where + '#' + step.id
    if (stepIds.has(step.id)) err(w, 'duplicate step id')
    stepIds.add(step.id)
    for (const m of step.materials ?? [])
      if (!lessonMaterials.has(m)) err(w, 'unknown material ' + m)
    for (const n of step.safetyNotes ?? []) if (!notes.has(n)) err(w, 'unknown safety note ' + n)
    for (const p of step.predictions ?? [])
      if (!predictions.has(p)) err(w, 'unknown prediction ' + p)
    if (step.compareWith && !predictions.has(step.compareWith))
      err(w, 'unknown prediction ' + step.compareWith)
    for (const r of step.observe ?? []) if (!regions.has(r)) err(w, 'unknown region ' + r)
    for (const r of step.reflections ?? [])
      if (!reflections.has(r)) err(w, 'unknown reflection ' + r)
    for (const c of step.checks) {
      if (checkIds.has(c.id)) err(w, 'duplicate check id ' + c.id)
      checkIds.add(c.id)
      if ((c.type === 'present' || c.type === 'count') && !lessonMaterials.has(c.material))
        err(w, 'check ' + c.id + ' unknown material ' + c.material)
      if ((c.type === 'color_in' || c.type === 'color_changed') && !regions.has(c.region))
        err(w, 'check ' + c.id + ' unknown region ' + c.region)
      if (c.type === 'color_in')
        for (const l of c.labels)
          if (!labels.has(l)) err(w, 'check ' + c.id + ' unknown color label ' + l)
      if (c.type === 'ack' && !notes.has(c.safetyNote))
        err(w, 'check ' + c.id + ' unknown safety note ' + c.safetyNote)
      if (c.type === 'count' && c.max !== undefined && c.max < c.min)
        err(w, 'check ' + c.id + ' has max < min')
      if (c.type === 'absent' && modelLabels.size && !modelLabels.has(c.detectClass)) {
        warn(
          w,
          'check ' +
            c.id +
            ': the detector has no "' +
            c.detectClass +
            '" class; the app asks the group to confirm instead',
        )
        if (!c.confirm)
          err(
            w,
            'check ' +
              c.id +
              ' needs "confirm" text because the camera cannot see ' +
              c.detectClass,
          )
      }
    }
    for (const key of Object.keys(step.offlineHints ?? {}))
      if (!step.checks.some((c) => c.id === key)) err(w, 'offline hints for unknown check ' + key)
    for (const [region, label] of Object.entries(step.result?.regions ?? {})) {
      if (!regions.has(region)) err(w, 'result for unknown region ' + region)
      if (!labels.has(label)) err(w, 'result uses unknown color label ' + label)
    }
  }
  // Demo path (P8-212): its steps, predictions and reflections come from the lesson, the
  // prediction and reflection are asked on one of its steps, and a bench start needs Virtual.
  if (lesson.demo) {
    const d = lesson.demo
    const w = where + '#demo'
    for (const m of d.modes)
      if (!lesson.modes.includes(m)) err(w, 'mode ' + m + ' is not one of the lesson modes')
    const demoSteps = steps.filter((s) => d.steps.includes(s.id))
    for (const id of d.steps) if (!stepIds.has(id)) err(w, 'unknown step ' + id)
    for (const p of d.predictions)
      if (!demoSteps.some((s) => (s.predictions ?? []).includes(p)))
        err(w, 'prediction ' + p + ' is not asked on a demo step')
    for (const r of d.reflections)
      if (!demoSteps.some((s) => (s.reflections ?? []).includes(r)))
        err(w, 'reflection ' + r + ' is not asked on a demo step')
    if (!d.predictions.length || !d.reflections.length)
      err(w, 'needs one prediction and one reflection')
    if (d.benchStart) {
      if (!d.modes.includes('virtual') || !lesson.virtual)
        err(w, 'benchStart needs Virtual mode and a virtual bench')
      for (const [id, v] of Object.entries(d.benchStart)) {
        if (!lesson.virtual?.vessels[id]) err(w, 'benchStart names unknown vessel ' + id)
        for (const l of Object.keys(v.contents))
          if (!BASE_LIQUIDS.has(l) && !labels.has(l))
            err(w, 'benchStart vessel ' + id + ' holds unknown liquid ' + l)
        if (v.state && !BASE_LIQUIDS.has(v.state) && !labels.has(v.state))
          err(w, 'benchStart vessel ' + id + ' shows unknown state ' + v.state)
      }
    }
  }
  const order = steps.map((s) => s.id)
  for (const step of steps)
    for (const c of step.checks)
      if (c.type === 'order') {
        if (!stepIds.has(c.after))
          err(where + '#' + step.id, 'order check refers to unknown step ' + c.after)
        else if (order.indexOf(c.after) >= order.indexOf(step.id))
          err(where + '#' + step.id, 'order check must refer to an earlier step, not ' + c.after)
      }
}

// ---- bug-hunt challenges (P7-12)
const challengeIds = new Map()
for (const id of lessonDirs) {
  const lesson = read(join(dir, id, 'lesson.json'))
  const ids = new Set()
  for (const c of lesson.challenges ?? []) {
    const w = id + '/lesson.json#challenge:' + c.id
    if (ids.has(c.id)) err(w, 'duplicate challenge id')
    ids.add(c.id)
    const items = new Set(c.scene.map((s) => s.id))
    if (items.size !== c.scene.length) err(w, 'duplicate scene item id')
    const bugItems = new Set()
    for (const b of c.bugs) {
      if (!items.has(b.item)) err(w, 'bug ' + b.id + ' points at unknown scene item ' + b.item)
      if (bugItems.has(b.item)) err(w, 'two bugs on scene item ' + b.item)
      bugItems.add(b.item)
      if (!b.options.some((o) => o.id === b.answer))
        err(w, 'bug ' + b.id + ' answer is not one of its options')
    }
    if (bugItems.size >= items.size) err(w, 'needs at least one correct (distractor) scene item')
  }
  challengeIds.set(id, ids)
}

// ---- missions.json (P7-13)
const missionsPath = join(dir, 'missions.json')
if (existsSync(missionsPath)) {
  const missions = read(missionsPath)
  const nodeIds = new Set()
  for (const u of missions.units)
    for (const n of u.nodes) {
      const w = 'missions.json#' + n.id
      if (nodeIds.has(n.id)) err(w, 'duplicate node id')
      nodeIds.add(n.id)
      if (n.kind === 'lesson' && !challengeIds.has(n.lessonId))
        err(w, 'unknown lesson ' + n.lessonId)
      if (n.kind === 'bughunt' && !challengeIds.get(n.lessonId)?.has(n.challengeId))
        err(w, 'unknown challenge ' + n.lessonId + ':' + n.challengeId)
      if (n.kind === 'soon' && !catalogIds.has(n.catalogId))
        err(w, 'unknown catalog entry ' + n.catalogId)
      if (!['lesson', 'bughunt', 'soon'].includes(n.kind)) err(w, 'unknown kind ' + n.kind)
    }
  for (const u of missions.units)
    for (const n of u.nodes)
      for (const a of n.after ?? [])
        if (!nodeIds.has(a)) err('missions.json#' + n.id, 'after refers to unknown node ' + a)
}

// ---- minigames.json and almanac.json (Challenge Mode, ASSESSMENT §7.7–7.8)
const bilingual = (o) => !!(o?.en && o?.fil)
const gamesPath = join(dir, 'minigames.json')
if (existsSync(gamesPath)) {
  const games = read(gamesPath)
  const seen = new Set()
  for (const c of games.safeOrNot ?? []) {
    const w = 'minigames.json#safeOrNot/' + c.id
    if (seen.has(c.id)) err(w, 'duplicate id')
    seen.add(c.id)
    if (typeof c.safe !== 'boolean') err(w, 'safe must be true or false')
    if (!bilingual(c.text) || !bilingual(c.why)) err(w, 'text and why need en and fil')
  }
  const cd = games.colourDetective
  if (cd) {
    const lesson = existsSync(join(dir, cd.lessonId, 'lesson.json'))
      ? read(join(dir, cd.lessonId, 'lesson.json'))
      : null
    if (!lesson) err('minigames.json#colourDetective', 'unknown lesson ' + cd.lessonId)
    const bands = new Set((lesson?.colorTable ?? []).map((b) => b.label))
    const families = new Set()
    for (const f of cd.families ?? []) {
      families.add(f.id)
      if (!bands.has(f.band)) err('minigames.json#family/' + f.id, 'unknown colour band ' + f.band)
      if (!bilingual(f.label)) err('minigames.json#family/' + f.id, 'label needs en and fil')
    }
    for (const l of cd.liquids ?? []) {
      const w = 'minigames.json#liquid/' + l.id
      if (!families.has(l.answer)) err(w, 'answer is not a family: ' + l.answer)
      if (!bilingual(l.name) || !bilingual(l.why)) err(w, 'name and why need en and fil')
    }
  }
}
const almanacPath = join(dir, 'almanac.json')
if (existsSync(almanacPath)) {
  for (const [id, fact] of Object.entries(read(almanacPath).facts ?? {})) {
    if (!materialIds.has(id)) err('almanac.json#' + id, 'not a material')
    if (!bilingual(fact)) err('almanac.json#' + id, 'fact needs en and fil')
  }
}

// ---- labbook.json (Lab Book tools, P8-187). That every bench item has an entry is checked
// against the catalog in apps/web/src/content/labbook.test.ts.
const labBookPath = join(dir, 'labbook.json')
if (existsSync(labBookPath)) {
  const seen = new Set()
  for (const tool of read(labBookPath).tools ?? []) {
    const w = 'labbook.json#' + tool.id
    if (seen.has(tool.id)) err(w, 'duplicate tool')
    seen.add(tool.id)
    for (const id of tool.materials ?? [])
      if (!materialIds.has(id)) err(w, 'unknown material ' + id)
    if (!bilingual(tool.about) || !bilingual(tool.safety))
      err(w, 'about and safety need en and fil')
    const steps = tool.howTo ?? []
    if (steps.length < 2 || steps.length > 4) err(w, 'howTo needs 2 to 4 steps')
    if (!steps.every(bilingual)) err(w, 'every howTo step needs en and fil')
  }
}

// ---- hazards.json (Safety-First Improvisation: dangerous combinations)
const hazardsPath = join(dir, 'hazards.json')
if (existsSync(hazardsPath)) {
  const hz = read(hazardsPath)
  const ids = new Set()
  for (const h of hz.hazards ?? []) {
    const w = 'hazards.json#' + h.id
    if (ids.has(h.id)) err(w, 'duplicate id')
    ids.add(h.id)
    if (materialIds.has(h.id)) err(w, 'a hazard must never also be a library material')
    if (!bilingual(h.name) || !bilingual(h.why)) err(w, 'name and why need en and fil')
    if (!Array.isArray(h.aliases) || !h.aliases.length) err(w, 'aliases required')
  }
  const categories = new Set(read(join(dir, 'materials.json')).materials.map((m) => m.category))
  for (const p of hz.pairs ?? []) {
    const w = 'hazards.json#pair/' + p.id
    for (const side of [p.a, p.b]) {
      const ok = side.startsWith('category:')
        ? categories.has(side.slice('category:'.length))
        : ids.has(side) || materialIds.has(side)
      if (!ok) err(w, 'unknown side ' + side)
    }
    if (!ids.has(p.a) && !ids.has(p.b)) err(w, 'at least one side must be a hazard')
    if (!bilingual(p.produces) || !bilingual(p.why)) err(w, 'produces and why need en and fil')
    if (!/^R\d+$/.test(p.source ?? '')) err(w, 'source must be a reference id like R84')
  }
  for (const p of hz.safePairs ?? []) {
    const w = 'hazards.json#safe/' + p.id
    for (const side of [p.a, p.b])
      if (!materialIds.has(side)) err(w, 'safe pairs use library materials only: ' + side)
    if (!bilingual(p.why)) err(w, 'why needs en and fil')
  }
}

if (warnings.length)
  console.warn('⚠ ' + warnings.length + ' warning(s):\n  - ' + warnings.join('\n  - '))
if (errors.length) {
  console.error('✖ ' + errors.length + ' content error(s):\n  - ' + errors.join('\n  - '))
  process.exit(1)
}
console.log(
  '✔ content valid: ' +
    materialIds.size +
    ' materials, ' +
    catalogIds.size +
    ' catalog entries, ' +
    lessonDirs.length +
    ' lessons',
)
