import { redirect } from "next/navigation";

/** The boards are tabs now. Old links to this page still work. */
export default function SubjectsPage() {
  redirect("/");
}
