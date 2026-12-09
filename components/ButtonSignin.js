"use client";

import { useSession } from "next-auth/react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";
import config from "@/config";

// Signed out: "Get started" (or the given text) goes to sign in.
// Signed in: the button says where it goes, "Go to dashboard", instead of showing the person's name.
const ButtonSignin = ({ text = "Get started", extraStyle = "" }) => {
  const { status } = useSession();
  const signedIn = status === "authenticated";
  return (
    <Link href={signedIn ? config.auth.callbackUrl : "/signin"} className={`btn gap-2 ${extraStyle}`}>
      {signedIn ? "Go to dashboard" : text}
      <ArrowRight className="h-4 w-4" aria-hidden="true" />
    </Link>
  );
};

export default ButtonSignin;
