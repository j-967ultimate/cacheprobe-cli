import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";
import { formatReport, readUrls } from "./cache.ts";
import { DEFAULT_OPTIONS, probeAll, type ProbeOptions } from "./probe.ts";

export type CliOptions = {
  file: string;
  probe: ProbeOptions;
  concurrency: number;
  json: boolean;
};

export type ParsedArgs = { kind: "help" } | { kind: "run"; options: CliOptions };

const USAGE = [
  "usage: cacheprobe <urls.txt> [options]",
  "",
  "options:",
  "  --method <verb>     HTTP method used for each probe (default HEAD)",
  "  --timeout <ms>      per request timeout in milliseconds (default 8000)",
  "  --concurrency <n>   number of requests in flight (default 4)",
  "  --json              print the full report as JSON",
  "  -h, --help          show this message",
  "",
].join("\n");

export function parseArgs(argv: string[]): ParsedArgs {
  const probe: ProbeOptions = { ...DEFAULT_OPTIONS };
  let file: string | null = null;
  let concurrency = 4;
  let json = false;
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === "-h" || arg === "--help") return { kind: "help" };
    if (arg === "--json") {
      json = true;
      continue;
    }
    if (arg === "--method" || arg === "--timeout" || arg === "--concurrency") {
      const value = argv[index + 1];
      if (value === undefined) throw new Error(`${arg} needs a value`);
      index += 1;
      if (arg === "--method") probe.method = value.toUpperCase();
      else if (arg === "--timeout") probe.timeoutMs = parsePositive(value, "--timeout");
      else concurrency = parsePositive(value, "--concurrency");
      continue;
    }
    if (arg.startsWith("-")) throw new Error(`unknown flag ${arg}`);
    if (file !== null) throw new Error("only one url file can be given");
    file = arg;
  }
  if (file === null) throw new Error("missing url file");
  return { kind: "run", options: { file, probe, concurrency, json } };
}

function parsePositive(raw: string, flag: string): number {
  const value = Number(raw);
  if (!Number.isInteger(value) || value <= 0) {
    throw new Error(`${flag} expects a positive integer`);
  }
  return value;
}

function describe(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}

export async function main(argv: string[]): Promise<number> {
  let parsed: ParsedArgs;
  try {
    parsed = parseArgs(argv);
  } catch (error) {
    process.stderr.write(`cacheprobe: ${describe(error)}\n`);
    return 2;
  }
  if (parsed.kind === "help") {
    process.stdout.write(USAGE);
    return 0;
  }
  const options = parsed.options;
  let urls: string[];
  try {
    urls = readUrls(readFileSync(options.file, "utf8"));
  } catch (error) {
    process.stderr.write(`cacheprobe: ${describe(error)}\n`);
    return 2;
  }
  if (urls.length === 0) {
    process.stderr.write("cacheprobe: no urls found in the file\n");
    return 1;
  }
  const reports = await probeAll(urls, options.probe, options.concurrency);
  if (options.json) {
    process.stdout.write(`${JSON.stringify(reports, null, 2)}\n`);
  } else {
    process.stdout.write(`${formatReport(reports)}\n`);
  }
  const failed = reports.filter((report) => report.error !== null).length;
  return failed === reports.length ? 1 : 0;
}

const entry = process.argv[1];
if (entry !== undefined && import.meta.url === pathToFileURL(entry).href) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code;
  });
}
