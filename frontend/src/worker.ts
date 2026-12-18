interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    // Forward all API requests to the FastAPI backend.
    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const upstreamUrl = new URL(request.url);
      upstreamUrl.protocol = "https:";
      upstreamUrl.hostname = "grain-intelligence.onrender.com";
      upstreamUrl.port = "";

      const proxyRequest = new Request(upstreamUrl.toString(), request);

      return fetch(proxyRequest);
    }

    // Serve the React frontend and its SPA routes.
    return env.ASSETS.fetch(request);
  },
};
