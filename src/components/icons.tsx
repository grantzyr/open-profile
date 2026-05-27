import * as React from "react";

// Brand logos drawn in lucide's outline style (24×24, fill none, currentColor
// stroke, round caps/joins) so they sit consistently next to lucide icons.
// Sizing/stroke are controlled by the caller via `className` / `strokeWidth`.
const base = {
  xmlns: "http://www.w3.org/2000/svg",
  width: 24,
  height: 24,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.5,
  strokeLinecap: "round",
  strokeLinejoin: "round",
} as const;

/** Google Scholar — mortarboard mark. */
export function ScholarIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M12 4 2 9l10 5 10-5-10-5Z" />
      <path d="M22 9v6" />
      <path d="M7 11.5V16c0 1.1 2.24 2 5 2s5-.9 5-2v-4.5" />
    </svg>
  );
}

/** GitHub — outline octocat. */
export function GithubIcon(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg {...base} {...props}>
      <path d="M6.517 17.113c.394.578 1.591 1.81 3.225 2.12M9.864 22C8.836 21.83 2 19.606 2 12.093 2 5.063 8.002 2 12.001 2 16 2 22 5.063 22 12.093c0 7.513-6.836 9.737-7.864 9.907 0 0-.209-3.417-.087-4.003.122-.586-.293-1.528-.293-1.528.971-.364 2.45-.884 2.945-2.281.385-1.085.627-2.66-.449-4.139 0 0 .281-2.392-.25-2.484-.532-.093-2.1.946-2.1.946-.456-.13-1.475-.377-1.898-.333-.422-.044-1.445.203-1.901.333 0 0-1.568-1.039-2.1-.946-.532.092-.25 2.484-.25 2.484-1.077 1.479-.835 3.054-.45 4.139.495 1.397 1.974 1.917 2.945 2.281 0 0-.415.942-.293 1.528.122.585-.087 4.003-.087 4.003Z" />
    </svg>
  );
}
