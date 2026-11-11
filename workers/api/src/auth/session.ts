export function createDevSession(env: { AUTH_MODE?: string; ENVIRONMENT?: string }): { workspaceId: string } {
  if (env.AUTH_MODE === "dev" && env.ENVIRONMENT === "production") {
    throw new Error("dev session is not available in production");
  }
  if (env.AUTH_MODE !== "dev") {
    throw new Error("Sign-in is not configured.");
  }
  return { workspaceId: "dev-workspace" };
}
