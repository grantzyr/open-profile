import { Mail } from "lucide-react";

// lucide-react v1 dropped brand logos, so Scholar/GitHub use custom outline
// marks drawn in lucide's style (see components/icons.tsx).
import { ScholarIcon, GithubIcon } from "@/components/icons";
import { Header } from "@/components/header";
import { ThemeToggle } from "@/components/theme-toggle";
import { ScrambleGroup } from "@/components/scramble-group";
import { IntroText } from "@/components/intro-text";
import {
  SidebarProvider,
  SidebarLayout,
  NewsTrigger,
  ChatStage,
} from "@/components/sidebar";
import metadata from "@/data/metadata.json";
import news from "@/data/news.json";

const socialLinkClass =
  "-ml-1.5 flex items-center justify-center rounded-[20px] p-1.5 text-foreground opacity-80 transition-all duration-300 hover:bg-foreground hover:text-background hover:opacity-100";

export default function Home() {
  return (
    <SidebarProvider>
      <Header />

      <ChatStage>
        <SidebarLayout news={news}>
          <ScrambleGroup className="w-fit cursor-default text-[0.95rem]">
            <IntroText />

            <div className="mt-8 flex items-center gap-5">
              <a
                href={metadata.socials.scholar}
                aria-label="Google Scholar"
                target="_blank"
                rel="noopener noreferrer"
                className={socialLinkClass}
              >
                <ScholarIcon className="size-[19px]" strokeWidth={1.5} />
              </a>
              <a
                href={metadata.socials.email}
                aria-label="Email"
                className={socialLinkClass}
              >
                <Mail className="size-[19px]" strokeWidth={1.5} />
              </a>
              <a
                href={metadata.socials.github}
                aria-label="Github"
                target="_blank"
                rel="noopener noreferrer"
                className={socialLinkClass}
              >
                <GithubIcon className="size-[19px]" strokeWidth={1.5} />
              </a>
              <NewsTrigger />
            </div>
          </ScrambleGroup>
        </SidebarLayout>
      </ChatStage>

      <ThemeToggle />
    </SidebarProvider>
  );
}
