export type CacheDirectives = {
  maxAge: number | null;
  sMaxAge: number | null;
  noStore: boolean;
  noCache: boolean;
  mustRevalidate: boolean;
  immutable: boolean;
};

export type Validators = { etag: string | null; lastModified: string | null };

export type CacheReport = {
  url: string;
  status: number;
  cacheControl: string | null;
  directives: CacheDirectives;
  ageSeconds: number;
  remainingSeconds: number | null;
  validators: Validators;
  error: string | null;
};

export function parseSeconds(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const trimmed = raw.trim().replace(/^"|"$/g, "");
  if (!/^\d+$/.test(trimmed)) return null;
  const value = Number(trimmed);
  return Number.isSafeInteger(value) ? value : null;
}

export function parseCacheControl(header: string | null): CacheDirectives {
  const directives: CacheDirectives = {
    maxAge: null,
    sMaxAge: null,
    noStore: false,
    noCache: false,
    mustRevalidate: false,
    immutable: false,
  };
  if (header === null || header.trim() === "") return directives;
  for (const part of header.split(",")) {
    const [rawName, ...rest] = part.split("=");
    const name = rawName.trim().toLowerCase();
    if (name === "") continue;
    const value = rest.length > 0 ? rest.join("=") : undefined;
    if (name === "max-age") directives.maxAge = parseSeconds(value);
    else if (name === "s-maxage") directives.sMaxAge = parseSeconds(value);
    else if (name === "no-store") directives.noStore = true;
    else if (name === "no-cache") directives.noCache = true;
    else if (name === "must-revalidate") directives.mustRevalidate = true;
    else if (name === "immutable") directives.immutable = true;
  }
  return directives;
}

export function readUrls(text: string): string[] {
  const urls: string[] = [];
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed === "" || trimmed.startsWith("#")) continue;
    urls.push(trimmed);
  }
  return urls;
}

export function remainingSeconds(directives: CacheDirectives, ageSeconds: number): number | null {
  if (directives.noStore) return 0;
  if (directives.maxAge === null) return null;
  return directives.maxAge - ageSeconds;
}

export function validatorsFrom(headers: Headers): Validators {
  return { etag: headers.get("etag"), lastModified: headers.get("last-modified") };
}

export function describeLifetime(report: CacheReport): string {
  if (report.error !== null) return `error: ${report.error}`;
  if (report.directives.noStore) return "not stored";
  if (report.remainingSeconds === null) return "no max-age";
  if (report.remainingSeconds <= 0) return "stale";
  return `fresh for ${report.remainingSeconds}s`;
}

export function formatReport(reports: CacheReport[]): string {
  return reports
    .map((report) => {
      const validator = report.validators.etag ?? report.validators.lastModified ?? "-";
      return `${report.status} ${describeLifetime(report)} ${validator} ${report.url}`;
    })
    .join("\n");
}
