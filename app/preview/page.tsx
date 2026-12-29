// Preview-only page for dev testing — bypasses auth to show the UI with sample data.
// /preview shows the dashboard, /preview?login shows the sign-in page.
import { DashboardPreview } from "@/components/DashboardPreview";
import { LoginPage } from "@/components/LoginPage";

export default async function PreviewPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  if (process.env.NODE_ENV !== "development") return null;
  const params = await searchParams;
  return "login" in params ? <LoginPage /> : <DashboardPreview />;
}
