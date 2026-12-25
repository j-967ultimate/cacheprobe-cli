# cacheprobe-cli

Small command line tool that reads a list of URLs and asks each one for its
cache headers. It prints the status code, the remaining freshness in seconds,
and whichever validator the server sent back (ETag or Last-Modified).

## Quick start

You need Node 22 or newer, because the source files are TypeScript that Node
strips at runtime.

git clone https://github.com/j-967ultimate/cacheprobe-cli
cd cacheprobe-cli
printf 'https://httpbin.org/cache/60\n' > urls.txt
node --experimental-strip-types src/cli.ts urls.txt --method HEAD

Real output looks like this:

200 fresh for 60s "abc123" https://httpbin.org/cache/60

The first column is the HTTP status. The second column is what is left of
max-age after subtracting the Age header. The third column is the ETag, or the
Last-Modified date when no ETag was sent.

## How it works

1. The file is read line by line; blank lines and lines starting with # are skipped.
2. Each URL gets one request, HEAD by default, with a timeout.
3. Cache-Control is split on commas and max-age, s-maxage, no-store and no-cache
   are recorded.
4. The Age header is subtracted from max-age, so you see remaining freshness.

A few terms, in case they are new: max-age is the number of seconds a response
stays fresh. An ETag is a fingerprint of the body, so a client can ask "has
this changed?" with If-None-Match instead of downloading the body again.

## Options

| Flag | Default | Meaning |
| --- | --- | --- |
| --method | HEAD | HTTP verb used for each probe |
| --timeout | 8000 | per request timeout in milliseconds |
| --concurrency | 4 | how many requests run at the same time |
| --json | off | print the full report as JSON |
| -h, --help | | print usage |

Exit codes: 0 when at least one URL answered, 1 when every probe failed or the
file had no URLs, 2 when the arguments or the file could not be read.

## JSON output

node --experimental-strip-types src/cli.ts urls.txt --json

Each entry has url, status, cacheControl, directives, ageSeconds,
remainingSeconds, validators and error.

## Project layout

src/cache.ts    header parsing, URL list reading, report formatting
src/probe.ts    fetch calls and the small concurrency pool
src/cli.ts      argument parsing and the entry point
tests/          node:test suites

## Development and tests

npm test
# same as: node --experimental-strip-types --test tests/

No dependencies are installed, so there is no node_modules and nothing to
audit. Everything uses the built-in fetch, fs and test runner.

## Troubleshooting

If every line says "error: fetch failed", the host may refuse HEAD requests;
try --method GET. Slow origins may also need a larger --timeout than the
default 8000 ms.

## Limitations

Only the standard Cache-Control directives are read. CDN specific headers such
as Surrogate-Control and CDN-Cache-Control are reported as raw text, not parsed.
The tool does not follow meta refresh or service worker rules.

## License

MIT. See LICENSE for the full text.
