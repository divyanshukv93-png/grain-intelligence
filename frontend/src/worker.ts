
interface Env {
  ASSETS: {
    fetch(request: Request): Promise<Response>;
  };
  WEATHER_PROXY_SECRET: string;
}

interface WorkerExecutionContext {
  waitUntil(promise: Promise<unknown>): void;
}

interface EdgeCache {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
}

interface WorkerCacheStorage {
  default: EdgeCache;
}

function jsonResponse(
  data: unknown,
  status = 200,
  cacheStatus?: string,
): Response {
  const headers = new Headers({
    "Content-Type": "application/json",
    "Cache-Control": "no-store",
  });

  if (cacheStatus) {
    headers.set("X-Weather-Cache", cacheStatus);
  }

  return new Response(JSON.stringify(data), { status, headers });
}

function validCoordinates(url: URL): boolean {
  const lat = Number(url.searchParams.get("latitude"));
  const lon = Number(url.searchParams.get("longitude"));

  return (
    Number.isFinite(lat) &&
    Number.isFinite(lon) &&
    lat >= -90 &&
    lat <= 90 &&
    lon >= -180 &&
    lon <= 180
  );
}

async function handleWeatherProxy(
  request: Request,
  env: Env,
  ctx: WorkerExecutionContext,
  url: URL,
): Promise<Response> {
  const isWeather = url.pathname.endsWith("/weather");
  const provider = isWeather ? "weather" : "air-quality";

  if (request.method !== "GET") {
    return jsonResponse({ detail: "Method not allowed." }, 405);
  }

  if (!env.WEATHER_PROXY_SECRET) {
    console.error(`[environment:${provider}] Proxy secret missing`);
    return jsonResponse({ detail: "Proxy secret is not configured." }, 503);
  }

  const suppliedSecret =
    request.headers.get("X-Weather-Proxy-Secret") || "";

  if (suppliedSecret !== env.WEATHER_PROXY_SECRET) {
    console.warn(`[environment:${provider}] Unauthorized request`);
    return jsonResponse({ detail: "Unauthorized." }, 401);
  }

  if (!validCoordinates(url)) {
    return jsonResponse({ detail: "Invalid coordinates." }, 422);
  }

  const latitude = url.searchParams.get("latitude")!;
  const longitude = url.searchParams.get("longitude")!;

  const upstreamUrl = new URL(
    isWeather
      ? "https://api.open-meteo.com/v1/forecast"
      : "https://air-quality-api.open-meteo.com/v1/air-quality",
  );

  upstreamUrl.searchParams.set("latitude", latitude);
  upstreamUrl.searchParams.set("longitude", longitude);
  upstreamUrl.searchParams.set("timezone", "auto");

  if (isWeather) {
    upstreamUrl.searchParams.set(
      "current",
      "temperature_2m,relative_humidity_2m,apparent_temperature,precipitation,rain,wind_speed_10m,surface_pressure",
    );
    upstreamUrl.searchParams.set(
      "hourly",
      "temperature_2m,relative_humidity_2m,precipitation,wind_speed_10m",
    );
    upstreamUrl.searchParams.set("past_days", "1");
    upstreamUrl.searchParams.set("forecast_days", "1");
  } else {
    upstreamUrl.searchParams.set(
      "current",
      "pm10,pm2_5,carbon_monoxide,nitrogen_dioxide,ozone,us_aqi,european_aqi",
    );
  }

  const cacheKeyUrl = new URL(url.origin);
  cacheKeyUrl.pathname = url.pathname;
  cacheKeyUrl.searchParams.set("latitude", latitude);
  cacheKeyUrl.searchParams.set("longitude", longitude);

  const cacheKey = new Request(cacheKeyUrl.toString());
  const cache = (caches as unknown as WorkerCacheStorage).default;

  try {
    const cached = await cache.match(cacheKey);

    if (cached) {
      console.log(`[environment:${provider}] Cache HIT`);

      const headers = new Headers(cached.headers);
      headers.set("X-Weather-Cache", "HIT");

      return new Response(cached.body, {
        status: cached.status,
        headers,
      });
    }

    console.log(`[environment:${provider}] Cache MISS; requesting provider`);

    const upstreamResponse = await fetch(upstreamUrl.toString(), {
      method: "GET",
      headers: { Accept: "application/json" },
    });

    console.log(
      `[environment:${provider}] Open-Meteo HTTP ${upstreamResponse.status}`,
    );

    if (!upstreamResponse.ok) {
      return jsonResponse(
        {
          detail:
            upstreamResponse.status === 429
              ? "Open-Meteo rate limit reached."
              : "Environmental provider request failed.",
        },
        upstreamResponse.status === 429 ? 429 : 502,
      );
    }

    const data: unknown = await upstreamResponse.json();
    const response = jsonResponse(data, 200, "MISS");

    // Cache API freshness: 15 minutes for weather, 30 minutes for air quality.
    const ttl = isWeather ? 900 : 1800;

    const cacheHeaders = new Headers(response.headers);
    cacheHeaders.set("Cache-Control", `public, max-age=${ttl}`);

    const cacheableResponse = new Response(response.body, {
      status: 200,
      headers: cacheHeaders,
    });

    ctx.waitUntil(
      cache.put(cacheKey, cacheableResponse.clone()).then(
        () => {
          console.log(`[environment:${provider}] Cache stored; TTL ${ttl}s`);
        },
        (error: unknown) => {
          console.error(`[environment:${provider}] Cache write failed`, error);
        },
      ),
    );

    return cacheableResponse;
  } catch (error) {
    console.error(`[environment:${provider}] Proxy error`, error);

    return jsonResponse(
      { detail: "Environmental provider is temporarily unavailable." },
      502,
    );
  }
}

export default {
  async fetch(
    request: Request,
    env: Env,
    ctx: WorkerExecutionContext,
  ): Promise<Response> {
    const url = new URL(request.url);

    if (
      url.pathname === "/internal/environment/weather" ||
      url.pathname === "/internal/environment/air-quality"
    ) {
      return handleWeatherProxy(request, env, ctx, url);
    }

    if (url.pathname === "/api" || url.pathname.startsWith("/api/")) {
      const upstreamUrl = new URL(request.url);

      upstreamUrl.protocol = "https:";
      upstreamUrl.hostname = "grain-intelligence.onrender.com";
      upstreamUrl.port = "";

      return fetch(new Request(upstreamUrl.toString(), request));
    }

    return env.ASSETS.fetch(request);
  },
};
