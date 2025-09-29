import "./globals.css";
import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Job Tracker AI",
  description: "Track applications + AI match %",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-gray-50 text-gray-900">
        <header className="border-b bg-white">
          <nav className="mx-auto flex max-w-5xl items-center justify-between p-4">
            <a href="/" className="font-semibold">Job Tracker AI</a>
            <div className="space-x-4 text-sm">
              <a href="/login" className="underline">Login</a>
              <a href="/about" className="underline">About</a>
              <a href="/register" className="underline">Register</a> {/* add this */}

            </div>
          </nav>
        </header>
        <main className="mx-auto max-w-5xl p-4">{children}</main>
      </body>
    </html>
  );
}

