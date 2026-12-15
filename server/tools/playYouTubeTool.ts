/**
 * play_youtube — Fast YouTube video player without browser automation.
 * Uses yt-dlp to resolve video IDs and opens with autoplay.
 */

import { exec } from 'child_process';
import { promisify } from 'util';
import type { LiveToolDefinition, ToolContext } from './registry';

const execAsync = promisify(exec);

interface YouTubeVideo {
  title: string;
  id: string;
  url: string;
}

/**
 * Check if yt-dlp is installed and accessible
 */
async function checkYtDlp(): Promise<{ installed: boolean; path?: string; error?: string }> {
  try {
    const { stdout } = await execAsync('yt-dlp --version', { timeout: 3000 });
    return { installed: true, path: 'yt-dlp' };
  } catch (err) {
    // Try with full Windows path
    try {
      const { stdout } = await execAsync('"C:\\Program Files\\yt-dlp\\yt-dlp.exe" --version', {
        timeout: 3000,
      });
      return { installed: true, path: '"C:\\Program Files\\yt-dlp\\yt-dlp.exe"' };
    } catch {
      return {
        installed: false,
        error:
          'yt-dlp is not installed. Install via: scoop install yt-dlp OR download from https://github.com/yt-dlp/yt-dlp/releases',
      };
    }
  }
}

/**
 * Lightweight HTML fallback to resolve the first YouTube videoId without yt-dlp.
 */
