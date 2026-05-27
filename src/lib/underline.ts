// Shared hover-underline animation (pure CSS): an `after` bar that wipes in
// from the left on hover and out to the right on leave. Add your own text
// size / color / cursor where used.
export const underlineHover =
  "relative pb-0.5 after:absolute after:bottom-0 after:left-0 after:h-px after:w-full after:origin-bottom-right after:scale-x-0 after:bg-current after:transition-transform after:duration-300 after:ease-[cubic-bezier(0.22,1,0.36,1)] after:content-[''] hover:after:origin-bottom-left hover:after:scale-x-100";
