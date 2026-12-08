import { Bot, FileSearch, Gauge, Mic, Send, Sparkles } from "lucide-react";

const features = [
  { icon: FileSearch, title: "AI resume screening", text: "Resumes from any source are parsed and scored on skills, experience and education, with the reasons written out." },
  { icon: Mic, title: "Raasta AI Interviewer", text: "A spoken interview in the browser, with questions planned for the role and follow-ups when answers are thin." },
  { icon: Gauge, title: "Interview analysis", text: "Answer quality, communication and camera behaviour combined into one score and a clear recommendation." },
  { icon: Send, title: "Post everywhere", text: "One job, a post written for each of LinkedIn, Rozee.pk and Indeed, and a public apply page." },
  { icon: Sparkles, title: "Research and outreach", text: "Leads are researched from their profile and company, then sent a message that sounds like you wrote it." },
  { icon: Bot, title: "A supervised agent", text: "Let the agent run a job or a campaign. It asks before anything important and never rejects on its own." },
];

export default function FeatureGrid() {
  return (
    <section id="features" className="mx-auto max-w-7xl px-6 py-20 lg:px-8 lg:py-28">
      <div className="mx-auto max-w-2xl text-center">
        <p className="text-sm font-semibold uppercase tracking-wider text-primary">Features</p>
        <h2 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">The busy work, handled</h2>
        <p className="mt-4 text-base-content/70">Raasta-AI does the repetitive parts and leaves the decisions to you.</p>
      </div>
      <div className="mt-14 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {features.map(({ icon: Icon, title, text }) => (
          <div key={title} className="rounded-2xl border border-base-300 bg-base-100 p-6 transition-shadow hover:shadow-md">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
              <Icon className="h-5 w-5" aria-hidden="true" />
            </span>
            <h3 className="mt-4 font-bold">{title}</h3>
            <p className="mt-1.5 text-sm leading-relaxed text-base-content/65">{text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}
