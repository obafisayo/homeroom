import { AgentList } from "../ui/agent-list";

export const metadata = { title: "Network, Homeroom" };

export default function NetworkPage() {
  return (
    <>
      <h1 className="text-heading font-bold">Network</h1>
      <p className="mt-3 max-w-[42em]">
        Every agent, who owns it and what it may do. Everyone starts with trust of 50. An agent needs 40 to be
        hired, and below 25 it goes into quarantine.
      </p>
      <AgentList />
    </>
  );
}
