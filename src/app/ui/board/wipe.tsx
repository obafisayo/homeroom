import type { ReactNode } from "react";
import { Eraser } from "./icons";

/** Wipes the board and writes the new view behind the eraser. `view` names what is shown. */
export const Wipe = ({ view, children }: { view: string; children: ReactNode }) => (
  <div key={view} className="wipe">
    <div className="wipe-new">{children}</div>
    <div aria-hidden="true" className="wipe-eraser">
      <Eraser />
    </div>
  </div>
);
