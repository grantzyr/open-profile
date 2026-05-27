import { NameButton } from "@/components/name-button";

export function IntroText() {
  return (
    <>
      <p className="mb-6 leading-relaxed">
        Hi, I&apos;m{" "}
        <NameButton
          text="Replace Me"
          hoverText="Full Name"
          className="cursor-pointer font-medium underline underline-offset-4"
        />
        .
        <br />
        Your role / title.
      </p>

      <p className="mb-6 leading-relaxed">
        A short intro about what you do
        <br />
        or what you&apos;re interested in.
      </p>

      <p className="mb-6 leading-relaxed">
        Currently at{" "}
        <a
          href="https://example.com"
          target="_blank"
          rel="noopener noreferrer"
          className="underline underline-offset-4"
        >
          Your Org
        </a>
        .
      </p>
    </>
  );
}
