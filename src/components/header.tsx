import { NameButton } from "@/components/name-button";
import { underlineHover } from "@/lib/underline";
import metadata from "@/data/metadata.json";

export function Header() {
  return (
    <header className="sticky top-0 z-10 flex items-center justify-between bg-background px-4 py-2 transition-colors duration-300">
      <div>
        <NameButton
          text={metadata.name}
          hoverText={metadata.hover_name}
          className={`${underlineHover} inline-block cursor-pointer text-[0.95rem] font-medium text-logo no-underline`}
        />
      </div>
      <nav className="flex gap-6">
        <a
          href="#"
          className={`${underlineHover} text-[0.9rem] font-normal text-foreground`}
        >
          Publications
        </a>
      </nav>
    </header>
  );
}
