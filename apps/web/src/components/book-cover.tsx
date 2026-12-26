import { cn } from "@/lib/utils";
import { coverEdition } from "@/lib/library";

type Props = {
  title: string;
  genre?: string | null;
  coverUrl?: string | null;
  className?: string;
  decorative?: boolean;
};

export function BookCover({
  title,
  genre,
  coverUrl,
  className,
  decorative,
}: Props) {
  return (
    <div
      className={cn("studio-book-cover", className)}
      aria-hidden={decorative || undefined}
      data-edition={coverUrl ? undefined : coverEdition(title, genre)}
    >
      {coverUrl ? (
        <img
          src={coverUrl}
          alt={decorative ? "" : title}
          className="cover-image"
          loading="lazy"
        />
      ) : (
        <div className="cover-lettering">
          <span>{genre || "Forge Studio"}</span>
          <strong>{title}</strong>
          <i aria-hidden="true">✦</i>
        </div>
      )}
    </div>
  );
}
