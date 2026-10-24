import Link from "next/link";

export default function DevHomePage() {
  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
      <h1 className="text-3xl font-semibold">Developer console</h1>
      <p className="mt-2 text-muted-foreground">Worker status, tables and actions are coming next. For now:</p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-3">
        {[
          { href: "/dev/alerts", title: "Bank alerts", body: "Every email the worker read, with trust, parse and match result." },
          { href: "/dev/simulate", title: "Simulate bank alert", body: "Confirm a waiting booking through the real matcher, no money needed." },
          { href: "/dev/parser", title: "Parser tester", body: "Paste your bank's alert text and see what we extract." },
        ].map((c) => (
          <li key={c.href}>
            <Link href={c.href} className="block h-full rounded-xl border bg-card p-5 transition duration-200 ease-out hover:-translate-y-1 hover:shadow-lg hover:shadow-foreground/5">
              <h2 className="font-semibold">{c.title}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{c.body}</p>
            </Link>
          </li>
        ))}
      </ul>
    </main>
  );
}
