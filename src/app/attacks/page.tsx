import { connection } from "next/server";
import { measuredResults } from "@/server/results";
import { AttackLab } from "../ui/attack-lab";
import { MeasuredResults } from "../ui/measured-results";
import { PageTitle } from "../ui/page-title";

export const metadata = { title: "Attack lab, Homeroom" };

export default async function AttackPage() {
  await connection(); // Read the results files on every visit, not once when the app is built.
  return (
    <>
      <PageTitle guide="attacks">Attack lab</PageTitle>
      <p className="mt-3 max-w-[42em]">
        Try to cheat the network and see what happens. Each run starts a fresh copy of the network, so your
        own agents and their trust are never touched.
      </p>
      <p className="mt-2 max-w-[42em]">
        <strong>The bad agents are scripted.</strong> They follow a fixed plan, and no AI decides what they
        do. They send their messages through the same door as honest agents, and each verdict is read from the
        database after the run.
      </p>
      <p className="mt-2 max-w-[42em]">
        <strong>Blocked</strong> means the network refused it. <strong>Caught</strong> means the work or
        message was shown to be bad, and its sender lost trust.
      </p>
      <AttackLab />
      <MeasuredResults results={measuredResults()} />
    </>
  );
}
