import { Briefcase, Target } from "lucide-react";

const tracks = [
  {
    icon: Briefcase,
    title: "Hiring",
    lead: "From a job description to a final shortlist.",
    steps: [
      ["Create the job", "Describe the role. AI writes a post for each platform."],
      ["Publish", "Post to LinkedIn, Rozee.pk and Indeed, or share the apply link."],
      ["AI screening", "Every resume is parsed and scored against the job."],
      ["AI interview", "Shortlisted candidates talk to the Raasta AI Interviewer in their browser."],
      ["Decide", "Read the analysis and confirm the final shortlist."],
    ],
  },
  {
    icon: Target,
    title: "Client acquisition",
    lead: "From an ideal customer to a booked meeting.",
    steps: [
      ["Create a campaign", "Who you want to reach and where."],
      ["Find leads", "People on LinkedIn, or companies hiring on job boards."],
      ["Research", "AI reads their profile, posts and company."],
      ["Reach out", "A personal message for each lead, reviewed by you."],
      ["Meet", "Replies are answered from your knowledge base and meetings booked."],
    ],
  },
];

// Two tracks, five steps each: what the panel and a new user need to understand the product in one look
export default function HowItWorks() {
  return (
    <section id="how-it-works" className="border-y border-base-300 bg-base-200/50">
      <div className="mx-auto max-w-7xl px-6 py-20 lg:px-8 lg:py-28">
        <div className="mx-auto max-w-2xl text-center">
          <p className="text-sm font-semibold uppercase tracking-wider text-primary">How it works</p>
          <h2 className="mt-2 text-3xl font-extrabold tracking-tight md:text-4xl">Two pipelines, one clear path</h2>
          <p className="mt-4 text-base-content/70">
            Each job and each campaign is a short series of steps. Do them yourself, or let the agent do them and only step in when it asks.
          </p>
        </div>

        <div className="mt-14 grid gap-6 lg:grid-cols-2">
          {tracks.map(({ icon: Icon, title, lead, steps }) => (
            <div key={title} className="rounded-2xl border border-base-300 bg-base-100 p-6 shadow-sm md:p-8">
              <div className="flex items-center gap-3">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 text-primary">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <div>
                  <h3 className="text-lg font-bold">{title}</h3>
                  <p className="text-sm text-base-content/60">{lead}</p>
                </div>
              </div>
              <ol className="mt-6 space-y-0">
                {steps.map(([head, text], i) => (
                  <li key={head} className="relative flex gap-4 pb-5 last:pb-0">
                    {i < steps.length - 1 && <span className="absolute left-[13px] top-7 h-[calc(100%-1.75rem)] w-px bg-base-300" aria-hidden="true" />}
                    <span className="relative flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-primary/30 bg-primary/5 text-xs font-bold text-primary">
                      {i + 1}
                    </span>
                    <div className="pt-0.5">
                      <p className="font-semibold">{head}</p>
                      <p className="text-sm text-base-content/65">{text}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
