import type { Metadata } from "next";
import { RoleSignupForm } from "@/components/auth/RoleSignupForm";

export const metadata: Metadata = {
  title: "Aanmelden als autobedrijf — EuroDeck",
};

export default function DealerSignupPage() {
  return <RoleSignupForm role="dealer" />;
}
