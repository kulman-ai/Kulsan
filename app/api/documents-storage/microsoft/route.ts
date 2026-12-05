import { SignJWT, jwtVerify } from "jose";
import { NextRequest, NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth/server";
import { microsoftSharepointOAuthProvider } from "@/lib/oauth/providers/microsoft-sharepoint";
import { getMicrosoftAccess } from "@/lib/storage/microsoft-tokens";

const graphOrigin = "https://graph.microsoft.com";
const audience = "microsoft-documents";
type View = "onedrive" | "sites" | "libraries" | "library";

type GraphEntry = {
  id: string;
  name?: string;
  displayName?: string;
  webUrl?: string;
  folder?: object;
  lastModifiedDateTime?: string;
  size?: number;
};

function isView(value: unknown): value is View {
  return value === "onedrive" || value === "sites" || value === "libraries" || value === "library";
}

function identifier(value: string | null) {
  return value && /^[a-z\d!,._-]{1,512}$/i.test(value) && value !== "." && value !== ".."
    ? encodeURIComponent(value)
    : null;
}

function collectionUrl(view: View, params: URLSearchParams) {
  const folder = identifier(params.get("folder"));
  if (params.has("folder") && !folder) return null;

  if (view === "sites") {
    const query = params.get("q")?.trim();
    if (!query || query.length > 100) return null;
    const url = new URL("/v1.0/sites", graphOrigin);
    url.searchParams.set("search", query);
    return url;
  }

  if (view === "libraries") {
    const site = identifier(params.get("site"));
    return site ? new URL(`/v1.0/sites/${site}/drives`, graphOrigin) : null;
  }

  const drive = view === "library" ? identifier(params.get("drive")) : null;
  if (view === "library" && !drive) return null;
  const drivePath = drive ? `drives/${drive}` : "me/drive";
  const folderPath = folder ? `items/${folder}` : "root";
  const url = new URL(`/v1.0/${drivePath}/${folderPath}/children`, graphOrigin);
  url.searchParams.set("$select", "id,name,webUrl,folder,lastModifiedDateTime,size");
  url.searchParams.set("$top", "50");
  return url;
}

function graphLink(value: string) {
  try {
    const url = new URL(value);
    return url.origin === graphOrigin && !url.username && !url.password && url.pathname.startsWith("/v1.0/")
      ? url
      : null;
  } catch {
    return null;
  }
}

function cursorKey() {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) throw new Error("Missing session secret");
  return new TextEncoder().encode(secret);
}

async function readCursor(cursor: string, userId: string) {
  if (cursor.length > 8000) return null;
  try {
    const { payload } = await jwtVerify(cursor, cursorKey(), {
      algorithms: ["HS256"], audience, subject: userId,
    });
    const url = typeof payload.link === "string" ? graphLink(payload.link) : null;
    return url && isView(payload.view) ? { url, view: payload.view } : null;
  } catch {
    return null;
  }
}

async function makeCursor(value: unknown, userId: string, view: View) {
  if (typeof value !== "string" || !graphLink(value)) return null;
  return new SignJWT({ link: value, view })
    .setProtectedHeader({ alg: "HS256" })
    .setAudience(audience)
    .setSubject(userId)
    .setExpirationTime("15m")
    .sign(cursorKey());
}

function openUrl(value: string | undefined) {
  if (!value) return null;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : null;
  } catch {
    return null;
  }
}

function graphRequest(url: URL, token: string) {
  return fetch(url, {
    headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
    cache: "no-store",
    redirect: "error",
    signal: AbortSignal.timeout(10_000),
  });
}

function reply(body: unknown, status = 200) {
  return NextResponse.json(body, { status, headers: { "Cache-Control": "private, no-store" } });
}

export async function GET(request: NextRequest) {
  const user = await getCurrentUser();
  if (!user) return reply({ code: "unauthorized" }, 401);

  const params = request.nextUrl.searchParams;
  const cursor = params.get("cursor");
  const requestedView = params.get("view") ?? "onedrive";
  const next = cursor ? await readCursor(cursor, user.userId) : null;
  const view = next?.view ?? requestedView;
  if (!isView(view) || (cursor && !next)) return reply({ code: "invalid_request" }, 400);
  const url = next?.url ?? collectionUrl(view, params);
  if (!url) return reply({ code: "invalid_request" }, 400);

  try {
    const config = await microsoftSharepointOAuthProvider.getConfiguration("production");
    if (!config?.isActive) return reply({ code: "not_configured" }, 503);
    const access = await getMicrosoftAccess(user.userId, config);
    if (access.status !== "connected") return reply({ code: access.status }, 409);

    let response = await graphRequest(url, access.token);
    if (response.status === 401) {
      const token = await access.refresh();
      if (token) response = await graphRequest(url, token);
    }

    if (response.status === 401) return reply({ code: "reconnect" }, 409);
    if (response.status === 403) return reply({ code: "forbidden" }, 403);
    if (response.status === 404) return reply({ code: "not_found" }, 404);
    if (response.status === 429) return reply({ code: "rate_limited" }, 429);
    if (!response.ok) return reply({ code: "unavailable" }, 502);

    const data: { value?: GraphEntry[]; "@odata.nextLink"?: string } = await response.json();
    if (!Array.isArray(data.value)) return reply({ code: "unavailable" }, 502);
    const items = data.value.flatMap((entry) => {
      const name = entry.name || entry.displayName;
      if (typeof name !== "string" || typeof entry.id !== "string") return [];
      return [{
        id: entry.id,
        name,
        kind: view === "sites" ? "site" : view === "libraries" ? "library" : entry.folder ? "folder" : "file",
        url: openUrl(entry.webUrl),
        modifiedAt: entry.lastModifiedDateTime ?? null,
        size: entry.size ?? null,
      }];
    });
    return reply({ items, cursor: await makeCursor(data["@odata.nextLink"], user.userId, view) });
  } catch {
    return reply({ code: "unavailable" }, 502);
  }
}
