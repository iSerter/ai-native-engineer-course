import { OAuthError, OAuthErrorCode, oauthMetadataResponse, requireBearerAuth, type AuthInfo } from "@modelcontextprotocol/server";
import { createRemoteJWKSet, errors, jwtVerify } from "jose";

/** What apps can ask for at Atlas. */
export const ATLAS_SCOPES = ["documents:read", "tasks:draft"];
type SignIn = Parameters<typeof oauthMetadataResponse>[1]["oauthMetadata"];

/** Reads a token of the shop's sign-in service. It checks who signed the token and until when it works, and reports for whom it was made. */
export function tokenReader({ issuer, jwks_uri }: SignIn, server: URL) {
  const keys = createRemoteJWKSet(new URL(String(jwks_uri)), { timeoutDuration: 2_000 });
  return async (token: string): Promise<AuthInfo> => {
    try {
      const { payload } = await jwtVerify(token, keys, { issuer, algorithms: ["ES256"], typ: "at+jwt", requiredClaims: ["sub", "aud", "exp"] });
      return {
        token, clientId: String(payload.client_id), scopes: String(payload.scope ?? "").split(" "), expiresAt: payload.exp!,
        // A token can be for several servers. Report ours if it is one of them, and otherwise the first.
        resource: [payload.aud!].flat().filter((one) => URL.canParse(one)).map((one) => new URL(one)).sort((a, b) => Number(b.href === server.href) - Number(a.href === server.href))[0], extra: { person: payload.sub },
      };
    } catch (error) {
      // If we can't get the keys, it isn't the token's fault. That stays an error, and nobody gets in.
      if (!(error instanceof errors.JOSEError) || error instanceof errors.JWKSTimeout || error.code === "ERR_JOSE_GENERIC") throw error;
      throw new OAuthError(OAuthErrorCode.InvalidToken, "this token doesn't work here");
    }
  };
}

/** The door of an MCP server. It returns who is there, or the answer that sends them to the sign-in. */
export function doorFor(server: URL, signIn: SignIn, scopes: string[]) {
  const about = new URL(`/.well-known/oauth-protected-resource${server.pathname}`, server).href;
  return {
    /** TODO 1: this lets every real token in, also one that was made for another server. Pass `expectedResource`, so that the SDK compares it with the token's `resource`. */
    check: requireBearerAuth({ verifier: { verifyAccessToken: tokenReader(signIn, server) }, resourceMetadataUrl: about }),
    /** Tells apps where to sign in, and what they can ask for. */
    about: (request: Request) => oauthMetadataResponse(request, { oauthMetadata: signIn, resourceServerUrl: server, scopesSupported: scopes }),
  };
}
export type Door = ReturnType<typeof doorFor>;
