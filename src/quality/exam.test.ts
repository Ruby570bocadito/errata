import { describe, expect, it } from 'vitest';
import { addDays, daysBetween, examDayIn, localDay, planExam, readExam, type SkillState } from '../engine/exam';
import { families } from '../packs/index';
import { TOPICS, UNCOVERED } from '../packs/topics';
import { stageSkills } from '../packs/curriculum';
import { DEV_TEXTS, HELD_OUT_TEXTS, PRIMARY_HELD_OUT, PRIMARY_TEXTS, REPORTED_TEXTS, TESTER_TEXTS, UPPER_HELD_OUT, UPPER_TEXTS, type ExamText } from './exam-texts';

// The gate of the exam mode: of the skills it says are on the exam, at least 7 in 10 must be
// (precision), and of those that are, it must find at least 85 in 100 (coverage).
const PRECISION = 0.7;
const COVERAGE = 0.85;

function measure(texts: ExamText[]) {
  let found = 0;
  let correct = 0;
  let expected = 0;
  let topics = 0;
  let topicsFound = 0;
  const notes: string[] = [];
  for (const sample of texts) {
    const reading = readExam(sample.text, TOPICS, UNCOVERED);
    // As in the app: only the stops of the student's own stage are offered.
    const mine = new Set(stageSkills(sample.stage ?? 'secondary').map((family) => family.id));
    const ids = reading.skills.map((skill) => skill.id).filter((id) => mine.has(id));
    const names = reading.uncovered.map((u) => UNCOVERED[u.index].name.es);
    const extra = ids.filter((id) => !sample.skills.includes(id));
    const missed = sample.skills.filter((id) => !ids.includes(id));
    found += ids.length;
    correct += ids.length - extra.length;
    expected += sample.skills.length;
    topics += sample.uncovered.length;
    topicsFound += sample.uncovered.filter((name) => names.includes(name)).length;
    const wrongTopics = [...sample.uncovered.filter((name) => !names.includes(name)).map((n) => `missed topic ${n}`), ...names.filter((n) => !sample.uncovered.includes(n)).map((n) => `extra topic ${n}`)];
    if (extra.length || missed.length || wrongTopics.length) notes.push(`${sample.name}: extra [${extra}] missed [${missed}] ${wrongTopics.join(', ')}`);
  }
  return { precision: found ? correct / found : 1, coverage: expected ? correct / expected : 1, topics: topics ? topicsFound / topics : 1, notes };
}

describe('reading what is on an exam', () => {
  it('knows every skill by some name', () => {
    for (const family of families) {
      const topic = TOPICS[family.id];
      expect(topic, `no topic words for ${family.id}`).toBeDefined();
      expect(topic.terms.es.length + topic.terms.en.length, family.id).toBeGreaterThanOrEqual(3);
    }
    expect(Object.keys(TOPICS).filter((id) => !families.some((f) => f.id === id))).toEqual([]);
  });

  it('passes the gate on the texts it was written with', () => {
    const result = measure([...DEV_TEXTS, ...PRIMARY_TEXTS, ...UPPER_TEXTS, ...REPORTED_TEXTS, ...TESTER_TEXTS]);
    console.log(`texts used while writing: precision ${(result.precision * 100).toFixed(0)}%, coverage ${(result.coverage * 100).toFixed(0)}%, uncovered topics recognised ${(result.topics * 100).toFixed(0)}%\n  ${result.notes.join('\n  ')}`);
    expect(result.precision).toBeGreaterThanOrEqual(PRECISION);
    expect(result.coverage).toBeGreaterThanOrEqual(COVERAGE);
  });

  it('passes the gate on texts it had never seen', () => {
    const result = measure([...HELD_OUT_TEXTS, ...PRIMARY_HELD_OUT, ...UPPER_HELD_OUT]);
    console.log(`texts held out: precision ${(result.precision * 100).toFixed(0)}%, coverage ${(result.coverage * 100).toFixed(0)}%, uncovered topics recognised ${(result.topics * 100).toFixed(0)}%\n  ${result.notes.join('\n  ')}`);
    expect(result.precision).toBeGreaterThanOrEqual(PRECISION);
    expect(result.coverage).toBeGreaterThanOrEqual(COVERAGE);
  });

  it('leaves out what the text says is not on the exam, and says why it found the rest', () => {
    const reading = readExam(DEV_TEXTS[0].text, TOPICS, UNCOVERED);
    expect(reading.uncovered).toEqual([]);
    const fractions = reading.skills.find((skill) => skill.id === 'frac-add')!;
    expect(fractions.evidence[0]).toContain('fracciones');
    const sheet = readExam('1) 3/4 + 1/2 =', TOPICS, UNCOVERED);
    expect(sheet.skills.map((s) => s.id)).toEqual(['frac-add']);
    expect(sheet.skills[0].evidence).toEqual(['3/4 + 1/2']);
    // a bare "not" or "no" right before a name rules it out too
    for (const text of ['Adding fractions, but not percentages.', 'Suma de fracciones, no porcentajes.']) {
      const ids = readExam(text, TOPICS, UNCOVERED).skills.map((s) => s.id);
      expect(ids).toContain('frac-add');
      expect(ids).not.toContain('percent-change');
    }
  });

  it('finds nothing in a text about something else', () => {
    expect(readExam('Mañana no hay clase de música. Traed la flauta el jueves.', TOPICS, UNCOVERED)).toEqual({ skills: [], uncovered: [] });
    expect(readExam('', TOPICS, UNCOVERED)).toEqual({ skills: [], uncovered: [] });
  });
});

