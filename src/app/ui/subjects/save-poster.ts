import { PAGE } from "@/core/studio/poster";
import { saveCanvas } from "./controls";

/** Turns the drawing into a picture twice the page's size. */
export async function savePoster(svg: SVGSVGElement): Promise<boolean> {
  const copy = svg.cloneNode(true) as SVGSVGElement;
  copy.querySelector("[data-guide]")?.remove();
  copy.setAttribute("width", String(PAGE.width * 2));
  copy.setAttribute("height", String(PAGE.height * 2));
  const image = new Image();
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(new XMLSerializer().serializeToString(copy))}`;
  await image.decode();
  const canvas = Object.assign(document.createElement("canvas"), {
    width: PAGE.width * 2,
    height: PAGE.height * 2,
  });
  canvas.getContext("2d")?.drawImage(image, 0, 0);
  return saveCanvas(canvas, "poster.png", "image/png");
}
