// Sorts the files the owner drops into "Add a video from Claude": the film, the version without music, the thumbnail
// and delivery.json, by their names. Safe in the browser, and tested in studio.test.ts.

type Named = { name: string; size: number };
export type SortedFiles<T extends Named> = { video?: T; clean?: T; poster?: T; delivery?: T; tooBig: T[]; ignored: T[] };

const isClean = (name: string) => /no[ _-]?music|without[ _-]?music|clean|nomusic/i.test(name);

/** The film to use: named "final" first, then the biggest (the original quality) that is still under the limit. */
function bestFit<T extends Named>(files: T[], limit: number) {
  return files.filter((file) => file.size <= limit).sort((a, b) => Number(/final/i.test(b.name)) - Number(/final/i.test(a.name)) || b.size - a.size)[0];
}

export function sortClaudeFiles<T extends Named>(files: T[], limit: number): SortedFiles<T> {
  const ext = (file: T) => file.name.toLowerCase().split(".").pop() ?? "";
  const films = files.filter((file) => ["mp4", "mov", "m4v"].includes(ext(file)));
  const jsons = files.filter((file) => ext(file) === "json");
  const pictures = files.filter((file) => ["jpg", "jpeg", "png"].includes(ext(file)));
  const video = bestFit(films.filter((file) => !isClean(file.name)), limit);
  const clean = bestFit(films.filter((file) => isClean(file.name)), limit);
  const delivery = jsons.find((file) => /delivery/i.test(file.name)) ?? jsons[0];
  // Claude's thumbnail (older chats call it poster.jpg); contact sheets and frames are not thumbnails.
  const poster = pictures.find((file) => /thumb|cover/i.test(file.name)) ?? pictures.find((file) => /poster/i.test(file.name)) ?? pictures.find((file) => !/watch|sheet|frame|board/i.test(file.name));
  const used = new Set([video, clean, delivery, poster].filter(Boolean));
  const fitsPoster = poster && poster.size <= limit ? poster : undefined;
  // A film over the limit only matters when no smaller copy of the same kind was found.
  const tooBig = films.filter((file) => file.size > limit && (isClean(file.name) ? !clean : !video));
  const ignored = files.filter((file) => !used.has(file) && !tooBig.includes(file) && !(file.size > limit && films.includes(file)));
  return { video, clean, poster: fitsPoster, delivery, tooBig, ignored };
}
