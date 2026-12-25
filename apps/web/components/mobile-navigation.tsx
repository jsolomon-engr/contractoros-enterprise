"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";

type NavItem = {
  href: string;
  title: string;
};

export default function MobileNavigation({
  items,
  brand,
  plan
}: {
  items: NavItem[];
  brand: string;
  plan?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const menuButtonRef = useRef<HTMLButtonElement>(null);
  const closeButtonRef = useRef<HTMLButtonElement>(null);

  const closeMenu = () => {
    setOpen(false);
    requestAnimationFrame(() => {
      menuButtonRef.current?.focus();
    });
  };

  useEffect(() => {
    setOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!open) return;

    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") closeMenu();
    };

    document.addEventListener("keydown", onKey);

    return () => document.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <>
      <button
        type="button"
        className="cos-mobile-menu-button"
        ref={menuButtonRef}
        aria-label="Open navigation"
        aria-expanded={open}
        aria-controls="cos-mobile-drawer"
        onClick={() => setOpen(true)}
      >
        ☰
      </button>

      {open && (
        <div
          className="cos-mobile-backdrop"
          onClick={closeMenu}
        />
      )}

      <nav
        id="cos-mobile-drawer"
        className={
          "cos-mobile-drawer " +
          (open ? "is-open" : "")
        }
        aria-label="Mobile navigation"
        aria-hidden={!open}
        inert={!open}
      >
        <div className="cos-mobile-drawer-header">
          <div>
            <strong>{brand}</strong>
            {plan && <small>{plan} Plan</small>}
          </div>

          <button
            type="button"
            ref={closeButtonRef}
            aria-label="Close navigation"
            onClick={closeMenu}
          >
            ✕
          </button>
        </div>

        <div className="cos-mobile-drawer-links">
          {items.map(item => (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setOpen(false)}
            >
              {item.title}
            </Link>
          ))}
        </div>
      </nav>
    </>
  );
}
