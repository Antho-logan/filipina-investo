"use client";

import { FileText, House, MessageCircleQuestion, Telescope } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";

const LINKS = [
  { href: "/home", label: "Home", Icon: House, also: "/investments" },
  { href: "/papers", label: "Papers", Icon: FileText, also: "/papers" },
  { href: "/future", label: "Future", Icon: Telescope, also: "/future" },
  { href: "/ask", label: "Ask", Icon: MessageCircleQuestion, also: "/ask" },
];

export function Nav() {
  const path = usePathname();
  return (
    <nav className="nav" aria-label="Main">
      {LINKS.map(({ href, label, Icon, also }) => (
        <Link key={href} href={href} aria-current={path.startsWith(href) || path.startsWith(also) ? "page" : undefined}>
          <Icon size={19} strokeWidth={2.4} aria-hidden="true" />
          {label}
        </Link>
      ))}
    </nav>
  );
}
