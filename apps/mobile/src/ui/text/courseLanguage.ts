/**
 * Formats Alma's teaching language (`CourseSeries.language`, central `sprache`) for display beside a course kind. German alone is
 * the university's default and stays quiet; English and any other language appear in brackets ("Vorlesung (englisch)"), matching
 * how non-German talks are marked.
 */
export function courseLanguageSuffix(language?: string): string | null {
  const clean = language?.trim();
  if (!clean || /^deutsch$/i.test(clean)) return null;
  return `(${clean.toLowerCase()})`;
}

/** Appends the teaching-language marker to a course kind or name where the language isn't German alone. */
export function withCourseLanguage(label: string, language?: string): string {
  const suffix = courseLanguageSuffix(language);
  return suffix ? `${label} ${suffix}` : label;
}
