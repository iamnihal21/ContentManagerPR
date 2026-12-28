import type { Metadata } from "next";
import { Button } from "@/components/ui/button";
import { Logo } from "@/components/ui/logo";

export const metadata: Metadata = { title: "Enter password" };

export default async function UnlockPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const { error } = await searchParams;
  return <div className="grid min-h-screen place-items-center bg-page px-4">
    <main className="w-full max-w-sm rounded-xl border border-line bg-canvas p-8">
      <Logo />
      <h1 className="mt-6 text-xl font-semibold tracking-tight">This portal is private</h1>
      <p className="mt-1 text-sm text-muted">Enter the password you were given.</p>
      {error && <p role="alert" className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800">{error === "wait" ? "Too many wrong tries. Wait a minute." : "That password is not right."}</p>}
      <form action="/api/unlock" method="post" className="mt-5 space-y-3">
        <label className="block text-sm"><span className="mb-1 block font-medium">Password</span><input className="w-full rounded-lg border border-line px-3 py-2" type="password" name="password" autoComplete="current-password" required autoFocus /></label>
        <Button type="submit" className="w-full">Open the portal</Button>
      </form>
    </main>
  </div>;
}
