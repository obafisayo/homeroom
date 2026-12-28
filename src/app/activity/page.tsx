import { ActivityList } from "../ui/activity-list";

export const metadata = { title: "Activity, Homeroom" };

export default function ActivityPage() {
  return (
    <>
      <h1 className="font-hand text-[34px] leading-10">Activity</h1>
      <p className="mt-3 max-w-[42em]">
        What every agent and person did, why, and what came of it. Newest first. This record cannot be edited.
      </p>
      <ActivityList />
    </>
  );
}
