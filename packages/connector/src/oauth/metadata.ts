/**
 * Discovery: the protected resource metadata (RFC 9728) at `/.well-known/oauth-protected-resource[/mcp]`, `resource` exactly the
 * MCP URL the student typed, and the authorization server metadata (RFC 8414). Both CIMD and DCR are offered: CIMD for clients
 * that publish a metadata document, DCR for those that know only registration. Public, cacheable for an hour, any origin.
 */
import { jsonResponse, type HttpRequest, type HttpResponse } from "../http";
import { SCOPE } from "./authorize";
import { serverOf } from "./params";

const PUBLIC = { "cache-control": "public, max-age=3600", "access-control-allow-origin": "*" };

/** RFC 9728 §5.1: where a 401 points to start sign-in. */
export const resourceMetadataUrl = (issuer: string): string => `${issuer}/.well-known/oauth-protected-resource/mcp`;

export function protectedResource(request: HttpRequest): HttpResponse {
  const { issuer, resource } = serverOf(request);
  return jsonResponse(
    200,
    {
      resource,
      authorization_servers: [issuer],
      scopes_supported: [SCOPE],
      bearer_methods_supported: ["header"],
      resource_name: "Studium Autopilot",
    },
    PUBLIC,
  );
}

export function authorizationServer(request: HttpRequest): HttpResponse {
  const { issuer } = serverOf(request);
  return jsonResponse(
    200,
    {
      issuer,
      authorization_endpoint: `${issuer}/authorize`,
      token_endpoint: `${issuer}/token`,
      registration_endpoint: `${issuer}/register`,
      revocation_endpoint: `${issuer}/revoke`,
      scopes_supported: [SCOPE],
      response_types_supported: ["code"],
      response_modes_supported: ["query"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      token_endpoint_auth_methods_supported: ["none"],
      revocation_endpoint_auth_methods_supported: ["none"],
      code_challenge_methods_supported: ["S256"],
      client_id_metadata_document_supported: true,
      authorization_response_iss_parameter_supported: true,
    },
    PUBLIC,
  );
}
