import { localDay, planExam, type ExamPlan } from '../engine/examPlan';
import { t } from '../i18n/ui';
import type { Progress } from './storage';

// The two things the home screen needs to know about an exam. They live apart from the exam
// screen so that the screen itself, with its lists of topic words, is only fetched when opened.

/** The plan of the exam being prepared, if there is one. */
export function examPlanOf(progress: Progress): ExamPlan | null {
  if (!progress.exam) return null;
  return planExam(progress.exam, (skill) => progress.skills[skill], localDay());
}

/** "It's tomorrow", "3 days to go"… */
export function leftText(daysLeft: number): string {
  return daysLeft > 1 ? t('exam.left.days', daysLeft) : daysLeft === 1 ? t('exam.left.tomorrow') : daysLeft === 0 ? t('exam.left.today') : t('exam.left.after');
}