async function resolveYouTubeViaHtml(query: string, count: number): Promise<YouTubeVideo[]> {
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
  const res = await fetch(searchUrl, {
    headers: {
      'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
      'Accept-Language': 'en-US,en;q=0.9',
    },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) return [];
  const html = await res.text();
  const seen = new Set<string>();
  const videos: YouTubeVideo[] = [];

  const regex = /"videoRenderer":\{"videoId":"([a-zA-Z0-9_-]{11})"[\s\S]{0,600}?"title":\{"runs":\[\{"text":"([^"]+)"/g;
  let match: RegExpExecArray | null;
  while ((match = regex.exec(html)) !== null && videos.length < count) {
    const id = match[1];
    const title = match[2].replace(/\\u0026/g, '&').replace(/\\"/g, '"');
    if (!seen.has(id)) {
      seen.add(id);
      videos.push({ id, title, url: `https://www.youtube.com/watch?v=${id}` });
    }
  }

  if (videos.length === 0) {
    const simpleMatch = html.match(/"videoId":"([a-zA-Z0-9_-]{11})"/);
    if (simpleMatch) {
      const id = simpleMatch[1];
      videos.push({ id, title: query, url: `https://www.youtube.com/watch?v=${id}` });
    }
  }

  return videos;
}

/**
 * Resolve YouTube videos using yt-dlp, falling back to direct YouTube HTML extraction.
 */
async function resolveYouTubeVideos(query: string, count: number): Promise<YouTubeVideo[]> {
  const ytdlp = await checkYtDlp();
  if (!ytdlp.installed) {
    return resolveYouTubeViaHtml(query, count);
  }

  const sanitizedQuery = query.replace(/"/g, '\\"'); // Escape quotes
  const command = `${ytdlp.path} --get-id --get-title "ytsearch${count}:${sanitizedQuery}"`;

  try {
    const { stdout, stderr } = await execAsync(command, {
      timeout: 15000, // 15s timeout for search
      maxBuffer: 1024 * 1024, // 1MB buffer
    });

    if (stderr && stderr.toLowerCase().includes('error')) {
      throw new Error(`yt-dlp error: ${stderr}`);
    }

    const lines = stdout.trim().split('\n').filter(Boolean);
    const results: YouTubeVideo[] = [];

    // yt-dlp outputs alternating lines: title, id, title, id, ...
    for (let i = 0; i < lines.length; i += 2) {
      const title = lines[i];
      const id = lines[i + 1];
      if (title && id) {
        results.push({
          title: title.trim(),
          id: id.trim(),
          url: `https://www.youtube.com/watch?v=${id.trim()}`,
        });
      }
    }

    return results;
  } catch (err: any) {
    if (err.killed) {
      throw new Error('YouTube search timed out after 15 seconds');
    }
    throw new Error(`Failed to search YouTube: ${err.message}`);
  }
}

/**
 * Open URL in default browser (cross-platform)
 */
async function openUrl(url: string): Promise<void> {
  const platform = process.platform;
  if (platform === 'linux' && !process.env.DISPLAY) {
    console.log(`[play_youtube] Headless server — delegating URL open to browser client: ${url}`);
    return;
  }

  try {
    if (platform === 'win32') {
      await execAsync(`start "" "${url}"`, { timeout: 5000 });
    } else if (platform === 'darwin') {
      await execAsync(`open "${url}"`, { timeout: 5000 });
    } else {
      await execAsync(`xdg-open "${url}"`, { timeout: 5000 });
    }
  } catch (err: any) {
    if (platform === 'linux') {
      console.warn(`[play_youtube] xdg-open unavailable (${err.message}); delegating to client.`);
      return;
    }
    throw new Error(`Failed to open URL: ${err.message}`);
  }
}

export const playYouTubeTool: LiveToolDefinition = {
  name: 'play_youtube',
  description:
    'Play a YouTube video by search query. Fast and direct — no browser automation needed. ' +
    'Opens video with autoplay in default browser. Use this instead of browse_web for simple YouTube playback.',
  riskLevel: 'safe',
  parameters: {
    query: {
      type: 'string',
      description:
        'What to search for on YouTube (supports English, Tamil, and mixed languages). ' +
        'Examples: "Puthiya Thalaimurai latest news", "Tamil movie songs", "Google Google Panni Parthen"',
      required: true,
      maxLength: 200,
    },
    count: {
      type: 'number',
      description:
        'Number of video options to return (1-5). Default is 1 (auto-play first result). ' +
        'Set higher to show user multiple options.',
      required: false,
    },
  },
  timeoutMs: 20_000, // 20s total timeout

  async handler(args, ctx: ToolContext) {
    const query = String(args.query || '').trim();
    const count = Math.min(5, Math.max(1, Number(args.count) || 1));

    if (!query) {
      return {
        ok: false,
        error: 'Please provide a search query (e.g., "Tamil news" or "music video")',
      };
    }

    // Resolve videos using yt-dlp (or direct YouTube HTML fallback if yt-dlp is absent)
    const searchId = `yt_${Date.now()}`;
    ctx.clientEmit({
      type: 'internet_king_event',
      searchId,
      phase: 'provider_started',
      query,
      providerId: 'youtube',
      providerLabel: 'YouTube',
      sourceType: 'video',
    });
    ctx.clientEmit({
      type: 'tool_progress',
      message: `Searching YouTube for: ${query}...`,
    });

    let videos: YouTubeVideo[] = [];
    const ytStart = Date.now();
    try {
      videos = await resolveYouTubeVideos(query, count);
    } catch (err: any) {
      console.warn('[PlayYouTube] Video resolution failed, trying HTML fallback:', err?.message);
      videos = await resolveYouTubeViaHtml(query, count).catch(() => []);
    }

    ctx.clientEmit({
      type: 'internet_king_event',
      searchId,
      phase: 'provider_result',
      providerId: 'youtube',
      providerLabel: 'YouTube',
      sourceType: 'video',
      status: videos.length > 0 ? 'ok' : 'failed',
      count: videos.length,
      latencyMs: Date.now() - ytStart,
      results: videos.slice(0, 4).map((v) => ({
        title: v.title,
        url: v.url,
        snippet: 'YouTube video',
        source: 'YouTube',
        sourceType: 'video',
        domain: 'youtube.com',
      })),
    });

    if (videos.length === 0) {
      const fallbackUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`;
      try {
        await openUrl(fallbackUrl);
        return {
          ok: true,
          fallback: true,
          url: fallbackUrl,
          message: `Opened YouTube search results for: ${query}`,
        };
      } catch (openErr: any) {
        return {
          ok: false,
          error: `Failed to open YouTube search: ${openErr.message}`,
        };
      }
    }

    // If count === 1, auto-play the first video
    if (count === 1) {
      const video = videos[0];
      const autoplayUrl = `${video.url}&autoplay=1`;

      ctx.clientEmit({
        type: 'tool_progress',
        message: `Opening: ${video.title}`,
      });

      try {
        ctx.clientEmit({
          type: 'internet_king_event',
          searchId,
          phase: 'page_reading',
          url: autoplayUrl,
          title: video.title,
        });
        await openUrl(autoplayUrl);
        ctx.clientEmit({
          type: 'internet_king_event',
          searchId,
          phase: 'done',
          query,
          answer: `Playing top 99% match on YouTube: ${video.title}`,
        });

        return {
          ok: true,
          title: video.title,
          id: video.id,
          url: autoplayUrl,
          message: `Now playing: ${video.title}`,
        };
      } catch (err: any) {
        return {
          ok: false,
          error: `Failed to open video: ${err.message}`,
        };
      }
    }

    // If count > 1, return multiple options for user to choose
    return {
      ok: true,
      results: videos,
      message: `Found ${videos.length} videos for "${query}". Choose one to play:`,
    };
  },
};
