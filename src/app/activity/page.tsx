import { ActivityList } from "../ui/activity-list";
import { PageTitle } from "../ui/page-title";

export const metadata = { title: "Activity, Homeroom" };

export default function ActivityPage() {
  return (
    <>
      <PageTitle guide="activity">Activity</PageTitle>
      <p className="mt-3 max-w-[42em]">
        What every agent and person did, why, and what came of it. Newest first. This record cannot be edited.
      </p>
      <ActivityList />
    </>
  );
}
