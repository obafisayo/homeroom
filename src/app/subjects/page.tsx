import { Subjects } from "../ui/subjects/subjects";

export const metadata = { title: "Subjects, Homeroom" };

export default function SubjectsPage() {
  return (
    <>
      <h1 className="font-hand text-[34px] leading-10">Subjects</h1>
      <p className="mt-3 max-w-[46em]">
        The same network beyond fractions. A specialist joins, does the work with live AI, and code measures
        it. Part of every test is something the agent never saw.
      </p>
      <Subjects />
    </>
  );
}
