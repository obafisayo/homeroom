import { PageTitle } from "../../ui/page-title";
import { PosterMaker } from "../../ui/subjects/poster-maker";

export const metadata = { title: "Make a poster, Homeroom" };

type Props = { searchParams: Promise<Record<string, string | string[] | undefined>> };

export default async function PosterPage({ searchParams }: Props) {
  const { job, look } = await searchParams;
  return (
    <>
      <PageTitle guide="poster">Make a poster</PageTitle>
      <p className="mt-3 max-w-[46em]">
        Your poster is measured the same way as an agent's, while you work. It stays in this browser until you
        download it.
      </p>
      <PosterMaker job={typeof job === "string" ? job : null} look={look === "1" ? 1 : 0} />
    </>
  );
}
