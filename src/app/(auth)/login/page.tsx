import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/");

  return (
    <main className="login-card">
      <h1 style={{ marginTop: 0 }}>Business Manager</h1>
      <p className="muted">Enter your credentials to access the shop manager.</p>
      <LoginForm />
    </main>
  );
}
