/**
 * Turns `**bold**` into <strong> for the handful of places prose needs
 * emphasis. Input comes only from src/data/site.ts — authored content, never
 * user input — so the result is safe to pass to set:html.
 */
export function emphasize(markdown: string): string {
  return markdown.replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>");
}