describe('the plan for an exam', () => {
  const skills = ['frac-add', 'frac-sub', 'frac-mult', 'frac-div', 'pow-basic', 'pow-product', 'linear-eq'];
  const exam = { date: '2026-12-18', skills, uncovered: [] };
  const states: Record<string, SkillState> = {
    'frac-mult': { status: 'alive', bugId: 'frac-mult/flip-second' },
    'pow-basic': { status: 'patched', bugId: 'pow-basic/zero-is-zero' },
    'linear-eq': { status: 'clean', bugId: null },
  };
  const stateOf = (skill: string) => states[skill];

  it('counts days in the student’s calendar', () => {
    expect(daysBetween('2026-12-10', '2026-12-18')).toBe(8);
    expect(daysBetween('2026-12-31', '2027-01-01')).toBe(1);
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(localDay(new Date(2026, 11, 11, 0, 30))).toBe('2026-12-11');
  });

  it('the night before: the live bug first, and no more than fits in twenty minutes', () => {
    const plan = planExam(exam, stateOf, '2026-12-17');
    expect(plan.daysLeft).toBe(1);
    expect(plan.today[0]).toBe('frac-mult');
    expect(plan.today.length).toBe(5);
    expect(plan.later).toEqual([]);
    expect(plan.done.sort()).toEqual(['linear-eq', 'pow-basic']);
  });

  it('with days to spare: a few stops a day', () => {
    const plan = planExam(exam, stateOf, '2026-12-14');
    expect(plan.today).toEqual(['frac-mult', 'frac-add']);
    expect(plan.later.length).toBe(3);
  });

  it('on the day: what will catch you, the live bug before the patched one', () => {
    const plan = planExam(exam, stateOf, '2026-12-18');
    expect(plan.daysLeft).toBe(0);
    expect(plan.watch).toEqual([
      { skill: 'frac-mult', bugId: 'frac-mult/flip-second', patched: false },
      { skill: 'pow-basic', bugId: 'pow-basic/zero-is-zero', patched: true },
    ]);
  });

  it('afterwards there is nothing left for today', () => {
    expect(planExam(exam, stateOf, '2026-12-19').today).toEqual([]);
  });
});

describe('a chat message, the way it is really written', () => {
  it('reads "d" as "de"', () => {
    const reading = readExam('profe ha dicho q el control d fyq es d densidad y cambios d unidades, lo d los atomos no entra', TOPICS, UNCOVERED);
    expect(reading.skills.map((s) => s.id).sort()).toEqual(['area-units', 'density', 'speed-units', 'time-units', 'volume-units']);
    expect(reading.uncovered).toEqual([]);
  });
});

describe('the day of the exam, when the text says it', () => {
  // Friday 11 December 2026.
  const today = '2026-12-11';
  it('reads tomorrow, the day after, today and weekdays', () => {
    expect(examDayIn('el examen es mañana', today)).toBe('2026-12-12');
    expect(examDayIn('Test tomorrow: fractions', today)).toBe('2026-12-12');
    expect(examDayIn('pasado mañana entra todo', today)).toBe('2026-12-13');
    expect(examDayIn('Test on Friday', today)).toBe('2026-12-18');
    expect(examDayIn('el miércoles examen de mates', today)).toBe('2026-12-16');
    expect(examDayIn('hoy a última hora', today)).toBe(today);
  });
  it('says nothing when no day, or more than one, is named', () => {
    expect(examDayIn('fracciones y potencias', today)).toBe(null);
    expect(examDayIn('el lunes fracciones y el jueves potencias', today)).toBe(null);
    expect(examDayIn('repasa por la mañana', today)).toBe(null);
  });
});

