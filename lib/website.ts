import { safeFetch, BlockedUrlError } from "@/lib/safeFetch";

const CHECK_TIMEOUT_MS = 12_000;

/**
 * Turn what someone typed ("acme.com", "https://www.acme.com/") into the
 * address their site really lives at. Redirects are followed first because the
 * crawler stays on one host: starting from acme.com when every page is on
 * www.acme.com would find nothing.
 */
export async function findWebsite(
  typed: string
): Promise<{ url: string; domain: string } | { error: string }> {
  const candidates = /^https?:\/\//i.test(typed)
    ? [typed]
    : [`https://${typed}`, `http://${typed}`];

  let error = "We couldn't reach that website. Check the address and try again.";
  for (const candidate of candidates) {
    try {
      const res = await safeFetch(candidate, {
        timeoutMs: CHECK_TIMEOUT_MS,
        maxRedirects: 5,
        headers: { "User-Agent": "AskMeAnythingBot/1.0 (+crawler)" },
      });
      if (!res.ok) {
        error = `That website answered with an error (HTTP ${res.status}), so we can't read it.`;
        continue;
      }
      if (!(res.headers.get("content-type") ?? "").includes("text/html")) {
        error = "That address isn't a web page. Enter your website's homepage.";
        continue;
      }
      return { url: res.url, domain: new URL(res.url).host.replace(/^www\./, "") };
    } catch (err) {
      if (err instanceof BlockedUrlError) {
        error = "Enter the address of a public website, like example.com.";
      }
    }
  }
  return { error };
}
