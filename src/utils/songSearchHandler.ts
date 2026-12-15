/**
 * Song Search Handler for Chat Bot
 * Detects song requests and integrates with music service
 */

import { musicService, type MusicTrack } from "./musicService";

export interface SongSearchResult {
  found: boolean;
  tracks: MusicTrack[];
  query: string;
  message: string;
}

class SongSearchHandler {
  /**
   * Detect if user message is a song request
   */
  isSongRequest(message: string): boolean {
    const songKeywords = [
      "play",
      "song",
      "music",
      "listen",
      "track",
      "tune",
      "beat",
      "artist",
      "album",
      "playlist",
    ];

    const lowerMessage = message.toLowerCase();

    // Check if message contains song-related keywords
    return songKeywords.some((keyword) => lowerMessage.includes(keyword));
  }

  /**
   * Extract song query from user message
   */
  extractSongQuery(message: string): string | null {
    const patterns = [
      /play\s+(?:the\s+)?song\s+"?([^"]+)"?/i,
      /play\s+(?:the\s+)?"?([^"]+)"?/i,
      /(?:play|listen to|search for)\s+(?:the\s+)?(?:song|music|track|tune)\s+"?([^"]+)"?/i,
      /(?:play|listen to)\s+"?([^"]+)"?/i,
      /search\s+(?:for\s+)?(?:the\s+)?song\s+"?([^"]+)"?/i,
    ];

    for (const pattern of patterns) {
      const match = message.match(pattern);
      if (match && match[1]) {
        return match[1].trim();
      }
    }

    return null;
  }

  /**
   * Handle song request from user message
   */
  async handleSongRequest(message: string): Promise<SongSearchResult> {
    const query = this.extractSongQuery(message);

    if (!query) {
      return {
        found: false,
        tracks: [],
        query: "",
        message: "Could not extract song details from your request.",
      };
    }

    try {
      const tracks = await musicService.searchSongs(query, 5);

      if (tracks.length === 0) {
        return {
          found: false,
          tracks: [],
          query,
          message: `Sorry, I couldn't find the song "${query}". Try searching for a different song.`,
        };
      }

      return {
        found: true,
        tracks,
        query,
        message: `Found ${tracks.length} song(s) for "${query}". You can click on any song to play it!`,
      };
    } catch (error) {
      console.error("Error handling song request:", error);
      return {
        found: false,
        tracks: [],
        query,
        message: "Sorry, there was an error searching for songs. Please try again.",
      };
    }
  }

  /**
   * Format tracks for display in chat
   */
  formatTracksForDisplay(tracks: MusicTrack[]): string {
    if (tracks.length === 0) return "No tracks found.";

    return (
      "Found the following songs:\n\n" +
      tracks
        .map((track, index) => `${index + 1}. "${track.title}" by ${track.artist}`)
        .join("\n")
    );
  }

  /**
   * Play a specific track by ID
   */
  async playTrackById(trackId: string, tracks: MusicTrack[]): Promise<boolean> {
    const track = tracks.find((t) => t.id === trackId);

    if (!track) {
      console.error(`Track with ID ${trackId} not found`);
      return false;
    }

    try {
      await musicService.playTrack(track);
      return true;
    } catch (error) {
      console.error("Error playing track:", error);
      return false;
    }
  }

  /**
   * Stop current playback
   */
  stopPlayback(): void {
    musicService.stop();
  }

  /**
   * Get current playback state
   */
  getPlaybackState() {
    return musicService.getState();
  }
}

// Export singleton instance
export const songSearchHandler = new SongSearchHandler();
