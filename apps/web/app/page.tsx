"use client";

import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { homeFor, useSession } from "@/lib/session";

export default function Home() {
  const { doctor, ready } = useSession();
  const router = useRouter();

  useEffect(() => {
    if (ready) router.replace(homeFor(doctor));
  }, [ready, doctor, router]);

  return null;
}
