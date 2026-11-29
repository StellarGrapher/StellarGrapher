"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/explorer", label: "Home" },
  { href: "/stats",    label: "Stats" },
  { href: "/xdr",      label: "XDR" },
  { href: "/docs",     label: "API" },
] as const;

export default function NavLinks() {
  const pathname = usePathname();

  return (
    <div className="flex gap-5 text-sm text-prism-muted">
      {LINKS.map(({ href, label }) => {
        const active = pathname === href || pathname.startsWith(href + "/");
        return (
          <Link
            key={href}
            href={href}
            aria-current={active ? "page" : undefined}
            className={
              active
                ? "text-prism-strong font-medium underline decoration-prism-accent decoration-2 underline-offset-8"
                : "hover:text-prism-strong transition"
            }
          >
            {label}
          </Link>
        );
      })}
      <a
        href="https://github.com/prism-explorer/prism"
        target="_blank"
        rel="noopener noreferrer"
        className="hover:text-prism-strong transition"
      >
        GitHub
      </a>
    </div>
  );
}
