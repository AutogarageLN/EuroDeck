import type { Metadata } from "next";
import { RoleSignupForm } from "@/components/auth/RoleSignupForm";

export const metadata: Metadata = {
  title: "Aanmelden als transporteur — EuroDeck",
};

export default function TransporterSignupPage() {
  return <RoleSignupForm role="transporter" />;
}
