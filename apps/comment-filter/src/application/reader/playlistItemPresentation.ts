export function getPlaylistItemAuthorText(author: string): string | null {
  const name = author.trim();
  return name ? `작성자 · ${name}` : null;
}
