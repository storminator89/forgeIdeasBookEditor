export type ChapterSummary = {
  id: string;
  title: string;
  status: string;
  orderIndex: number;
};

export type LibraryBook = {
  id: string;
  title: string;
  author: string | null;
  description: string | null;
  genre: string | null;
  updatedAt: string;
  createdAt: string;
  coverUrl: string | null;
  chapters: (ChapterSummary & { wordCount: number })[];
  _count: { chapters: number; characters: number };
};

export type SortOrder = "updated" | "newest" | "title" | "opened";
export type Shelf = "all" | "favorites" | "recent";
export type Visit = { id: string; openedAt: number };
export type Visits = Map<string, Visit>;

export function chapterToResume(chapters: ChapterSummary[], id?: string) {
  return (
    chapters.find((item) => item.id === id) ??
    chapters.find((item) => item.status === "in_progress") ??
    chapters.find((item) => item.status !== "completed") ??
    chapters[0]
  );
}

export function readVisit(bookId: string): Visit | undefined {
  try {
    const visit = JSON.parse(
      localStorage.getItem(`forge-last-chapter:${bookId}`) || "null",
    );
    if (typeof visit?.id === "string" && Number.isFinite(visit.openedAt))
      return visit;
  } catch {
    // Invalid or disabled local storage must not block reading.
  }
}

export function projectWords(book: LibraryBook) {
  return book.chapters.reduce((sum, chapter) => sum + chapter.wordCount, 0);
}

export function collectBooks(
  books: LibraryBook[],
  {
    locale,
    query,
    genre,
    shelf,
    sort,
    favorites,
    visits,
  }: {
    locale: string;
    query: string;
    genre: string;
    shelf: Shelf;
    sort: SortOrder;
    favorites: Set<string>;
    visits: Visits;
  },
) {
  const search = query.trim().toLocaleLowerCase(locale);
  const titleOrder = new Intl.Collator(locale, {
    numeric: true,
    sensitivity: "base",
  });
  const timestamp = (book: LibraryBook) =>
    sort === "opened"
      ? visits.get(book.id)?.openedAt || 0
      : Date.parse(sort === "newest" ? book.createdAt : book.updatedAt);

  return books
    .filter((book) => {
      if (shelf === "favorites" && !favorites.has(book.id)) return false;
      if (shelf === "recent" && !visits.has(book.id)) return false;
      if (genre && book.genre?.trim() !== genre) return false;
      return (
        !search ||
        [book.title, book.genre, book.author, book.description].some((value) =>
          value?.toLocaleLowerCase(locale).includes(search),
        )
      );
    })
    .sort((a, b) => {
      const time = sort === "title" ? 0 : timestamp(b) - timestamp(a);
      return time || titleOrder.compare(a.title, b.title);
    });
}

export function coverEdition(title: string, genre?: string | null) {
  const tag = genre?.toLowerCase() || "";
  if (/fantasy|märchen|fairy/.test(tag)) return 5;
  if (/science|sci-fi|dystop|space/.test(tag)) return 2;
  if (/romance|liebe|lyrik|poetry/.test(tag)) return 4;
  if (/krimi|mystery|thriller|crime/.test(tag)) return 3;
  if (/histor|reise|travel/.test(tag)) return 1;
  if (/abenteuer|adventure|natur/.test(tag)) return 0;
  return (
    Array.from(title).reduce((sum, char) => sum + char.charCodeAt(0), 0) % 6
  );
}

export const genres = [
  { de: "Abenteuer", en: "Adventure" },
  { de: "Historischer Roman", en: "Historical fiction" },
  { de: "Science-Fiction", en: "Science fiction" },
  { de: "Krimi", en: "Crime" },
  { de: "Liebesroman", en: "Romance" },
  { de: "Fantasy", en: "Fantasy" },
];
