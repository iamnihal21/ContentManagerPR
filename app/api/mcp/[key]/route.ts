import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import { portalServer } from "@/lib/studio/connector";
import { connectorWorkspace } from "@/lib/studio/delivery";

// The claude.ai connector endpoint: https://<portal>/api/mcp/<connector key>. The key in the address is the only
// credential (claude.ai custom connectors call it from Anthropic's servers, without a portal login), so a wrong or
// revoked key gets a plain 404. Each request gets a fresh, stateless server: nothing is kept between calls.

export const dynamic = "force-dynamic";

async function handle(request: Request, { params }: RouteContext<"/api/mcp/[key]">) {
  const { key } = await params;
  const workspaceId = await connectorWorkspace(key).catch(() => null);
  if (!workspaceId) return Response.json({ error: "Not found." }, { status: 404, headers: { "Cache-Control": "no-store" } });
  const transport = new WebStandardStreamableHTTPServerTransport({ sessionIdGenerator: undefined, enableJsonResponse: true });
  const server = portalServer(workspaceId);
  await server.connect(transport);
  try {
    return await transport.handleRequest(request);
  } finally {
    // The JSON answer is complete once handleRequest returns.
    void server.close();
  }
}

export { handle as GET, handle as POST, handle as DELETE };
