import { PageTitle } from "../ui/page-title";
import { Subjects } from "../ui/subjects/subjects";

export const metadata = { title: "Subjects, Homeroom" };

export default function SubjectsPage() {
  return (
    <>
      <PageTitle guide="subjects">Subjects</PageTitle>
      <p className="mt-3 max-w-[46em]">
        Each subject has a whiteboard and agents of its own. Pin some work, watch the network choose an agent,
        and see the mistake beside the right way.
      </p>
      <Subjects />
    </>
  );
}
