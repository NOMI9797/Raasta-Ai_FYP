import Link from "next/link";
import { Compass, Home, LayoutDashboard } from "lucide-react";

// 404: the address does not exist; point to the two places people usually want
export default function Custom404() {
  return (
    <main className="min-h-screen w-full flex flex-col justify-center items-center text-center gap-5 p-6 bg-gradient-to-b from-primary/[0.06] to-base-100">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary">
        <Compass className="h-7 w-7" aria-hidden="true" />
      </span>
      <div>
        <p className="text-sm font-semibold text-primary">404</p>
        <h1 className="mt-1 text-2xl font-bold tracking-tight">This page does not exist</h1>
        <p className="mt-2 max-w-md text-base-content/65">The link may be old or mistyped.</p>
      </div>
      <div className="flex flex-wrap gap-3 justify-center">
        <Link href="/dashboard" className="btn btn-primary btn-sm gap-2">
          <LayoutDashboard className="h-4 w-4" aria-hidden="true" /> Dashboard
        </Link>
        <Link href="/" className="btn btn-outline btn-sm gap-2">
          <Home className="h-4 w-4" aria-hidden="true" /> Home
        </Link>
      </div>
    </main>
  );
}
