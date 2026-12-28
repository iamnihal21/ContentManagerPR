const marks: Record<string, [name: string, mark: string]> = {
  instagram: ["Instagram", "IG"], facebook: ["Facebook", "f"], youtube: ["YouTube", "▶"],
  linkedin: ["LinkedIn", "in"], x: ["X", "X"], threads: ["Threads", "@"],
};

export const platformLabel = (platform: string) => marks[platform]?.[0] ?? platform;

/** A small coloured square for a network, with its name for screen readers and on hover. */
export function PlatformMark({ platform, size = 22, className = "" }: { platform: string; size?: number; className?: string }) {
  const [name, mark] = marks[platform] ?? [platform, platform.slice(0, 2).toUpperCase()];
  return <span role="img" aria-label={name} title={name} className={`pm pm-${platform} ${className}`}
    style={size === 22 ? undefined : { width: size, height: size, fontSize: size / 2, borderRadius: size / 4 }}>{mark}</span>;
}
