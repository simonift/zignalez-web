const SPOTIFY_ARTIST_ID = "0M4ZFfQbpLYiLksk0QyOph";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === "GET" && url.pathname === "/api/catalog") {
      return catalogResponse(env, url);
    }
    if (request.method === "POST" && url.pathname === "/api/catalog/refresh") {
      if (request.headers.get("Authorization") !== `Bearer ${env.REFRESH_TOKEN}`) {
        return new Response("Unauthorized", { status: 401 });
      }
      await synchronize(env);
      return Response.json({ ok: true });
    }
    return new Response("Not found", { status: 404 });
  },

  async scheduled(_, env, ctx) {
    ctx.waitUntil(synchronize(env));
  }
};

async function catalogResponse(env, url) {
  const platform = url.searchParams.get("platform");
  const limit = Math.min(Math.max(Number(url.searchParams.get("limit")) || 30, 1), 100);
  const values = platform ? [platform, limit] : [limit];
  const statement = platform
    ? "SELECT platform, external_id, title, artist, url, image_url, media_type, published_at, views, likes, popularity, rank_score FROM content_items WHERE platform = ? ORDER BY rank_score DESC, published_at DESC LIMIT ?"
    : "SELECT platform, external_id, title, artist, url, image_url, media_type, published_at, views, likes, popularity, rank_score FROM content_items ORDER BY rank_score DESC, published_at DESC LIMIT ?";
  const { results } = await env.CATALOG_DB.prepare(statement).bind(...values).all();
  return Response.json({ items: results }, {
    headers: {
      "Cache-Control": "public, max-age=300, s-maxage=1800",
      "Access-Control-Allow-Origin": env.SITE_ORIGIN || "*"
    }
  });
}

async function synchronize(env) {
  const now = new Date().toISOString();
  const items = [
    ...(await syncSpotify(env, now)),
    ...(await syncTikTok(env, now)),
    ...(await syncInstagram(env, now))
  ];

  for (const item of items) {
    await env.CATALOG_DB.prepare(`
      INSERT INTO content_items (
        id, platform, external_id, title, artist, url, image_url, media_type,
        published_at, views, likes, popularity, rank_score, payload, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(platform, external_id) DO UPDATE SET
        title = excluded.title, artist = excluded.artist, url = excluded.url,
        image_url = excluded.image_url, media_type = excluded.media_type,
        published_at = excluded.published_at, views = excluded.views, likes = excluded.likes,
        popularity = excluded.popularity, rank_score = excluded.rank_score,
        payload = excluded.payload, updated_at = excluded.updated_at
    `).bind(
      `${item.platform}:${item.externalId}`, item.platform, item.externalId, item.title,
      item.artist || null, item.url, item.imageUrl || null, item.mediaType || null,
      item.publishedAt || null, item.views, item.likes, item.popularity, item.rankScore,
      JSON.stringify(item.payload || {}), now
    ).run();
  }
}

async function syncSpotify(env, now) {
  if (!env.SPOTIFY_CLIENT_ID || !env.SPOTIFY_CLIENT_SECRET) return [];
  const token = await spotifyToken(env);
  const albums = await spotifyPages(
    `https://api.spotify.com/v1/artists/${SPOTIFY_ARTIST_ID}/albums?include_groups=album,single&market=CL&limit=50`,
    token
  );
  const tracks = [];
  for (const album of albums) {
    const albumTracks = await spotifyPages(
      `https://api.spotify.com/v1/albums/${album.id}/tracks?market=CL&limit=50`,
      token
    );
    for (const track of albumTracks) {
      const details = await spotifyGet(`https://api.spotify.com/v1/tracks/${track.id}?market=CL`, token);
      const popularity = details.popularity || 0;
      tracks.push({
        platform: "spotify", externalId: track.id, title: track.name,
        artist: track.artists.map((artist) => artist.name).join(", "),
        url: track.external_urls.spotify, imageUrl: album.images[0] && album.images[0].url,
        mediaType: "track", publishedAt: album.release_date, views: 0, likes: 0, popularity,
        rankScore: popularity, payload: { albumId: album.id, albumName: album.name, updatedAt: now }
      });
    }
  }
  return uniqueBy(tracks, (track) => track.externalId);
}

async function syncTikTok(env) {
  if (!env.TIKTOK_ACCESS_TOKEN) return [];
  const videos = await pagedTikToks(env.TIKTOK_ACCESS_TOKEN);
  return videos.map((video) => {
    const views = Number(video.view_count) || 0;
    const likes = Number(video.like_count) || 0;
    return {
      platform: "tiktok", externalId: video.id, title: video.title || "Video de Zignalez",
      url: video.share_url, imageUrl: video.cover_image_url, mediaType: "video",
      publishedAt: video.create_time ? new Date(video.create_time * 1000).toISOString() : null,
      views, likes, popularity: 0, rankScore: views + likes * 20, payload: {}
    };
  });
}

async function syncInstagram(env) {
  if (!env.INSTAGRAM_USER_ID || !env.INSTAGRAM_ACCESS_TOKEN) return [];
  const fields = "id,caption,media_type,media_url,thumbnail_url,permalink,timestamp,like_count";
  const endpoint = `https://graph.instagram.com/${env.INSTAGRAM_USER_ID}/media?fields=${encodeURIComponent(fields)}&access_token=${encodeURIComponent(env.INSTAGRAM_ACCESS_TOKEN)}`;
  const response = await fetch(endpoint);
  if (!response.ok) throw new Error(`Instagram media request failed: ${response.status}`);
  const { data = [] } = await response.json();
  return data.map((media) => {
    const likes = Number(media.like_count) || 0;
    return {
      platform: "instagram", externalId: media.id, title: media.caption ? media.caption.split("\n")[0].slice(0, 120) : "Publicación de Zignalez",
      url: media.permalink, imageUrl: media.thumbnail_url || media.media_url, mediaType: media.media_type,
      publishedAt: media.timestamp, views: 0, likes, popularity: 0, rankScore: likes * 20, payload: {}
    };
  });
}

async function spotifyToken(env) {
  const response = await fetch("https://accounts.spotify.com/api/token", {
    method: "POST",
    headers: {
      "Authorization": `Basic ${btoa(`${env.SPOTIFY_CLIENT_ID}:${env.SPOTIFY_CLIENT_SECRET}`)}`,
      "Content-Type": "application/x-www-form-urlencoded"
    },
    body: "grant_type=client_credentials"
  });
  if (!response.ok) throw new Error(`Spotify token request failed: ${response.status}`);
  return (await response.json()).access_token;
}

async function spotifyGet(url, token) {
  const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
  if (!response.ok) throw new Error(`Spotify request failed: ${response.status}`);
  return response.json();
}

async function spotifyPages(url, token) {
  const items = [];
  while (url) {
    const page = await spotifyGet(url, token);
    items.push(...page.items);
    url = page.next;
  }
  return items;
}

async function pagedTikToks(token) {
  const videos = [];
  let cursor;
  do {
    const response = await fetch("https://open.tiktokapis.com/v2/video/list/?fields=id,title,cover_image_url,share_url,video_description,duration,height,width,create_time,view_count,like_count", {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ max_count: 20, ...(cursor ? { cursor } : {}) })
    });
    if (!response.ok) throw new Error(`TikTok video request failed: ${response.status}`);
    const result = await response.json();
    videos.push(...(result.data && result.data.videos ? result.data.videos : []));
    cursor = result.data && result.data.has_more ? result.data.cursor : null;
  } while (cursor);
  return videos;
}

function uniqueBy(items, key) {
  return [...new Map(items.map((item) => [key(item), item])).values()];
}
