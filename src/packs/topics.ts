// What each skill is called in a teacher's note, a class chat or a syllabus, and what its
// exercises look like when written down. The exam mode reads a pasted text with these, on the
// device, with no AI. A skill without an entry here fails the tests: it could never be found.
//
// Words are matched whole, without accents and in any language at once (an English class in
// Spain is announced in Spanish with English words in it). Patterns run on a text where
// × · * are "*", ÷ is ":", − is "-" and ² is "^2".

export interface Topic {
  terms: { es: string[]; en: string[] };
  /** What an exercise of this skill looks like. */
  patterns: RegExp[];
}

const fractions = { es: ['fracciones', 'operaciones con fracciones'], en: ['fractions', 'operations with fractions'] };
const equations = { es: ['ecuaciones', 'ecuaciones de primer grado', 'ecuaciones lineales', 'resolver ecuaciones'], en: ['equations', 'linear equations', 'solving equations'] };
const powers = { es: ['potencias'], en: ['powers', 'exponents', 'indices'] };
const integers = { es: ['numeros enteros', 'enteros', 'numeros negativos', 'negativos'], en: ['integers', 'negative numbers', 'negatives'] };
const conversions = {
  es: ['cambio de unidades', 'cambios de unidades', 'conversion de unidades', 'factores de conversion', 'magnitudes y unidades', 'sistema internacional'],
  en: ['unit conversion', 'converting units', 'conversion of units', 'si units'],
};
const pastSimple = { es: ['past simple', 'pasado simple'], en: ['past simple', 'simple past', 'past tense'] };
const join = (a: { es: string[]; en: string[] }, es: string[], en: string[]) => ({ es: [...a.es, ...es], en: [...a.en, ...en] });

