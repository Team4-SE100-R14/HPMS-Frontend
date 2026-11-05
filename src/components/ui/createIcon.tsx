import { createElement, type SVGProps } from "react";

/**
 * Renders one lucide icon definition with the same component API as `lucide-react`,
 * so the screens ported from the prototype keep their markup and artwork.
 * Icon geometry comes from lucide-react v0.545.0 (ISC licence); see ./Icon.tsx.
 */
type IconNode = [string, Record<string, string>];

export type IconProps = Omit<SVGProps<SVGSVGElement>, "strokeWidth"> & {
  size?: number | string;
  strokeWidth?: number | string;
};

export default function createIcon(nodes: IconNode[]) {
  return function Icon({
    size = 24,
    strokeWidth = 2,
    className = "",
    ...props
  }: IconProps) {
    return createElement(
      "svg",
      {
        xmlns: "http://www.w3.org/2000/svg",
        width: size,
        height: size,
        viewBox: "0 0 24 24",
        fill: "none",
        stroke: "currentColor",
        strokeWidth,
        strokeLinecap: "round",
        strokeLinejoin: "round",
        "aria-hidden": "true",
        className: `lucide ${className}`,
        ...props,
      },
      nodes.map(([tag, attrs], index) =>
        createElement(tag as "path", {
          key: index,
          ...attrs,
        } as SVGProps<SVGPathElement>),
      ),
    );
  };
}
