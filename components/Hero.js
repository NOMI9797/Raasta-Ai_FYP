import { CheckCircle2, Mic, ShieldCheck, Sparkles, Users } from "lucide-react";
import ButtonSignin from "./ButtonSignin";

const funnel = [
  ["Applied", 48, "w-full"],
  ["AI screened", 42, "w-[88%]"],
  ["Shortlisted", 12, "w-[40%]"],
  ["Interviewed", 8, "w-[28%]"],
  ["Final shortlist", 3, "w-[14%]"],
];

// The product in one picture: a job's funnel and the AI interview that feeds it
function ProductPreview() {
  return (
    <div className="relative w-full max-w-md">
      <div className="absolute -inset-6 -z-10 rounded-[2rem] bg-gradient-to-br from-primary/15 via-secondary/10 to-transparent blur-2xl" aria-hidden="true" />
      <div className="rounded-2xl border border-base-300 bg-base-100 p-5 shadow-xl">
        <div className="flex items-center justify-between">
          <div>
            <p className="text-xs font-medium text-base-content/60">Job</p>
            <p className="font-semibold">Senior React Developer</p>
          </div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-success/10 px-2.5 py-1 text-xs font-semibold text-success">
            <span className="h-1.5 w-1.5 rounded-full bg-success" /> Published
          </span>
        </div>
        <ul className="mt-5 space-y-2.5">
          {funnel.map(([label, value, width]) => (
            <li key={label}>
              <div className="mb-1 flex justify-between text-xs">
                <span className="text-base-content/70">{label}</span>
                <span className="font-semibold tabular-nums">{value}</span>
              </div>
              <div className="h-2 rounded-full bg-base-200">
                <div className={`h-2 rounded-full bg-gradient-to-r from-primary to-secondary ${width}`} />
              </div>
            </li>
          ))}
        </ul>
        <div className="mt-5 rounded-xl border border-base-300 bg-base-200/50 p-4">
          <div className="flex items-center gap-2">
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-primary text-primary-content">
              <Mic className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-xs font-semibold">Raasta AI Interviewer</p>
              <p className="text-[11px] text-base-content/60">Question 3 of 6</p>
            </div>
          </div>
          <p className="mt-3 text-sm leading-relaxed text-base-content/80">
            &ldquo;Walk me through a React component you designed recently. What trade-offs did you make?&rdquo;
          </p>
        </div>
      </div>
    </div>
  );
}

const Hero = () => {
  return (
    <section className="relative overflow-hidden">
      <div className="absolute inset-x-0 top-0 -z-10 h-[32rem] bg-gradient-to-b from-primary/[0.06] to-transparent" aria-hidden="true" />
      <div className="mx-auto flex max-w-7xl flex-col items-center gap-14 px-6 py-16 lg:flex-row lg:gap-16 lg:px-8 lg:py-24">
        <div className="flex max-w-xl flex-col items-center gap-7 text-center lg:items-start lg:text-left">
          <span className="inline-flex items-center gap-2 rounded-full border border-primary/20 bg-primary/5 px-3.5 py-1.5 text-sm font-medium text-primary">
            <Sparkles className="h-4 w-4" aria-hidden="true" />
            AI recruitment and client acquisition
          </span>

          <h1 className="text-4xl font-extrabold leading-[1.1] tracking-tight lg:text-6xl">
            Hire the right people. <span className="bg-gradient-to-r from-primary to-secondary bg-clip-text text-transparent">Win the right clients.</span>
          </h1>

          <p className="text-lg leading-relaxed text-base-content/70">
            Raasta-AI writes your job posts, screens every resume, interviews candidates in the browser and builds your shortlist.
            The same assistant finds companies that need you and writes the first message.
          </p>

          <div className="flex w-full flex-col gap-3 sm:w-auto sm:flex-row">
            <ButtonSignin text="Get started free" extraStyle="btn-primary" />
            <a href="#how-it-works" className="btn btn-outline">See how it works</a>
          </div>

          <ul className="flex flex-col gap-2 text-sm text-base-content/70 sm:flex-row sm:flex-wrap sm:gap-x-5">
            <li className="inline-flex items-center gap-1.5"><ShieldCheck className="h-4 w-4 text-primary" aria-hidden="true" /> You approve every rejection</li>
            <li className="inline-flex items-center gap-1.5"><Users className="h-4 w-4 text-primary" aria-hidden="true" /> LinkedIn, Rozee.pk and Indeed</li>
            <li className="inline-flex items-center gap-1.5"><CheckCircle2 className="h-4 w-4 text-primary" aria-hidden="true" /> No install for candidates</li>
          </ul>
        </div>

        <div className="flex w-full justify-center lg:justify-end">
          <ProductPreview />
        </div>
      </div>
    </section>
  );
};

export default Hero;
