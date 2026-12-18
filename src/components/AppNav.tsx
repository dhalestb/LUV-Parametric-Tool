"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useGlobalBoardMode } from "./BoardMode";

const LINKS = [
  { href: "/intro", label: "Intro" },
  { href: "/", label: "Slide" },
  { href: "/crops", label: "Crops" },
  { href: "/shapes", label: "Shapes" },
  { href: "/voids", label: "Voids" },
  { href: "/composition", label: "Composition" },
  { href: "/amphitheater", label: "Proto-Form Generation" },
  { href: "/composition-presentation", label: "Presentation" },
  { href: "/18x18", label: "18×18" },
  { href: "/evaluations", label: "Evaluations" },
  { href: "/hybrid-generation", label: "Hybrid Generation" },
  { href: "/site-development", label: "Site Development" },
  { href: "/experiment/site-polygon-morphogenesis", label: "Polygon-Driven Architecture" },
] as const;

export default function AppNav() {
  const pathname = usePathname();
  const board = useGlobalBoardMode();

  return (
    <nav aria-label="Application" className="app-nav flex flex-wrap items-center gap-1">
      {LINKS.map((link) => {
        const active =
          link.href === "/"
            ? pathname === "/"
            : (pathname === link.href || pathname.startsWith(`${link.href}/`));
        return (
          <Link
            key={link.href}
            href={board && link.href !== "/18x18" && link.href !== "/intro" ? `${link.href}?board=7407x2160` : link.href}
            className="rounded px-2.5 py-1 text-[11px] transition"
            style={{
              background: active ? "var(--accent)" : "transparent",
              color: active ? "var(--app-background)" : "var(--muted)",
              border: active ? "1px solid transparent" : "1px solid var(--line)",
              fontWeight: active ? 600 : 400,
            }}
          >
            {link.label}
          </Link>
        );
      })}
    </nav>
  );
}

