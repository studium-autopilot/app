/**
 * Who wrote a work, from its citation, for Modulinfo's closed Literatur row: the names before the year ("Fahrmeir, Künstler,
 * Pigeot, Tutz (2023): Statistik") or before the title ("Wöhe, Döring, Brösel: Einführung in die Allgemeine
 * Betriebswirtschaftslehre"). Without a year the whole citation stood there, B110's two works in 230 characters (review 13.11.).
 */
export function authorsOf(citation: string): string {
  return citation.split(/ \(|: /)[0]?.trim() || citation;
}
