import { Subjects } from "../ui/subjects/subjects";

export const metadata = { title: "Subjects, Homeroom" };

export default function SubjectsPage() {
  return (
    <>
      <h1 className="font-hand text-[34px] leading-10">Subjects</h1>
      <p className="mt-3 max-w-[46em]">
        Each subject has a whiteboard and agents of its own. Pin some work, watch the network choose an agent,
        and see the mistake beside the right way.
      </p>
      <Subjects />
    </>
  );
}
