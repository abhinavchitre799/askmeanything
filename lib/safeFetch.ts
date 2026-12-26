/**
 * HTTP client for URLs supplied by users (crawl targets, custom AI base URLs).
 *
 * Uses node:http(s) rather than fetch so the address check runs on the exact
 * IP the socket connects to. Checking DNS first and then calling fetch would
 * resolve the name twice, letting a hostile DNS server pass the check and then
 * answer with a private address. Redirects are followed here so every hop is
 * checked too.
 */
import http from "node:http";
import https from "node:https";
import { lookup as dnsLookup, type LookupAddress } from "node:dns";
import type { LookupFunction } from "node:net";
import { brotliDecompressSync, gunzipSync, inflateSync } from "node:zlib";
import { allowPrivateCrawlTargets } from "@/lib/env";
import { checkCrawlUrl, isPrivateIp } from "@/lib/ssrfGuard";

export interface SafeFetchOptions {
  timeoutMs: number;
  method?: "GET" | "POST";
  headers?: Record<string, string>;
  body?: string;
  /** Redirect hops to follow. 0 returns the redirect response as is. */
  maxRedirects?: number;
  /** Cap on the response body, compressed and decompressed. */
  maxBytes?: number;
}

export class BlockedUrlError extends Error {}

/** DNS lookup that refuses private addresses at connection time. */
const guardedLookup: LookupFunction = (hostname, options, callback) => {
  dnsLookup(hostname, { ...options, all: true }, (err, result) => {
    if (err) return callback(err, "", 0);
    const addresses = result as LookupAddress[];
    if (
      addresses.length === 0 ||
      (!allowPrivateCrawlTargets() &&
        addresses.some((a) => isPrivateIp(a.address)))
    ) {
      return callback(
        new BlockedUrlError(`${hostname} is not a public address.`),
        "",
        0
      );
    }
    if (options.all) {
      return (
        callback as unknown as (e: null, addrs: LookupAddress[]) => void
      )(null, addresses);
    }
    callback(null, addresses[0].address, addresses[0].family);
  });
};

function decompress(body: Buffer, encoding: string, max: number): Buffer {
  const opts = { maxOutputLength: max };
  if (encoding === "gzip") return gunzipSync(body, opts);
  if (encoding === "br") return brotliDecompressSync(body, opts);
  if (encoding === "deflate") return inflateSync(body, opts);
  return body;
}

function requestOnce(
  url: URL,
  options: SafeFetchOptions,
  signal: AbortSignal,
  maxBytes: number
): Promise<Response> {
  return new Promise((resolve, reject) => {
    const client = url.protocol === "https:" ? https : http;
    const req = client.request(
      url,
      {
        method: options.method ?? "GET",
        headers: {
          "Accept-Encoding": "gzip, br",
          ...options.headers,
          ...(options.body !== undefined
            ? { "Content-Length": String(Buffer.byteLength(options.body)) }
            : {}),
        },
        lookup: guardedLookup,
        signal,
      },
      (res) => {
        const parts: Buffer[] = [];
        let size = 0;
        res.on("data", (part: Buffer) => {
          size += part.length;
          if (size > maxBytes) {
            req.destroy(new Error("Response is too large."));
            return;
          }
          parts.push(part);
        });
        res.on("error", reject);
        res.on("end", () => {
          try {
            const status = res.statusCode ?? 502;
            const encoding = String(res.headers["content-encoding"] ?? "");
            const headers = new Headers();
            for (const name of ["content-type", "location"] as const) {
              const value = res.headers[name];
              if (value) headers.set(name, value);
            }
            const raw = Buffer.concat(parts);
            const body = raw.length
              ? decompress(raw, encoding.toLowerCase(), maxBytes)
              : raw;
            const bodyless = status === 204 || status === 205 || status === 304;
            resolve(
              new Response(bodyless ? null : new Uint8Array(body), {
                status,
                headers,
              })
            );
          } catch (err) {
            reject(err);
          }
        });
      }
    );
    req.on("error", reject);
    req.end(options.body);
  });
}

/** Fetch a user-supplied URL. Throws BlockedUrlError for disallowed targets. */
export async function safeFetch(
  rawUrl: string,
  options: SafeFetchOptions
): Promise<Response> {
  const signal = AbortSignal.timeout(options.timeoutMs);
  const maxBytes = options.maxBytes ?? 5_000_000;
  let url = rawUrl;

  for (let hop = 0; ; hop++) {
    const verdict = await checkCrawlUrl(url);
    if (!verdict.allowed) {
      throw new BlockedUrlError(verdict.reason ?? "This URL is not allowed.");
    }
    const res = await requestOnce(new URL(url), options, signal, maxBytes);
    const location = res.headers.get("location");
    if (res.status < 300 || res.status >= 400 || !location) return res;
    if (hop >= (options.maxRedirects ?? 0)) return res;
    url = new URL(location, url).toString();
  }
}
