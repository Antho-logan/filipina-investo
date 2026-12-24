"use client";

import { CirclePlus, FileText, House, MessageCircleQuestion, Telescope } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/home", label: "Home", Icon: House, also: "/investments" },
  { href: "/investments/new", label: "Add", Icon: CirclePlus, also: "/investments/new" },
  { href: "/papers", label: "Papers", Icon: FileText, also: "/papers" },
  { href: "/future", label: "Future", Icon: Telescope, also: "/future" },
  { href: "/ask", label: "Ask", Icon: MessageCircleQuestion, also: "/ask" },
];

export function Nav() {
  const path = usePathname();
  const adding = path === "/investments/new";
  const isHere = (href: string, also: string) => (adding ? href === path : path.startsWith(href) || path.startsWith(also));
  return (
    <nav className="nav" aria-label="Main">
      {LINKS.map(({ href, label, Icon, also }) => (
        <Link key={href} href={href} aria-current={isHere(href, also) ? "page" : undefined}>
          <Icon size={19} strokeWidth={2.4} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
