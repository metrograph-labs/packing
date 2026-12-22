// The regions of the pages: the SVG element of a region of the contract. The bounding box is `boundsOf` of the contract.

import type { Region } from "@mark1russell7/packing";

/** This function gives the SVG element of a region, with a class. */
export function regionSvg(r: Region, cls: string): string {
  switch (r.kind) {
    case "rect":
      return `<rect class="${cls}" x="${r.x}" y="${r.y}" width="${r.w}" height="${r.h}" />`;
    case "circle":
      return `<circle class="${cls}" cx="${r.cx}" cy="${r.cy}" r="${r.r}" />`;
    case "ellipse":
      return `<ellipse class="${cls}" cx="${r.cx}" cy="${r.cy}" rx="${r.rx}" ry="${r.ry}" />`;
    case "polygon": {
      const ring = (pts: readonly (readonly [number, number])[]): string => `M${pts.map((p) => `${p[0]},${p[1]}`).join("L")}Z`;
      return `<path class="${cls}" fill-rule="evenodd" d="${[r.points, ...(r.holes ?? [])].map(ring).join("")}" />`;
    }
  }
}
