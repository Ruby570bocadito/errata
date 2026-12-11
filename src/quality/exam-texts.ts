// What students actually have when an exam is coming: a chat message, a teacher's announcement,
// a syllabus line, a sheet of exercises. Each text says which skills a student would expect
// Errata to pick up, and which topics it should admit it does not have.
//
// The first ten were used while the word lists were being written. The last five were written
// before the reader was run on anything and were not used to adjust it: they are the honest
// measure.

export interface ExamText {
  name: string;
  /** Whose exam it is. The app only offers the stops of the student's own stage. Secondary unless said. */
  stage?: 'primary' | 'secondary' | 'upper';
  text: string;
  skills: string[];
  /** Spanish names of the uncovered topics it should recognise. */
  uncovered: string[];
}

const FRACTIONS = ['frac-add', 'frac-sub', 'frac-mult', 'frac-div'];
const POWERS = ['pow-basic', 'pow-product', 'neg-sq'];
const EQUATIONS = ['linear-eq', 'eq-brackets', 'eq-both-sides'];
const CONVERSIONS = ['area-units', 'volume-units', 'speed-units', 'time-units'];

export const DEV_TEXTS: ExamText[] = [
  {
    name: 'class chat, maths',
    text: 'el examen de mates del viernes entra: fracciones, potencias y ecuaciones de primer grado. menos lo de notación científica',
    skills: [...FRACTIONS, ...POWERS, ...EQUATIONS],
    uncovered: [],
  },
  {
    name: 'teacher’s announcement, integers',
    text: 'Examen Tema 4: Números enteros. Suma y resta de enteros, regla de los signos, operaciones combinadas y potencias de enteros.',
    skills: ['int-sub-neg', 'int-mult', 'order-ops', 'neg-sq'],
    uncovered: [],
  },
  {
    name: 'revision sheet, only exercises',
    text: 'Repaso para el control:\n1) 3/4 + 1/2 =\n2) 5/6 − 1/3 =\n3) 2/3 · 4/5 =\n4) 3/5 : 2/7 =\n5) (−3)² =   −3² =\n6) 2³ · 2⁴ =',
    skills: [...FRACTIONS, 'neg-sq', 'pow-product', 'pow-basic'],
    uncovered: [],
  },
  {
    name: 'physics and chemistry, matter',
    text: 'Física y Química, control del tema 1: la materia. Propiedades de la materia, masa y volumen, densidad (d = m/V, en g/cm3). Cambios de unidades con factores de conversión. También entra el método científico.',
    skills: ['density', ...CONVERSIONS],
    uncovered: ['Método científico'],
  },
  {
    name: 'English, in English',
    text: 'Exam unit 3: past simple (regular and irregular verbs), comparatives and superlatives, vocabulary unit 3.',
    skills: ['eng-irregular-past', 'eng-doubling', 'eng-y-past', 'eng-comparative'],
    uncovered: ['Superlativos', 'Vocabulario'],
  },
  {
    name: 'maths test, in English, with something left out',
    text: 'Maths test on Thursday: percentages (percentage increase and decrease), order of operations (BODMAS) and solving equations with x on both sides. Pythagoras is not on the test.',
    skills: ['percent-change', 'order-ops', ...EQUATIONS],
    uncovered: [],
  },
  {
    name: 'equations and a percentage, as exercises',
    text: 'Resuelve: a) 3x + 5 = 20  b) 2(x − 3) = 8  c) 5x − 2 = 3x + 6. Calcula el 20 % de 150.',
    skills: [...EQUATIONS, 'percent-change'],
    uncovered: [],
  },
  {
    name: 'a unit Errata does not have at all',
    text: 'Tema 9: Estadística y probabilidad. Tablas de frecuencias, media, moda y mediana. Probabilidad de un suceso.',
    skills: [],
    uncovered: ['Estadística', 'Probabilidad'],
  },
  {
    name: 'two units, one of them not covered',
    text: 'Entra el tema 2 (decimales y porcentajes) y el tema 3 (proporcionalidad). No entran los problemas de áreas y perímetros.',
    skills: ['dec-mult', 'percent-change'],
    uncovered: ['Proporcionalidad'],
  },
  {
    name: 'kinematics',
    text: 'Examen de cinemática: movimiento rectilíneo uniforme, pasar de km/h a m/s y gráficas.',
    skills: ['speed-units'],
    uncovered: ['Movimiento', 'Funciones y gráficas'],
  },
];

/** Primary texts, added with the primary skills. The last one was written before the reader was run on it. */
export const PRIMARY_TEXTS: ExamText[] = [
  {
    name: 'primary, the teacher’s note',
    stage: 'primary',
    text: 'Control de mates: sumas y restas con llevadas, multiplicar por una cifra y redondear.',
    skills: ['add-carry', 'sub-borrow', 'mult-carry', 'round-whole'],
    uncovered: [],
  },
  {
    name: 'primary, two units',
    stage: 'primary',
    text: 'Examen tema 6: los números decimales (comparar y sumar decimales). Tema 7: fracciones.',
    skills: ['dec-compare', 'dec-add', 'frac-compare'],
    uncovered: [],
  },
  {
    name: 'primary, a sheet of sums',
    stage: 'primary',
    text: '1) 256 + 178 =\n2) 403 − 158 =\n3) 27 × 3 =\n4) Calcula el perímetro y el área de un rectángulo de 5 cm por 3 cm',
    skills: ['add-carry', 'sub-borrow', 'mult-carry', 'rect-measure'],
    uncovered: [],
  },
];

