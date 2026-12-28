"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { PAGE_ICON } from "./board/icons";

const PAGES = [
  { href: "/", name: "Job" },
  { href: "/subjects", name: "Subjects" },
  { href: "/network", name: "Network" },
  { href: "/attacks", name: "Attack lab" },
  { href: "/activity", name: "Activity" },
];

function Links({ className, onPick }: { className: string; onPick?: () => void }) {
  // A page inside Subjects still belongs to Subjects.
  const path = usePathname();
  const here = path.startsWith("/subjects") ? "/subjects" : path;
  return PAGES.map(({ href, name }) => (
    <li key={href}>
      <Link
        href={href}
        onClick={onPick}
        aria-current={here === href ? "page" : undefined}
        className={`flex min-h-11 items-center gap-2 ${className} ${here === href ? "font-bold underline decoration-2 underline-offset-8" : "text-action"}`}
      >
        {PAGE_ICON[href]}
        {name}
      </Link>
    </li>
  ));
}

export function WideNav() {
  return (
    <nav aria-label="Pages" className="hidden md:block">
      <ul className="flex gap-7">
        <Links className="" />
      </ul>
    </nav>
  );
}

export function PhoneNav() {
  const [open, setOpen] = useState(false);
  return (
    <nav
      aria-label="Pages"
      className="md:hidden"
      onKeyDown={(event) => {
        if (event.key !== "Escape" || !open) return;
        setOpen(false);
        event.currentTarget.querySelector("button")?.focus();
      }}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="phone-pages"
        onClick={() => setOpen(!open)}
        className="min-h-11 rounded border border-[#7C8AA5] px-4 font-bold"
      >
        {open ? "Close menu" : "Menu"}
      </button>
      <ul
        id="phone-pages"
        hidden={!open}
        className="absolute inset-x-0 top-[68px] z-30 border-b border-ink bg-white px-4 py-2"
      >
        <Links className="border-b border-line" onPick={() => setOpen(false)} />
      </ul>
    </nav>
  );
}
