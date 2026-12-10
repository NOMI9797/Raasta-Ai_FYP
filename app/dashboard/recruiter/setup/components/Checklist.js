"use client";

import Link from "next/link";
import { ArrowRight, Check, Info } from "lucide-react";
import { CONTROL, CONTROL_OFF, CONTROL_ON } from "@/components/ui/dashboard";

/**
 * "Where you are": the hiring (or sales) flow as a short checklist. The first step that is not done is
 * highlighted and has the main button; optional steps say so and never hold anything up.
 * Rendered inside a panel: rows are separated by hairlines, notices sit above them.
 */
export default function Checklist({ guidance, onSetupPage = false }) {
  if (!guidance) return null;
  const { steps, next, attention } = guidance;
  return (
    <div aria-label="What to do next">
      {attention.map((item) => (
        <div key={item.id} role="status" className="flex items-center gap-3 border-b border-info/20 bg-info/[0.06] px-5 py-2.5 text-sm">
          <Info className="h-4 w-4 shrink-0 text-info" aria-hidden="true" />
          <p className="min-w-0 flex-1 font-semibold" title={item.detail}>{item.title}</p>
          <Link href={item.href} className={`${CONTROL} ${CONTROL_OFF} h-8 px-3 text-xs`}>{item.cta}</Link>
        </div>
      ))}
      <ol className="divide-y divide-base-300">
        {steps.map((step, index) => {
          const isNext = next?.id === step.id;
          // On the setup page itself the first step points at the programs below instead of at this page
          const here = onSetupPage && step.id === "programs";
          return (
            <li
              key={step.id}
              className={`flex items-center gap-3 px-5 py-3 ${isNext ? "bg-primary/[0.05]" : ""}`}
              aria-current={isNext ? "step" : undefined}
              title={step.detail}
            >
              {step.done ? (
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-success/10 text-success" aria-label="Done">
                  <Check className="h-3.5 w-3.5" />
                </span>
              ) : (
                <span
                  className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold tabular-nums ${isNext ? "bg-primary text-primary-content" : "border border-base-300 text-base-content/50"}`}
                  aria-label="Not done"
                >
                  {index + 1}
                </span>
              )}
              <p className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                <span className={`leading-snug ${step.done ? "text-base-content/55" : "font-semibold text-base-content"}`}>{step.title}</span>
                {step.optional && !step.done && <span className="shrink-0 rounded-full bg-base-200 px-2 py-0.5 text-[11px] font-semibold text-base-content/60 [[data-theme=reachly-dark]_&]:bg-base-300">optional</span>}
              </p>
              {step.done ? (
                !onSetupPage && <span className="hidden max-w-[45%] shrink truncate text-xs text-base-content/50 sm:block">{step.detail}</span>
              ) : (
                <Link href={here ? "#programs" : step.href} className={`${CONTROL} ${isNext ? CONTROL_ON : CONTROL_OFF} h-8 shrink-0 px-3 text-xs`}>
                  {here ? "Start them" : step.cta} {isNext && <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />}
                </Link>
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
