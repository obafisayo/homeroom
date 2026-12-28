import type { TaskSkill } from "@/core/schemas";
import { SKILL_ICON } from "../board/icons";
import { Clip } from "../board/papers";
import { PAPER } from "../board/wires";
import type { Task } from "../network";

/** A short name for one piece of work. */
export function titleOf({ result }: Task): string {
  if (result.kind === "design") return `Posters for ${result.words.title}`;
  if (result.kind === "edit_image") return result.own ? "Your own photo" : `A photo for ${result.use}`;
  return result.title;
}

function statusOf({ status, running, problem }: Task): [string, string] {
  if (problem) return ["Stopped", "text-fail"];
  if (running) return ["Working now", "text-action"];
  if (status === "ready" || status === "approved") return ["Done", "text-pass"];
  return status === "open" || status === "stopped" ? ["Not finished", ""] : ["Failed", "text-fail"];
}

type Props = { task: Task; chosen: boolean; pick: () => void };
const size = { width: PAPER.width, height: PAPER.height };

export function TaskPaper({ task, chosen, pick }: Props) {
  const [text, colour] = statusOf(task);
  const title = titleOf(task).replace(/^(Design|Photo editing|English|Science): /, "");
  return (
    <button
      type="button"
      aria-pressed={chosen}
      onClick={pick}
      style={size}
      className={`paper paper-drop ${chosen ? "paper-chosen" : ""}`}
    >
      <Clip />
      <span className="line-clamp-3 font-hand text-[20px] leading-6 first-letter:uppercase">{title}</span>
      <strong key={text} className={`appear mt-1 block leading-5 ${colour}`}>
        {text}
      </strong>
      <span className="absolute bottom-3 right-3 text-quiet">{SKILL_ICON[task.result.kind]}</span>
    </button>
  );
}

export const WaitingTask = ({ skill }: { skill: TaskSkill }) => (
  <div style={size} className="paper paper-drop paper-waiting">
    <Clip />
    <span className="font-hand text-[20px] leading-6">Next</span>
    <span className="mt-1">Waiting its turn</span>
    <span className="absolute bottom-3 right-3">{SKILL_ICON[skill]}</span>
  </div>
);
