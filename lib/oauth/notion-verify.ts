// Standalone (no BaseOAuthProvider import): lib/services imports this file, and base-provider imports lib/services.
export const NOTION_VERSION = "2022-06-28";

// A fake code still authenticates the client: Notion answers invalid_client (401) only when the ID/secret pair is wrong.
export async function verifyNotionClient(clientId?: string, clientSecret?: string): Promise<{ success: boolean; message: string }> {
  if (!clientId || !clientSecret) {
    return { success: false, message: "Missing Notion Client ID or Client Secret" };
  }
  const basic = Buffer.from(`${clientId}:${clientSecret}`).toString("base64");
  const res = await fetch("https://api.notion.com/v1/oauth/token", {
    method: "POST",
    headers: {
      Authorization: `Basic ${basic}`,
      "Content-Type": "application/json",
      "Notion-Version": NOTION_VERSION,
    },
    body: JSON.stringify({ grant_type: "authorization_code", code: "kulsan-credentials-check" }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (res.status === 401 || data.error === "invalid_client" || data.error === "unauthorized") {
    return { success: false, message: "Notion rejected this Client ID / Client Secret" };
  }
  return { success: true, message: "Notion credentials are valid" };
}
