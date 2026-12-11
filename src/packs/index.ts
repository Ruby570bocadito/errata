import type { Family, Rule } from '../engine/types';
import { upperMathsFamilies } from './upper-maths';
import { upperMixedFamilies } from './upper-mixed';
import { englishFamilies } from './english';
import { moreEnglishFamilies } from './english-more';
import { mathFamilies } from './math';
import { algebraFamilies } from './math-algebra';
import { fractionFamilies } from './math-fractions';
import { primaryArithmeticFamilies } from './primary-arithmetic';
import { primaryNumberFamilies } from './primary-numbers';
import { scienceFamilies } from './science';
import { moreScienceFamilies } from './science-more';

export const families: Family[] = [
  ...primaryArithmeticFamilies,
  ...primaryNumberFamilies,
  ...mathFamilies,
  ...fractionFamilies,
  ...algebraFamilies,
  ...scienceFamilies,
  ...moreScienceFamilies,
  ...englishFamilies,
  ...moreEnglishFamilies,
  ...upperMathsFamilies,
  ...upperMixedFamilies,
];

export function familyById(id: string): Family {
  const family = families.find((f) => f.id === id);
  if (!family) throw new Error(`unknown family ${id}`);
  return family;
}

export function ruleById(id: string): Rule | undefined {
  for (const family of families) {
    const rule = family.rules.find((r) => r.id === id);
    if (rule) return rule;
  }
  return undefined;
}
