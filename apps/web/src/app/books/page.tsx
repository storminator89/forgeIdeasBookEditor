"use client";
import ProjectBackup from "@/components/ProjectBackup";

import Muse from "@/components/Muse";
import SampleBook from "@/components/SampleBook";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import type { Route } from "next";
import { useRouter, useSearchParams } from "next/navigation";
import {
  ArrowDownWideNarrow,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  Download,
  Heart,
  LayoutGrid,
  List,
  Loader2,
  MoreHorizontal,
  PenLine,
  Plus,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { BookCover } from "@/components/book-cover";
import LibrarySpotlight from "@/components/LibrarySpotlight";
import { useI18n } from "@/components/locale-provider";
import {
  chapterToResume,
  collectBooks,
  coverEdition,
  genres,
  projectWords,
  readVisit,
  type LibraryBook as Book,
  type Shelf,
  type SortOrder,
  type Visits,
} from "@/lib/library";

const favoriteKey = "forge-library-favorites";

function readFavorites(): Set<string> {
  try {
    const ids: unknown = JSON.parse(localStorage.getItem(favoriteKey) || "[]");
    if (Array.isArray(ids))
      return new Set(ids.filter((id) => typeof id === "string"));
  } catch {
    // The library stays usable when local storage is unavailable.
  }
  return new Set();
}

export default function BooksPage() {
  const filter = useSearchParams().get("shelf");
  const shelf: Shelf =
    filter === "favorites" || filter === "recent" ? filter : "all";
  return <Collection key={shelf} shelf={shelf} />;
}

function Collection({ shelf }: { shelf: Shelf }) {
  const { t, intlLocale } = useI18n();
  const router = useRouter();
  const [books, setBooks] = useState<Book[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [query, setQuery] = useState("");
  const inputRef = useRef<HTMLInputElement>(null);
  const [genre, setGenre] = useState("");
  const [sort, setSort] = useState<SortOrder>(
    shelf === "recent" ? "opened" : "updated",
  );
  const [view, setView] = useState<"grid" | "list">("grid");
  const [deleteBook, setDeleteBook] = useState<Book | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [favorites, setFavorites] = useState<Set<string>>(new Set());
  const [visits, setVisits] = useState<Visits>(new Map());

  const loadBooks = useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    setLoadError(false);
    try {
      const response = await fetch("/api/books", { signal });
      if (!response.ok) throw new Error("Unable to load books");
      const data: Book[] = await response.json();
      if (!signal?.aborted) setBooks(data);
    } catch {
      if (!signal?.aborted) setLoadError(true);
    } finally {
      if (!signal?.aborted) setIsLoading(false);
    }
  }, []);
  useEffect(() => {
    const controller = new AbortController();
    void loadBooks(controller.signal);
    try {
      if (localStorage.getItem("forge-library-view") === "list")
        setView("list");
    } catch {
      /* Use the default layout. */
    }
    return () => controller.abort();
  }, [loadBooks]);

  useEffect(() => {
    function refresh() {
      const recent: Visits = new Map();
      for (const book of books) {
        const visit = readVisit(book.id);
        if (visit && book.chapters.some((chapter) => chapter.id === visit.id))
          recent.set(book.id, visit);
      }
      setVisits(recent);
      setFavorites(readFavorites());
    }
    refresh();
    window.addEventListener("storage", refresh);
    return () => window.removeEventListener("storage", refresh);
  }, [books]);

  useEffect(() => {
    function shortcut(event: KeyboardEvent) {
      if (
        !deleteBook &&
        (event.metaKey || event.ctrlKey) &&
        event.key.toLowerCase() === "k"
      ) {
        event.preventDefault();
        inputRef.current?.focus();
        inputRef.current?.select();
      }
    }
    window.addEventListener("keydown", shortcut);
    return () => window.removeEventListener("keydown", shortcut);
  }, [deleteBook]);

  const changeView = (value: "grid" | "list") => {
    setView(value);
    try {
      localStorage.setItem("forge-library-view", value);
    } catch {
      /* Session only. */
    }
  };
  const toggleFavorite = (id: string) => {
    const next = new Set(favorites);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setFavorites(next);
    try {
      localStorage.setItem(favoriteKey, JSON.stringify([...next]));
    } catch {
      toast.info(
        t({
          de: "Favoriten können hier nur vorübergehend gespeichert werden.",
          en: "Favorites are temporary on this device.",
        }),
      );
    }
  };

  const genreOptions = useMemo(
    () =>
      [
        ...new Set(
          books
            .map((book) => book.genre?.trim())
            .filter((value): value is string => !!value),
        ),
      ].sort((a, b) => a.localeCompare(b, intlLocale)),
    [books, intlLocale],
  );
  const filtered = useMemo(
    () =>
      collectBooks(books, {
        locale: intlLocale,
        query,
        genre,
        shelf,
        sort,
        favorites,
        visits,
      }),
    [books, intlLocale, query, genre, shelf, sort, favorites, visits],
  );
  const latest = books.reduce<Book | undefined>((best, book) => {
    const time = visits.get(book.id)?.openedAt ?? 0;
    return !best || time > (visits.get(best.id)?.openedAt ?? 0) ? book : best;
  }, undefined);
  const hasFilters = !!(query.trim() || genre);
  const empty = !isLoading && !loadError && !books.length && shelf === "all";
  const shelfTitle =
    shelf === "favorites"
      ? t({ de: "Favoriten", en: "Favorites" })
      : shelf === "recent"
        ? t({ de: "Zuletzt geöffnet", en: "Recently opened" })
        : t({ de: "Meine Bücher", en: "My books" });
  const sortOptions: { value: SortOrder; label: string }[] = [
    {
      value: "updated",
      label: t({ de: "Zuletzt bearbeitet", en: "Last modified" }),
    },
    { value: "newest", label: t({ de: "Neueste zuerst", en: "Newest first" }) },
    { value: "title", label: t({ de: "Titel A–Z", en: "Title A–Z" }) },
    ...(shelf === "recent"
      ? [{ value: "opened" as const, label: shelfTitle }]
      : []),
  ];
  const handleDelete = async () => {
    if (!deleteBook) return;
    setIsDeleting(true);
    try {
      const response = await fetch(`/api/books/${deleteBook.id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Delete failed");
      setBooks((previous) =>
        previous.filter((book) => book.id !== deleteBook.id),
      );
      if (favorites.has(deleteBook.id)) toggleFavorite(deleteBook.id);
      if (
        genre &&
        !books.some(
          (book) => book.id !== deleteBook.id && book.genre?.trim() === genre,
        )
      )
        setGenre("");
      setDeleteBook(null);
      toast.success(
        t({ de: "Buchprojekt gelöscht", en: "Book project deleted" }),
      );
    } catch {
      toast.error(
        t({
          de: "Das Buch konnte nicht gelöscht werden. Bitte versuche es erneut.",
          en: "The book could not be deleted. Please try again.",
        }),
      );
    } finally {
      setIsDeleting(false);
    }
  };

  const brainstorm = (
    <Muse
      area="library"
      onIdea={(answer) => {
        try {
          sessionStorage.setItem("forge-wizard-idea", answer);
          router.push("/books/new?mode=idea" as Route);
        } catch {
          toast.error(
            t({ de: "Bitte kopiere die Idee manuell.", en: "Copy the idea manually." }),
          );
        }
      }}
    />
  );
  return (
    <main className="library-page">
      {shelf === "all" && !isLoading && !loadError && (
        <LibrarySpotlight
          muse={brainstorm}
          book={latest}
          visit={latest && visits.get(latest.id)}
        />
      )}
      {empty ? (
        <section className="starter-grid" aria-labelledby="genres-title">
          <header className="starter-heading">
            <h2 id="genres-title">
              {t({ de: "Mit einem Genre starten", en: "Start with a genre" })}
            </h2>
            <SampleBook />
          </header>
          <div>
            {genres.map((item, index) => (
              <Link
                key={item.de}
                href={`/books/new?template=${index}` as Route}
                className="starter"
                data-edition={index}
              >
                <span>{t(item)}</span>
                <ArrowUpRight size={19} />
              </Link>
            ))}
          </div>
        </section>
      ) : (
        <section className="collection" aria-labelledby="collection-heading">
          <div className="collection-heading">
            <h2 id="collection-heading">
              {shelfTitle}
              {!isLoading && !loadError && <span>{filtered.length}</span>}
            </h2>
            {shelf !== "all" && brainstorm}
            <Link href="/books/new" className={buttonVariants()}>
              <Plus size={18} /> {t({ de: "Neues Buch", en: "New book" })}
            </Link>
          </div>
          <div className="collection-toolbar">
            <div className="library-search">
              <Search size={17} />
              <input
                ref={inputRef}
                id="book-search"
                type="text"
                autoComplete="off"
                aria-label={t({
                  de: "Bibliothek durchsuchen",
                  en: "Search library",
                })}
                placeholder={t({
                  de: "Bücher durchsuchen …",
                  en: "Search books …",
                })}
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") setQuery("");
                }}
              />
              {query ? (
                <button
                  onClick={() => {
                    setQuery("");
                    inputRef.current?.focus();
                  }}
                  aria-label={t({ de: "Suche löschen", en: "Clear search" })}
                >
                  <X size={16} />
                </button>
              ) : (
                <kbd aria-hidden="true">⌘ / Ctrl K</kbd>
              )}
            </div>
            <div className="library-filter">
              <select
                aria-label={t({
                  de: "Nach Genre filtern",
                  en: "Filter by genre",
                })}
                value={genre}
                onChange={(event) => setGenre(event.target.value)}
              >
                <option value="">{t({ de: "Alle Genres", en: "All genres" })}</option>
                {genreOptions.map((option) => (
                  <option key={option}>{option}</option>
                ))}
              </select>
              <ChevronDown size={15} />
            </div>
            <div className="library-filter sort">
              <ArrowDownWideNarrow size={16} />
              <select
                aria-label={t({ de: "Sortieren nach", en: "Sort by" })}
                value={sort}
                onChange={(event) => setSort(event.target.value as SortOrder)}
              >
                {sortOptions.map((option) => (
                  <option value={option.value} key={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
              <ChevronDown size={15} />
            </div>
            <div
              className="view-switch"
              role="group"
              aria-label={t({ de: "Ansicht", en: "View" })}
            >
              <button
                onClick={() => changeView("grid")}
                aria-pressed={view === "grid"}
                aria-label={t({ de: "Kartenansicht", en: "Grid view" })}
              >
                <LayoutGrid size={17} />
              </button>
              <button
                onClick={() => changeView("list")}
                aria-pressed={view === "list"}
                aria-label={t({ de: "Listenansicht", en: "List view" })}
              >
                <List size={19} />
              </button>
            </div>
          </div>
          <div className="sr-only" role="status">
            {!isLoading &&
              !loadError &&
              t(
                filtered.length === 1
                  ? { de: "Ein Buchprojekt gefunden", en: "One book project found" }
                  : {
                      de: "{{count}} Buchprojekte gefunden",
                      en: "{{count}} book projects found",
                    },
                { count: filtered.length },
              )}
          </div>
          {isLoading ? (
            <div
              className="book-grid"
              aria-busy="true"
              aria-label={t({
                de: "Bibliothek wird geladen",
                en: "Loading library",
              })}
            >
              {[1, 2, 3, 4].map((key) => (
                <div className="book-skeleton" key={key} />
              ))}
            </div>
          ) : loadError ? (
            <div className="library-empty" role="alert">
              <BookOpen size={32} />
              <h3>
                {t({
                  de: "Deine Bibliothek ist gerade nicht erreichbar.",
                  en: "Your library is currently unavailable.",
                })}
              </h3>
              <Button onClick={() => void loadBooks()}>
                {t({ de: "Erneut versuchen", en: "Try again" })}
              </Button>
            </div>
          ) : filtered.length === 0 ? (
            <div className="library-empty">
              {hasFilters ? <Search size={28} /> : <BookOpen size={28} />}
              <h3>
                {hasFilters
                  ? t({ de: "Keine Treffer", en: "No matches" })
                  : shelf === "favorites"
                    ? t({
                        de: "Markiere Bücher mit dem Herz.",
                        en: "Tap the heart to save a book.",
                      })
                    : t({
                        de: "Hier erscheinen Bücher, sobald du ein Kapitel öffnest.",
                        en: "Open a chapter to see the book here.",
                      })}
              </h3>
              {hasFilters ? (
                <Button
                  variant="outline"
                  onClick={() => {
                    setQuery("");
                    setGenre("");
                  }}
                >
                  {t({ de: "Filter zurücksetzen", en: "Reset filters" })}
                </Button>
              ) : (
                <Link href="/books" className={buttonVariants({ variant: "outline" })}>
                  {t({ de: "Zur Bibliothek", en: "Back to library" })}
                </Link>
              )}
            </div>
          ) : (
            <div className={view === "grid" ? "book-grid" : "book-list"}>
              {filtered.map((book) => (
                <BookEntry
                  key={book.id}
                  book={book}
                  favorite={favorites.has(book.id)}
                  lastId={visits.get(book.id)?.id}
                  onFavorite={() => toggleFavorite(book.id)}
                  onDelete={() => setDeleteBook(book)}
                />
              ))}
            </div>
          )}
        </section>
      )}
      <Dialog
        open={Boolean(deleteBook)}
        onOpenChange={(open) => {
          if (!open && !isDeleting) setDeleteBook(null);
        }}
      >
        <DialogContent showCloseButton={!isDeleting}>
          <DialogHeader>
            <DialogTitle>
              {t({ de: "Buchprojekt löschen?", en: "Delete book project?" })}
            </DialogTitle>
            <DialogDescription>
              {t(
                {
                  de: "„{{title}}“ wird mit allen Kapiteln, Figuren, Weltelementen und dem gesamten Git-Verlauf unwiderruflich gelöscht.",
                  en: "“{{title}}”, all chapters, characters, world elements and the entire Git history will be permanently deleted.",
                },
                { title: deleteBook?.title || "" },
              )}
            </DialogDescription>
          </DialogHeader>
          {deleteBook && !isDeleting && <ProjectBackup bookId={deleteBook.id} />}
          {deleteBook && !isDeleting && (
            <a
              className={buttonVariants({ variant: "outline" })}
              href={`/api/books/${deleteBook.id}/history?export=bundle`}
              download
            >
              <Download />
              {t({
                de: "Git-Verlauf mit Notizen sichern",
                en: "Save Git history including notes",
              })}
            </a>
          )}
          <DialogFooter>
            <Button variant="outline" disabled={isDeleting} onClick={() => setDeleteBook(null)}>
              {t({ de: "Behalten", en: "Keep book" })}
            </Button>
            <Button
              variant="destructive"
              disabled={isDeleting}
              onClick={() => void handleDelete()}
            >
              {isDeleting ? <Loader2 className="animate-spin" /> : <Trash2 />}
              {t({ de: "Endgültig löschen", en: "Permanently delete" })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </main>
  );
}

function BookEntry({
  book,
  lastId,
  favorite,
  onFavorite,
  onDelete,
}: {
  book: Book;
  lastId?: string;
  favorite: boolean;
  onFavorite: () => void;
  onDelete: () => void;
}) {
  const { t, intlLocale } = useI18n();
  const chapter = chapterToResume(book.chapters, lastId);
  const title = book.title;
  const count = book._count.chapters;
  const words = projectWords(book);
  const complete =
    count && book.chapters.every((item) => item.status === "completed");
  const status = complete
    ? t({ de: "Fertig", en: "Complete" })
    : words || book.chapters.some((item) => item.status !== "draft")
      ? t({ de: "In Arbeit", en: "In progress" })
      : t({ de: "Entwurf", en: "Draft" });
  return (
    <article className="library-book">
      <Link
        className="book-open-link"
        href={`/books/${book.id}` as Route}
      >
        <div className="book-art-stage" data-edition={coverEdition(title, book.genre)}>
          <BookCover title={title} genre={book.genre} coverUrl={book.coverUrl} decorative />
        </div>
        <div className="book-details">
          <div className="book-genre">
            {book.genre?.trim() || t({ de: "Manuskript", en: "Manuscript" })}
          </div>
          <h3 title={title}>{title}</h3>
          <div className="book-meta">
            <span>
              {count} {t({ de: "Kapitel", en: count === 1 ? "chapter" : "chapters" })}
            </span>
            <span>
              {words.toLocaleString(intlLocale)}{" "}
              {t({
                de: words === 1 ? "Wort" : "Wörter",
                en: words === 1 ? "word" : "words",
              })}
            </span>
          </div>
        </div>
        <div className="book-date">
          <span data-state={complete ? "done" : words ? "writing" : "draft"}>{status}</span>
          <time dateTime={book.updatedAt}>
            {new Date(book.updatedAt).toLocaleDateString(intlLocale, {
              day: "numeric",
              month: "short",
              year: "numeric",
            })}
          </time>
        </div>
      </Link>
      <button
        className="favorite-book"
        aria-pressed={favorite}
        onClick={onFavorite}
        aria-label={t({ de: "{{title}} als Favorit", en: "Favorite {{title}}" }, { title })}
        title={
          favorite
            ? t({ de: "Aus Favoriten entfernen", en: "Remove from favorites" })
            : t({ de: "Zu Favoriten", en: "Add to favorites" })
        }
      >
        <Heart size={17} fill={favorite ? "currentColor" : "none"} />
      </button>
      <DropdownMenu>
        <DropdownMenuTrigger
          className="book-menu"
          aria-label={t(
            { de: "Aktionen für {{title}}", en: "Actions for {{title}}" },
            { title },
          )}
        >
          <MoreHorizontal size={19} />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-56">
          {chapter && (
            <DropdownMenuItem
              render={<Link href={`/books/${book.id}/chapter/${chapter.id}` as Route} />}
            >
              <PenLine /> {t({ de: "Weiterschreiben", en: "Keep writing" })}
            </DropdownMenuItem>
          )}
          <DropdownMenuItem render={<Link href={`/books/${book.id}?tab=preview` as Route} />}>
            <BookOpen /> {t({ de: "Buchvorschau", en: "Book preview" })}
          </DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            <Trash2 /> {t({ de: "Buch löschen", en: "Delete book" })}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </article>
  );
}
