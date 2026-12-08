/**
 * Demo paths (P8-212). A lesson's optional `demo` block names some of its own steps, one
 * prediction and one reflection; this derives the short lesson the player runs for a
 * demo session. It never copies or edits the full lesson, which stays the default.
 *
 * Inside the derived lesson:
 * - only the demo steps, in the lesson's order;
 * - each step asks only the demo's prediction and reflection (others are left out, so
 *   Next never waits for a question the demo skips);
 * - an `order` check on a step the demo skips is dropped (the demo starts mid-lesson);
 * - `compareWith` a skipped prediction is dropped.
 * Checks, safety notes, adult supervision and results are otherwise the lesson's own.
 */
import type { Lesson, Mode } from './types'

export function hasDemo(lesson: Pick<Lesson, 'demo'>, mode?: Mode): boolean {
  return !!lesson.demo && (!mode || lesson.demo.modes.includes(mode))
}

export function demoLesson(lesson: Lesson): Lesson {
  const d = lesson.demo
  if (!d) return lesson
  const keep = new Set(d.steps)
  const preds = new Set(d.predictions)
  const refls = new Set(d.reflections)
  return {
    ...lesson,
    stages: lesson.stages
      .map((stage) => ({
        ...stage,
        steps: stage.steps
          .filter((s) => keep.has(s.id))
          .map((s) => {
            const step = {
              ...s,
              checks: s.checks.filter((c) => c.type !== 'order' || keep.has(c.after)),
            }
            if (s.predictions) step.predictions = s.predictions.filter((p) => preds.has(p))
            if (s.reflections) step.reflections = s.reflections.filter((r) => refls.has(r))
            if (s.compareWith && !preds.has(s.compareWith)) delete step.compareWith
            return step
          }),
      }))
      .filter((stage) => stage.steps.length > 0),
  }
}
