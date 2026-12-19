import Link from "next/link";

export default function DashboardNotFound() {
  return (
    <div>
      <h1>Not found</h1>
      <p className="muted">The page or record you are looking for does not exist.</p>
      <Link href="/">Back to Dashboard</Link>
    </div>
  );
}
