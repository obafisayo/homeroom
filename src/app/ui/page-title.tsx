"use client";

import { useState } from "react";
import { type GuidedPage, PAGE_GUIDE, type Step } from "./board/guides";
import { find, Tour } from "./board/tour";

/** A page's heading, with its guide. The guide opens only when asked. */
export function PageTitle({ guide, children }: { guide: GuidedPage; children: string }) {
  const [steps, setSteps] = useState<Step[]>([]);
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-6">
      <h1 className="font-hand text-[34px] leading-10">{children}</h1>
      <button
        type="button"
        className="link min-h-11"
        onClick={() => setSteps(PAGE_GUIDE[guide].filter(({ target }) => find(target)))}
      >
        Show me round
      </button>
      {steps.length > 0 && <Tour steps={steps} close={() => setSteps([])} />}
    </div>
  );
}
