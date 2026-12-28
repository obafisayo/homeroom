import { Fraction, Sum } from "../fraction";

type Props = { open: () => void; showGuide: () => void };

/** The empty board: one wrong answer from class 1, written up as a question. */
export const Start = ({ open, showGuide }: Props) => (
  <div className="mt-10 grid items-center gap-x-16 gap-y-10 xl:grid-cols-[minmax(0,1fr)_auto]">
    <div className="max-w-[36em]">
      <h1 className="font-hand text-[34px] leading-[1.15] md:text-[46px]">
        What mistake is this class making?
      </h1>
      <p className="mt-4">
        30 students took a quiz of 12 questions. Pin it here. Agents from different owners will find the
        mistake they share, write practice for it and check it. The network chooses the agents, and code
        checks their work.
      </p>
      <div className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-3">
        <button type="button" className="button" onClick={open}>
          Pin your first task
        </button>
        <button type="button" className="link min-h-11" onClick={showGuide}>
          Show me round
        </button>
      </div>
    </div>
    <div className="slip slip-magnet w-fit px-8 pb-5 pt-9">
      <p className="write-on flex items-center gap-4 text-[34px] leading-none md:text-example">
        <Sum a={1} b={4} op="+" c={1} d={9} />
        <span>=</span>
        <Fraction n={2} d={13} />
      </p>
      <p className="mt-4 font-hand text-[21px]">Many of class 1 wrote this. Why?</p>
    </div>
  </div>
);
