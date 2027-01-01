declare module 'virtual:decks' {
  const decks: { id: string; path: string; title: string }[];
  export default decks;
}

/** The Sanitizer API's safe parser, which TypeScript's DOM types do not have yet. */
interface DocumentConstructor {
  parseHTML?(html: string, options?: { sanitizer?: Sanitizer }): Document;
}
