// CONTACT_FROM_EMAIL may hold a bare address ("contact@lessonscriptor.com") or a
// full sender ("LessonScriptor <contact@lessonscriptor.com>"). Wrapping the full form
// again produces "LessonScriptor <LessonScriptor <...>>", which Resend rejects (422).
export function formatFrom(raw: string, name = 'LessonScriptor'): string {
  const value = raw.trim();
  return value.includes('<') ? value : `${name} <${value}>`;
}
