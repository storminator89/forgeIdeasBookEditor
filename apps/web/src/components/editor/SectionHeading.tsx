import type { ReactNode } from "react";
export default function SectionHeading({
  title,
  subtitle,
  edition,
  children,
}: {
  title: string;
  subtitle: string;
  edition: number;
  children: ReactNode;
}) {
  return (
    <header className="section-heading" data-edition={edition}>
      <div>
        <h2>{title}</h2>
        <p>{subtitle}</p>
      </div>
      <div className="section-tools">{children}</div>
    </header>
  );
}
