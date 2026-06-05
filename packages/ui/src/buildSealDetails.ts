export type BuildSealInput = {
  version: string;
  author: string;
  buildDate?: string;
};

export type BuildSealDetails = {
  initial: string;
  displayVersion: string;
  title: string;
  detailLines: string[];
};

const DEFAULT_VERSION = '0.0.0';
const DEFAULT_AUTHOR = 'Unknown';

export function createBuildSealDetails({
  version,
  author,
  buildDate,
}: BuildSealInput): BuildSealDetails {
  const displayVersion = version.trim() || DEFAULT_VERSION;
  const displayAuthor = author.trim() || DEFAULT_AUTHOR;
  const displayBuildDate = buildDate?.trim();
  const initialSource = displayAuthor === DEFAULT_AUTHOR ? '' : displayAuthor;
  const initial = initialSource.charAt(0).toUpperCase() || '?';
  const title = displayBuildDate
    ? `Build ${displayVersion} · ${displayBuildDate}`
    : `Build ${displayVersion}`;

  return {
    initial,
    displayVersion,
    title,
    detailLines: [
      displayAuthor,
      'BUILD SEAL',
      `#${displayVersion}`,
      ...(displayBuildDate ? [displayBuildDate] : []),
    ],
  };
}
