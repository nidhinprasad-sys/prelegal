"use client";

import { LoginScreen } from "@/components/auth/LoginScreen";
import { NdaCreator } from "@/components/NdaCreator";
import { signIn, signOut, useSession } from "@/lib/session";

export default function Home() {
  const session = useSession();

  if (session === undefined) {
    // A blank canvas for the one frame before the stored session is readable.
    return <div className="flex-1 bg-zinc-100 dark:bg-zinc-950" />;
  }

  return session ? (
    <NdaCreator session={session} onSignOut={signOut} />
  ) : (
    <LoginScreen onSignIn={signIn} />
  );
}
