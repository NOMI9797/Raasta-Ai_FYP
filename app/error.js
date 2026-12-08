"use client";

import Link from "next/link";
import { Home, RefreshCw, TriangleAlert } from "lucide-react";
import ButtonSupport from "@/components/ButtonSupport";

// Error boundary: says what happened in plain words and offers a way forward
export default function Error({ error, reset }) {
  return (
    <main className="min-h-screen w-full flex flex-col justify-center items-center text-center gap-5 p-6 bg-gradient-to-b from-primary/[0.06] to-base-100">
      <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-error/10 text-error">
        <TriangleAlert className="h-7 w-7" aria-hidden="true" />
      </span>
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Something went wrong</h1>
        <p className="mt-2 max-w-md text-base-content/65">
          This screen could not load. Try again; if it keeps happening, contact support.
        </p>
        {error?.message && <p className="mt-3 max-w-md text-sm text-base-content/60 break-words">{error.message}</p>}
      </div>
      <div className="flex flex-wrap gap-3 justify-center">
        <button className="btn btn-primary btn-sm gap-2" onClick={reset}>
          <RefreshCw className="h-4 w-4" aria-hidden="true" /> Try again
        </button>
        <Link href="/" className="btn btn-outline btn-sm gap-2">
          <Home className="h-4 w-4" aria-hidden="true" /> Home
        </Link>
        <ButtonSupport />
      </div>
    </main>
  );
}
