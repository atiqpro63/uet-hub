"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";

type Item = { label: string; href: string };

export default function DashboardNavigation({ items }: { items: Item[] }) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);

  return (
    <div className="dashboard-navigation">
      <nav className="topnav dashboard-nav dashboard-nav-desktop" aria-label="Department portal">
        {items.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={pathname === item.href ? "page" : undefined}
            className={pathname === item.href ? "nav-link-active" : undefined}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <button
        className="mobile-nav-toggle"
        type="button"
        aria-expanded={open}
        aria-controls="mobile-dashboard-navigation"
        aria-label={open ? "Close navigation menu" : "Open navigation menu"}
        onClick={() => setOpen((value) => !value)}
      >
        <span aria-hidden="true">{open ? "×" : "☰"}</span>
        <span>{open ? "Close" : "Menu"}</span>
      </button>

      {open && (
        <nav id="mobile-dashboard-navigation" className="mobile-dashboard-nav" aria-label="Mobile department portal">
          {items.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              aria-current={pathname === item.href ? "page" : undefined}
              className={pathname === item.href ? "nav-link-active" : undefined}
              onClick={() => setOpen(false)}
            >
              {item.label}
              <span aria-hidden="true">↗</span>
            </Link>
          ))}
        </nav>
      )}
    </div>
  );
}