export const TOPICS: Record<string, Topic> = {
  // ---------- primary ----------
  'add-carry': {
    terms: { es: ['sumas', 'sumas con llevadas', 'suma con llevadas', 'sumar llevando', 'sumas llevando', 'sumas y restas'], en: ['addition', 'adding with carrying', 'column addition', 'addition and subtraction'] },
    patterns: [/\b\d{2,3}\s*\+\s*\d{2,3}\b(?!\s*[/.,]\d)/],
  },
  'sub-borrow': {
    terms: { es: ['restas', 'restas con llevadas', 'resta con llevadas', 'restar llevando', 'restas llevando', 'sumas y restas'], en: ['subtraction', 'subtracting with borrowing', 'column subtraction', 'addition and subtraction'] },
    patterns: [/(?<![\d-])\b\d{2,3}\s+-\s+\d{2,3}\b(?!\s*[/.,]\d)/],
  },
  'mult-carry': {
    terms: { es: ['multiplicaciones', 'multiplicar por una cifra', 'multiplicacion por una cifra', 'multiplicar llevando', 'multiplicaciones llevando', 'tablas de multiplicar'], en: ['multiplication', 'times tables', 'multiplying by one digit'] },
    patterns: [/\b\d{2,3}\s*[*x]\s*\d\b(?!\s*[/.,^]|\d)/],
  },
  'round-whole': { terms: { es: ['redondeo', 'redondear', 'redondea', 'aproximar', 'aproximacion'], en: ['rounding', 'round to the nearest', 'nearest ten', 'nearest hundred'] }, patterns: [] },
  'dec-compare': { terms: { es: ['comparar decimales', 'ordenar decimales', 'comparar y ordenar decimales', 'decimales', 'numeros decimales'], en: ['comparing decimals', 'ordering decimals', 'decimals', 'decimal numbers'] }, patterns: [] },
  'dec-add': {
    terms: { es: ['sumar decimales', 'suma de decimales', 'sumas con decimales', 'operaciones con decimales', 'decimales', 'numeros decimales'], en: ['adding decimals', 'decimals', 'decimal numbers'] },
    patterns: [/\d+[.,]\d+\s*\+\s*\d+/, /\b\d+\s*\+\s*\d+[.,]\d+/],
  },
  'frac-compare': { terms: { es: ['comparar fracciones', 'ordenar fracciones', 'comparar y ordenar fracciones', 'fracciones'], en: ['comparing fractions', 'ordering fractions', 'fractions'] }, patterns: [] },
  'rect-measure': {
    terms: { es: ['perimetro', 'perimetros', 'area', 'areas', 'perimetro y area', 'area y perimetro', 'areas y perimetros', 'rectangulo', 'rectangulos'], en: ['perimeter', 'area', 'perimeter and area', 'area and perimeter', 'rectangle', 'rectangles'] },
    patterns: [],
  },

  // ---------- secondary ----------
  'order-ops': {
    terms: { es: ['jerarquia de operaciones', 'jerarquia de las operaciones', 'orden de las operaciones', 'operaciones combinadas', 'prioridad de operaciones', 'prioridad de las operaciones'], en: ['order of operations', 'bodmas', 'bidmas', 'pemdas'] },
    patterns: [/\d+\s*[+-]\s*\d+\s*[*x:]\s*\d+(?!\s*\/)/, /\d+\s*[*x:]\s*\d+\s*[+-]\s*\d+(?!\s*\/)/],
  },
  'int-sub-neg': { terms: join(integers, ['suma y resta de enteros', 'restar negativos'], ['subtracting negatives', 'adding and subtracting integers']), patterns: [/\d+\s*-\s*\(\s*-\s*\d+\s*\)/] },
  'int-mult': { terms: join(integers, ['regla de los signos', 'multiplicar enteros', 'multiplicacion de enteros'], ['rule of signs', 'multiplying negatives', 'multiplying integers']), patterns: [/\(\s*-\s*\d+\s*\)\s*[*x]\s*\(?\s*-?\s*\d+/] },
  'neg-sq': {
    terms: join(powers, ['potencias de base negativa', 'potencias de numeros negativos', 'potencias de enteros'], ['powers of negative numbers', 'squaring negative numbers']),
    patterns: [/\(\s*-\s*\d+\s*\)\s*\^2/, /(?<![\d)\w])-\s*\d+\^2/],
  },
  'pow-basic': { terms: join(powers, ['exponente cero', 'potencias de exponente natural'], ['zero exponent', 'power of zero']), patterns: [/\b\d+\^\d+/] },
  'pow-product': {
    terms: join(powers, ['propiedades de las potencias', 'operaciones con potencias', 'producto de potencias', 'cociente de potencias', 'potencia de una potencia'], ['laws of exponents', 'laws of indices', 'index laws', 'rules of powers', 'exponent rules']),
    patterns: [/\d+\^\d+\s*[*x:]\s*\d+\^\d+/, /\(\s*\d+\^\d+\s*\)\s*\^\d+/],
  },
  'frac-add': { terms: join(fractions, ['suma de fracciones', 'sumar fracciones', 'sumas y restas de fracciones', 'suma y resta de fracciones'], ['adding fractions', 'add fractions', 'adding and subtracting fractions']), patterns: [/\d+\s*\/\s*\d+\s*\+\s*\d+\s*\/\s*\d+/] },
  'frac-sub': { terms: join(fractions, ['resta de fracciones', 'restar fracciones', 'sumas y restas de fracciones', 'suma y resta de fracciones'], ['subtracting fractions', 'subtract fractions', 'adding and subtracting fractions']), patterns: [/\d+\s*\/\s*\d+\s*-\s*\d+\s*\/\s*\d+/] },
  'frac-mult': { terms: join(fractions, ['multiplicacion de fracciones', 'multiplicar fracciones', 'producto de fracciones', 'multiplicacion y division de fracciones'], ['multiplying fractions', 'multiply fractions', 'multiplying and dividing fractions']), patterns: [/\d+\s*\/\s*\d+\s*[*x]\s*\d+\s*\/\s*\d+/] },
  'frac-div': { terms: join(fractions, ['division de fracciones', 'dividir fracciones', 'cociente de fracciones', 'multiplicacion y division de fracciones'], ['dividing fractions', 'divide fractions', 'multiplying and dividing fractions']), patterns: [/\d+\s*\/\s*\d+\s*:\s*\d+/] },
  'dec-mult': { terms: { es: ['decimales', 'numeros decimales', 'multiplicar decimales', 'operaciones con decimales'], en: ['decimals', 'multiplying decimals', 'decimal numbers'] }, patterns: [/\d+[.,]\d+\s*[*x]\s*\d+[.,]\d+/] },
  'percent-change': {
    terms: { es: ['%', 'porcentajes', 'porcentaje', 'tanto por ciento', 'aumentos y descuentos', 'aumentos y disminuciones porcentuales', 'descuentos', 'rebajas'], en: ['percentages', 'percentage', 'percent', 'discounts', 'percentage increase', 'percentage change'] },
    patterns: [/\d+\s*%/],
  },
  'linear-eq': { terms: join(equations, ['despejar la x'], ['solve for x']), patterns: [/\d*x\s*[+-]\s*\d+\s*=\s*-?\d+(?![\dx(])(?!\s*x)/] },
  'eq-brackets': { terms: join(equations, ['ecuaciones con parentesis'], ['equations with brackets', 'equations with parentheses']), patterns: [/\d+\s*\(\s*\d*x\s*[+-]\s*\d+\s*\)\s*=/] },
  'eq-both-sides': {
    terms: join(equations, ['x en los dos miembros', 'x en ambos miembros', 'incognita en los dos miembros'], ['unknown on both sides', 'x on both sides', 'variables on both sides']),
    patterns: [/\d*x\s*[+-]\s*\d+\s*=\s*\d*x/],
  },
  'area-units': { terms: join(conversions, ['unidades de superficie', 'unidades de area'], ['units of area', 'area units']), patterns: [/\b(?:km|dm|cm|mm|m)\^?2\b/] },
  'volume-units': {
    terms: join(conversions, ['unidades de volumen', 'unidades de capacidad', 'volumen y capacidad'], ['units of volume', 'volume units', 'units of capacity']),
    patterns: [/(?<!\/)\b(?:km|dm|cm|mm|m)\^?3\b/, /\b\d+\s*(?:litros?|ml|l)\b/],
  },
  'speed-units': { terms: join(conversions, ['unidades de velocidad', 'km/h', 'm/s'], ['units of speed', 'km/h', 'm/s']), patterns: [/\bkm\/h\b/, /\bm\/s\b/] },
  'time-units': { terms: join(conversions, ['unidades de tiempo', 'horas y minutos', 'horas a minutos', 'minutos a horas'], ['units of time', 'hours and minutes', 'hours to minutes']), patterns: [/\d+[.,]\d+\s*h\b/] },
  density: { terms: { es: ['densidad', 'masa y volumen', 'propiedades de la materia'], en: ['density', 'mass and volume', 'properties of matter'] }, patterns: [/\bk?g\/(?:cm|m|dm)\^?3\b/, /\bg\/ml\b/] },
  'eng-irregular-past': { terms: join(pastSimple, ['verbos irregulares', 'irregular verbs', 'lista de verbos'], ['irregular verbs']), patterns: [] },
  'eng-doubling': { terms: join(pastSimple, ['verbos regulares', 'regular verbs'], ['regular verbs', 'spelling of the past']), patterns: [] },
  'eng-y-past': { terms: join(pastSimple, ['verbos regulares', 'regular verbs'], ['regular verbs', 'spelling of the past']), patterns: [] },
  'eng-plural': { terms: { es: ['plurales', 'plural', 'plurals'], en: ['plurals', 'plural nouns', 'plural'] }, patterns: [] },
  'eng-third-person': { terms: { es: ['present simple', 'presente simple', 'tercera persona', 'third person'], en: ['present simple', 'simple present', 'third person'] }, patterns: [] },
  'eng-comparative': { terms: { es: ['comparativos', 'comparativo', 'comparatives'], en: ['comparatives', 'comparative adjectives', 'comparative'] }, patterns: [] },

  // ---------- upper secondary ----------
  'exp-negative': {
    terms: {
      es: ['potencias', 'exponente negativo', 'exponentes negativos', 'exponente fraccionario', 'exponentes fraccionarios', 'potencias de exponente negativo', 'potencias de exponente fraccionario', 'potencias de exponente racional'],
      en: ['powers', 'exponents', 'indices', 'negative exponents', 'fractional exponents', 'negative indices', 'fractional indices'],
    },
    patterns: [/\d\)?⁻\^\d/, /\^\(1\/\d+\)/],
  },
  'log-basic': { terms: { es: ['logaritmos', 'logaritmo', 'propiedades de los logaritmos'], en: ['logarithms', 'logarithm', 'logs', 'laws of logarithms'] }, patterns: [/\blog\s*[₀-₉(\d]/] },
  'binomial-square': {
    terms: { es: ['cuadrado de un binomio', 'cuadrado de una suma', 'cuadrado de una diferencia', 'identidades notables', 'productos notables'], en: ['square of a binomial', 'squaring a binomial', 'perfect squares', 'expanding brackets', 'special products'] },
    patterns: [/\(\s*\d*x\s*[+-]\s*\d+\s*\)\s*\^2/],
  },
  'sci-notation': { terms: { es: ['notacion cientifica', 'potencias de 10', 'potencias de base 10'], en: ['scientific notation', 'standard form'] }, patterns: [/\d\s*[*x]\s*10\s*(?:\^|⁻)/] },
  'derivative-power': { terms: { es: ['derivadas', 'derivada', 'derivar', 'reglas de derivacion', 'derivada de una potencia', 'derivadas de polinomios', 'derivada de un polinomio', 'derivadas de funciones polinomicas'], en: ['derivatives', 'derivative', 'differentiation', 'power rule', 'derivatives of polynomials', 'differentiating polynomials'] }, patterns: [/f\s*[′']\s*\(/] },
  'mole-calc': { terms: { es: ['moles', 'mol', 'el mol', 'masa molar', 'cantidad de sustancia'], en: ['moles', 'mole', 'molar mass', 'amount of substance'] }, patterns: [/\bg\/mol\b/] },
  'eng-second-conditional': { terms: { es: ['second conditional', 'segundo condicional', 'conditionals', 'condicionales'], en: ['second conditional', 'conditionals'] }, patterns: [] },
  'eng-verb-patterns': {
    terms: { es: ['gerundio o infinitivo', 'gerundios e infinitivos', 'gerund or infinitive', 'gerunds and infinitives', 'verb patterns'], en: ['gerund or infinitive', 'gerunds and infinitives', 'infinitive or gerund', 'verb patterns'] },
    patterns: [],
  },
};

/**
 * Topics of these school years that Errata does not have. Knowing their names is what lets it
 * say "these three I can't help with yet" instead of keeping quiet about them.
 */
export interface Uncovered {
  name: { es: string; en: string };
  terms: string[];
}

export const UNCOVERED: Uncovered[] = [
  { name: { es: 'Teorema de Pitágoras', en: 'Pythagoras’ theorem' }, terms: ['pitagoras', 'pythagoras', 'pythagorean'] },
  { name: { es: 'Probabilidad', en: 'Probability' }, terms: ['probabilidad', 'probability'] },
  { name: { es: 'Estadística', en: 'Statistics' }, terms: ['estadistica', 'statistics', 'media aritmetica', 'mediana', 'graficos estadisticos', 'mean and median', 'tablas de frecuencias'] },
  { name: { es: 'Polinomios', en: 'Polynomials' }, terms: ['polinomios', 'monomios', 'polynomials', 'factor comun', 'expresiones algebraicas', 'algebraic expressions', 'factorising'] },
  { name: { es: 'Sistemas de ecuaciones', en: 'Simultaneous equations' }, terms: ['sistemas de ecuaciones', 'sistemas', 'simultaneous equations', 'systems of equations'] },
  { name: { es: 'Ecuaciones de segundo grado', en: 'Quadratic equations' }, terms: ['ecuaciones de segundo grado', 'segundo grado', 'quadratic equations', 'quadratics'] },
  { name: { es: 'Inecuaciones', en: 'Inequalities' }, terms: ['inecuaciones', 'inequalities'] },
  { name: { es: 'Proporcionalidad', en: 'Ratio and proportion' }, terms: ['proporcionalidad', 'regla de tres', 'razones y proporciones', 'proportion', 'ratios', 'ratio'] },
  { name: { es: 'Funciones y gráficas', en: 'Functions and graphs' }, terms: ['funciones', 'funcion lineal', 'graficas', 'functions', 'graphs', 'rectas'] },
  { name: { es: 'Geometría', en: 'Geometry' }, terms: ['geometria', 'geometry', 'triangulos', 'circunferencia', 'circulo', 'angulos', 'angles', 'poligonos', 'cuerpos geometricos', 'triangles', 'circles'] },
  { name: { es: 'Raíces', en: 'Roots' }, terms: ['raices', 'raiz cuadrada', 'radicales', 'square roots', 'roots', 'surds'] },
  { name: { es: 'Divisibilidad', en: 'Factors and multiples' }, terms: ['divisibilidad', 'minimo comun multiplo', 'maximo comun divisor', 'mcm', 'mcd', 'numeros primos', 'prime numbers', 'factors and multiples', 'lcm', 'hcf'] },
  { name: { es: 'Sucesiones', en: 'Sequences' }, terms: ['sucesiones', 'progresiones', 'sequences'] },
  { name: { es: 'Semejanza y teorema de Tales', en: 'Similarity' }, terms: ['semejanza', 'teorema de tales', 'similarity', 'similar triangles'] },
  { name: { es: 'Trigonometría', en: 'Trigonometry' }, terms: ['trigonometria', 'trigonometry'] },
  { name: { es: 'Fuerzas', en: 'Forces' }, terms: ['fuerzas', 'leyes de newton', 'forces', 'newton’s laws', 'newtons laws'] },
  { name: { es: 'Energía', en: 'Energy' }, terms: ['energia', 'energy', 'trabajo y potencia', 'work and power'] },
  { name: { es: 'Movimiento', en: 'Motion' }, terms: ['movimiento', 'mru', 'mrua', 'cinematica', 'aceleracion', 'kinematics', 'acceleration', 'motion'] },
  { name: { es: 'Presión', en: 'Pressure' }, terms: ['presion', 'pressure'] },
  { name: { es: 'Electricidad', en: 'Electricity' }, terms: ['electricidad', 'circuitos', 'ley de ohm', 'electricity', 'circuits'] },
  { name: { es: 'El átomo y la tabla periódica', en: 'Atoms and the periodic table' }, terms: ['atomo', 'atomos', 'tabla periodica', 'modelos atomicos', 'atoms', 'periodic table', 'atomic structure'] },
  { name: { es: 'Mezclas y disoluciones', en: 'Mixtures and solutions' }, terms: ['mezclas', 'disoluciones', 'concentracion', 'mixtures', 'solutions'] },
  { name: { es: 'Estados de la materia', en: 'States of matter' }, terms: ['estados de la materia', 'cambios de estado', 'teoria cinetica', 'states of matter', 'changes of state'] },
  { name: { es: 'Formulación', en: 'Chemical formulae' }, terms: ['formulacion', 'nomenclatura', 'formulas quimicas', 'chemical formulae'] },
  { name: { es: 'Reacciones químicas', en: 'Chemical reactions' }, terms: ['reacciones quimicas', 'chemical reactions', 'ajustar reacciones', 'balancing equations'] },
  { name: { es: 'Calor y temperatura', en: 'Heat and temperature' }, terms: ['calor', 'temperatura', 'heat', 'temperature'] },
  { name: { es: 'Método científico', en: 'The scientific method' }, terms: ['metodo cientifico', 'scientific method'] },
  { name: { es: 'Present continuous', en: 'Present continuous' }, terms: ['present continuous', 'presente continuo'] },
  { name: { es: 'Past continuous', en: 'Past continuous' }, terms: ['past continuous', 'pasado continuo'] },
  { name: { es: 'Present perfect', en: 'Present perfect' }, terms: ['present perfect'] },
  { name: { es: 'Futuro (will, going to)', en: 'Future (will, going to)' }, terms: ['going to', 'future tenses', 'futuro', 'future simple'] },
  { name: { es: 'Verbos modales', en: 'Modal verbs' }, terms: ['modal verbs', 'modals', 'modales', 'verbos modales'] },
  { name: { es: 'Condicionales', en: 'Conditionals' }, terms: ['first conditional', 'third conditional', 'zero conditional', 'primer condicional', 'tercer condicional'] },
  { name: { es: 'Superlativos', en: 'Superlatives' }, terms: ['superlatives', 'superlativos', 'superlative'] },
  { name: { es: 'Vocabulario', en: 'Vocabulary' }, terms: ['vocabulary', 'vocabulario'] },
  { name: { es: 'Preposiciones', en: 'Prepositions' }, terms: ['prepositions', 'preposiciones'] },
  { name: { es: 'Voz pasiva', en: 'The passive' }, terms: ['passive', 'pasiva'] },
  { name: { es: 'Estilo indirecto', en: 'Reported speech' }, terms: ['reported speech', 'estilo indirecto', 'indirect speech'] },
  { name: { es: 'Oraciones de relativo', en: 'Relative clauses' }, terms: ['relative clauses', 'oraciones de relativo', 'relativos'] },
  { name: { es: 'Límites', en: 'Limits' }, terms: ['limites', 'limits', 'continuidad'] },
  { name: { es: 'Integrales', en: 'Integrals' }, terms: ['integrales', 'integrals', 'integration'] },
  { name: { es: 'Regla de la cadena y derivada del producto', en: 'Chain and product rules' }, terms: ['regla de la cadena', 'chain rule', 'product rule', 'derivada del producto', 'derivada del cociente'] },
  { name: { es: 'Matrices y determinantes', en: 'Matrices' }, terms: ['matrices', 'determinantes', 'determinants'] },
  { name: { es: 'Vectores', en: 'Vectors' }, terms: ['vectores', 'vectors'] },
  { name: { es: 'Estequiometría', en: 'Stoichiometry' }, terms: ['estequiometria', 'stoichiometry'] },
  { name: { es: 'Contables e incontables', en: 'Countable and uncountable' }, terms: ['countable', 'uncountable', 'contables', 'incontables', 'some and any'] },
  { name: { es: 'Redacción y comprensión', en: 'Writing and reading' }, terms: ['writing', 'reading', 'listening', 'redaccion', 'comprension lectora'] },
];
