import type { Metadata } from "next";
import { StaffHeader } from "@/components/admin/ui";
import { SupportStaffLogin } from "@/components/support/SupportStaffLogin";

export const metadata: Metadata = { title: "Support team sign in" };

export default function SupportLoginPage() {
  return <div className="min-h-screen bg-canvas text-ink"><StaffHeader title="Support team" /><main><SupportStaffLogin /></main></div>;
}
