/** Next.js runs this once when a server instance starts, before it serves requests. */
export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { validateStartupEnv } = await import("./lib/validate-env");
    validateStartupEnv();
  }
}
