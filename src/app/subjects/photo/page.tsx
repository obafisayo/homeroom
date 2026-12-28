import { PhotoEditor } from "../../ui/subjects/photo-editor";

export const metadata = { title: "Edit a photo, Homeroom" };

export default function PhotoPage() {
  return (
    <>
      <h1 className="font-hand text-[34px] leading-10">Edit a photo</h1>
      <p className="mt-3 max-w-[46em]">
        Your photo never leaves this browser. If you ask an agent, it gets the average light in at most 144
        squares and the box you marked. That is too little to show who is in the photo.
      </p>
      <PhotoEditor />
    </>
  );
}
