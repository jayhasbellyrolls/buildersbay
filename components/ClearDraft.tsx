"use client";

import { useEffect } from "react";
import { clearDraft } from "@/lib/draft";

/** Forgets the submit form once its payment has gone through. */
export default function ClearDraft() {
  useEffect(() => clearDraft(), []);
  return null;
}
