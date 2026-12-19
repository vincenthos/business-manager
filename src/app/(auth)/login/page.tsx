import { redirect } from "next/navigation";
import { getCurrentUser } from "@/lib/auth";
import { LoginForm } from "@/components/login-form";

export const dynamic = "force-dynamic";

export default async function LoginPage() {
  const user = await getCurrentUser();
  if (user) redirect("/");

  return (
    <main style={{ maxWidth: 400, margin: "4rem auto", padding: "1.5rem", background: "#fff", border: "1px solid #d1d5db" }}>
      <h1 style={{ marginTop: 0 }}>Login</h1>
      <p className="muted">Enter your credentials to access the shop manager.</p>
      <LoginForm />
    </main>
  );
}