/** Upper-secondary texts, added with those skills. */
export const UPPER_TEXTS: ExamText[] = [
  {
    name: 'upper, maths with something left out',
    stage: 'upper',
    text: 'Examen de mates 1º Bach: logaritmos, potencias de exponente fraccionario y notación científica. Las derivadas no entran.',
    skills: ['log-basic', 'exp-negative', 'sci-notation'],
    uncovered: [],
  },
  {
    name: 'upper, use of English',
    stage: 'upper',
    text: 'Use of English: second conditional, gerunds and infinitives, and reported speech.',
    skills: ['eng-second-conditional', 'eng-verb-patterns'],
    uncovered: ['Estilo indirecto'],
  },
];

/** Written before the reader was run on it. */
export const UPPER_HELD_OUT: ExamText[] = [
  {
    name: 'upper, two subjects in one message',
    stage: 'upper',
    text: 'química: el mol y la masa molar, y estequiometría básica. mates: derivadas e identidades notables',
    skills: ['mole-calc', 'derivative-power', 'binomial-square'],
    uncovered: ['Estequiometría'],
  },
];

/** Found by a simulated user: the longer name has to win over the topic inside it. */
export const REPORTED_TEXTS: ExamText[] = [
  {
    name: 'upper, a class message with "derivadas de polinomios"',
    stage: 'upper',
    text: 'Mañana entra: logaritmos, notación científica, identidades notables y derivadas de polinomios',
    skills: ['log-basic', 'sci-notation', 'binomial-square', 'derivative-power'],
    uncovered: [],
  },
];

/** Written by a tester who tried to break the reader (December 11), and the reader then fixed. */
export const TESTER_TEXTS: ExamText[] = [
  {
    name: 'a class chat spelt by ear',
    text: 'profe dijo q entra lo de las fraciones, ecuasiones d primer grado y potensias, tmb los negativos y el %',
    skills: ['frac-add', 'frac-sub', 'frac-mult', 'frac-div', 'linear-eq', 'eq-brackets', 'eq-both-sides', 'pow-basic', 'pow-product', 'neg-sq', 'int-sub-neg', 'int-mult', 'percent-change'],
    uncovered: [],
  },
  {
    name: 'a topic named as in, then ruled out',
    text: 'Entra fracciones, potencias y ecuaciones, pero no entran las potencias.',
    skills: ['frac-add', 'frac-sub', 'frac-mult', 'frac-div', 'linear-eq', 'eq-brackets', 'eq-both-sides'],
    uncovered: [],
  },
];

export const PRIMARY_HELD_OUT: ExamText[] = [
  {
    name: 'primary, a message between classmates',
    stage: 'primary',
    text: 'mañana examen de mates!! entra perímetro y área, redondeo y las restas llevando',
    skills: ['rect-measure', 'round-whole', 'sub-borrow'],
    uncovered: [],
  },
];

export const HELD_OUT_TEXTS: ExamText[] = [
  {
    name: 'chat, how a student writes',
    text: 'oye q entra en el de mates?? -- tema 5 potencias y raices, y las operaciones combinadas del tema 1',
    skills: [...POWERS, 'order-ops'],
    uncovered: ['Raíces'],
  },
  {
    name: 'science quiz, in English',
    text: 'Science quiz: density, converting units (cm3 to litres, km/h to m/s) and states of matter.',
    skills: ['density', ...CONVERSIONS],
    uncovered: ['Estados de la materia'],
  },
  {
    name: 'English class, announced in Spanish',
    text: 'Para el examen de inglés: present simple (third person -s), plurals, y el writing de la página 34. No entra el present continuous.',
    skills: ['eng-third-person', 'eng-plural'],
    uncovered: ['Redacción y comprensión'],
  },
  {
    name: 'mixed sheet of exercises',
    text: '1. Calcula: 12 − 3 × 2 ; 4 + 18 : 3\n2. Calcula: 7 − (−4) ; (−3) × (−5)\n3. Pasa 2 m² a cm² y 3 dm³ a cm³\n4. Pasa 1,5 h a minutos',
    skills: ['order-ops', 'int-sub-neg', 'int-mult', 'area-units', 'volume-units', 'time-units'],
    uncovered: [],
  },
  {
    name: 'end-of-term exam',
    text: 'Examen global 1ª evaluación: números enteros, fracciones y decimales, potencias, ecuaciones sencillas y sistemas de ecuaciones (solo los fáciles).',
    skills: ['int-sub-neg', 'int-mult', ...FRACTIONS, 'dec-mult', ...POWERS, ...EQUATIONS],
    uncovered: ['Sistemas de ecuaciones'],
  },
];
