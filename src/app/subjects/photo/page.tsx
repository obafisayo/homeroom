import { PhotoEditor } from "../../ui/subjects/photo-editor";

export const metadata = { title: "Edit a photo, Homeroom" };

export default function PhotoPage() {
  return (
    <>
      <h1 className="font-hand text-[34px] leading-10">Edit a photo</h1>
      <p className="mt-3 max-w-[46em]">
        Your photo never leaves this browser. No agent, no AI and no server sees it.
      </p>
      <PhotoEditor />
    </>
  );
}
