"use client";
import { useRouter } from "next/navigation";
import { useEnVivo } from "@/lib/useEnVivo";

// Vuelve a pedir la bitácora cuando hay un acceso nuevo.
export function RefrescarEnVivo() {
  const router = useRouter();
  useEnVivo(["accesos"], () => router.refresh(), 60000);
  return null;
}
