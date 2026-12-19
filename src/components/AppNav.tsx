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
  { href: "/architectural-forms", label: "Architectural Forms" },
  { href: "/amphitheater", label: "Proto-Form Generation" },
  { href: "/lobby", label: "Lobby proof" },
  { href: "/composition-presentation", label: "Presentation" },
  { href: "/18x18", label: "18x18" },
  { href: "/evaluations", label: "Evaluations" },
  { href: "/hybrid-generation", label: "Hybrid Generation" },
  { href: "/interior-generator", label: "Interior Generator" },
  { href: "/lattice", label: "Lattice" },
  { href: "/site-development", label: "Site Development" },
  { href: "/experiment/site-polygon-morphogenesis", label: "Polygon-Driven Architecture" },
  { href: "/miami-workspace-review", label: "Miami Workspace Preview" },
  { href: "/part3", label: "Part 3" },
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
      {pathname !== "/18x18" && <button data-board-edit-control type="button" className="rounded border px-2.5 py-1 text-[11px]" style={{ borderColor: "var(--line)", color: "var(--muted)" }}
        onClick={() => {
          const url = new URL(window.location.href);
          if (board) { url.searchParams.delete("board"); url.searchParams.delete("capture"); }
          else url.searchParams.set("board", "7407x2160");
          window.history.replaceState(window.history.state, "", url);
          window.dispatchEvent(new PopStateEvent("popstate"));
        }}>
        {board ? "Exit board" : "Board mode"}
      </button>}
    </nav>
  );
}

