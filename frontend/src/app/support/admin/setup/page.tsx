import type { Metadata } from "next";
import { StaffHeader } from "@/components/admin/ui";
import { SupportStaffSetup } from "@/components/support/SupportStaffSetup";

export const metadata: Metadata = { title: "Support team setup" };

export default function SupportSetupPage() {
  return <div className="min-h-screen bg-canvas text-ink"><StaffHeader title="Support team" /><main><SupportStaffSetup /></main></div>;
}
