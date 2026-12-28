import { notFound } from "next/navigation";
import { isSubject, SUBJECTS } from "@/core/subjects/boards";
import { SubjectBoard } from "../../ui/subjects/subject-board";
import { SUBJECT } from "../../ui/subjects/words";

type Props = { params: Promise<{ subject: string }> };

export const generateStaticParams = () => SUBJECTS.map((subject) => ({ subject }));

export async function generateMetadata({ params }: Props) {
  const { subject } = await params;
  return { title: `${isSubject(subject) ? SUBJECT[subject].name : "Not found"}, Homeroom` };
}

export default async function SubjectPage({ params }: Props) {
  const { subject } = await params;
  if (!isSubject(subject)) notFound();
  return <SubjectBoard key={subject} subject={subject} />;
}
