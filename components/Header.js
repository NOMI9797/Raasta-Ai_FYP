"use client";

import { useState, useEffect } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { useSession } from "next-auth/react";
import { Menu, X } from "lucide-react";
import ButtonSignin from "./ButtonSignin";
import Logo from "./brand/Logo";

const links = [
  { href: "/#how-it-works", label: "How it works" },
  { href: "/#features", label: "Features" },
  { href: "/#faq", label: "FAQ" },
];

// Landing header: logo, three links, sign in and the main call to action. On phones the links fold into a menu.
const Header = () => {
  const searchParams = useSearchParams();
  const { status } = useSession();
  const [isOpen, setIsOpen] = useState(false);

  useEffect(() => {
    setIsOpen(false);
  }, [searchParams]);

  const signIn = status !== "authenticated" && (
    <Link href="/signin" className="btn btn-ghost btn-sm">Sign in</Link>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-base-300/70 bg-base-100/85 backdrop-blur">
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-6 py-3 lg:px-8" aria-label="Global">
        <Link href="/" aria-label="Raasta-AI home" className="flex lg:flex-1">
          <Logo size={32} />
        </Link>

        <div className="hidden lg:flex lg:items-center lg:gap-10">
          {links.map((link) => (
            <Link key={link.href} href={link.href} className="text-sm font-medium text-base-content/70 hover:text-base-content">
              {link.label}
            </Link>
          ))}
        </div>

        <div className="hidden lg:flex lg:flex-1 lg:items-center lg:justify-end lg:gap-2">
          {signIn}
          <ButtonSignin extraStyle="btn-primary btn-sm" />
        </div>

        <button type="button" className="btn btn-ghost btn-sm btn-square lg:hidden" onClick={() => setIsOpen(true)} aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
      </nav>

      {isOpen && (
        <div className="fixed inset-0 z-50 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="absolute inset-0 bg-black/30" onClick={() => setIsOpen(false)} />
          <div className="absolute inset-y-0 right-0 w-full max-w-sm bg-base-100 px-6 py-4 shadow-xl">
            <div className="flex items-center justify-between">
              <Logo size={30} />
              <button type="button" className="btn btn-ghost btn-sm btn-square" onClick={() => setIsOpen(false)} aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="mt-8 flex flex-col gap-1">
              {links.map((link) => (
                <Link key={link.href} href={link.href} className="rounded-lg px-3 py-2 font-medium hover:bg-base-200" onClick={() => setIsOpen(false)}>
                  {link.label}
                </Link>
              ))}
            </div>
            <div className="mt-6 flex flex-col gap-2 border-t border-base-300 pt-6">
              {signIn}
              <ButtonSignin extraStyle="btn-primary" />
            </div>
          </div>
        </div>
      )}
    </header>
  );
};

export default Header;
