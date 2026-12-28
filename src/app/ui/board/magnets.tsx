import type { Skill } from "@/core/schemas";
import type { State } from "../network";
import { DOING } from "../words";

/** The name magnet of whoever is working on this part right now. It sits above, so nothing moves when it arrives. */
export function Magnets({ state, skills }: { state: State; skills: Skill[] }) {
  const { job, stopped } = state;
  const at = job?.workingNow;
  if (!at || stopped || !skills.includes(at.skill)) return null;
  return (
    <p className="settled mb-3 flex w-fit md:absolute md:-top-9 md:mb-0 items-center gap-2 rounded-full border-2 border-ink bg-white py-1 pl-2 pr-4">
      <span aria-hidden="true" className="h-4 w-4 rounded-full bg-ink" />
      <span>
        <strong>{at.name}</strong> {DOING[at.skill]}
      </span>
    </p>
  );
}
