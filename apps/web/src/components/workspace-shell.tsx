"use client";

import type { ReactNode } from "react";
import { usePathname } from "next/navigation";

export default function WorkspaceShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const project = /^\/books\/(?!new(?:\/|$))[^/]+/.test(pathname);
  return (
    <div
      id="main-content"
      className={project ? "workspace-project" : "workspace-page"}
      tabIndex={-1}
    >
      {children}
    </div>
  );
}
