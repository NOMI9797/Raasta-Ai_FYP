import { LifeBuoy } from "lucide-react";
import Logo from "@/components/brand/Logo";
import config from "@/config";

// Public, minimal layout for the candidate interview room: no dashboard chrome, no auth.
export const metadata = {
  title: `Interview | ${config.appName}`,
  robots: { index: false, follow: false, nocache: true },
};

export default function InterviewLayout({ children }) {
  return (
    <div className="min-h-screen bg-gradient-to-b from-primary/[0.06] via-base-200/60 to-base-200/60 flex flex-col">
      <header className="flex items-center justify-between border-b border-base-300/70 bg-base-100/80 px-6 py-3 backdrop-blur">
        <Logo size={28} tagline="AI Interviewer" />
        <a
          href={`mailto:${config.mailgun.supportEmail}?subject=${encodeURIComponent("Help with my interview")}`}
          className="inline-flex items-center gap-1.5 text-sm text-base-content/70 hover:text-base-content"
        >
          <LifeBuoy className="h-4 w-4" aria-hidden="true" /> Need help?
        </a>
      </header>
      <main className="flex-1 flex flex-col">{children}</main>
    </div>
  );
}
