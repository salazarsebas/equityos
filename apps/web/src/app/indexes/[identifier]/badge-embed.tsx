import { CodeBlock } from "@/components/ui/code-block";
import { BADGE_LABEL, type BadgeState, badgeEmbeds, badgePath, badgeSize, badgeText } from "@/lib/indexes/badge";
import { site } from "@/lib/site";

type BadgeEmbedProps = {
  identifier: string;
  /** The state the badge has from the same read as the page, which sizes the image before it loads. */
  state: BadgeState;
  latestVersion: number;
  /** The version the page shows. */
  shown: number;
};

/**
 * The verification badge of the index and the markup to embed it elsewhere. The badge is read from the registry
 * each time it is loaded and always describes the latest version: it says so when the page shows an earlier one.
 */
export function BadgeEmbed({ identifier, state, latestVersion, shown }: BadgeEmbedProps) {
  const { html, markdown } = badgeEmbeds(site.url, identifier);
  const { width, height } = badgeSize(badgeText(state));
  return (
    <section aria-labelledby="badge-heading">
      <h2 id="badge-heading" className="text-lg font-medium">
        Embeddable badge
      </h2>
      <p className="mt-1 max-w-measure text-secondary">
        An image that states the index id, its latest version and whether that version passes every check, read from the
        registry each time the image loads. When the registry cannot be read the badge says so and claims nothing.
        {shown < latestVersion ? ` It describes version ${latestVersion}, not the version ${shown} shown here.` : ""}
      </p>
      <div className="mt-3 flex min-h-11 items-center">
        {/* An SVG served by this app: the image optimizer adds nothing to it. */}
        {/* biome-ignore lint/performance/noImgElement: the badge is an SVG route, embedded as it is elsewhere */}
        <img
          src={badgePath(identifier)}
          alt={`${BADGE_LABEL} verification status, as embedded`}
          width={width}
          height={height}
        />
      </div>
      <div className="mt-3 grid gap-3 lg:grid-cols-2">
        <CodeBlock code={markdown} title="Markdown" copyLabel="badge Markdown" />
        <CodeBlock code={html} title="HTML" copyLabel="badge HTML" />
      </div>
    </section>
  );
}
