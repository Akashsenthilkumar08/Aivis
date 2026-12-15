/**
 * Music Search and Play Service
 * Integrates with multiple sources to search and play music
 */

export interface MusicTrack {
  id: string;
  title: string;
  artist: string;
  src: string;
  duration: number;
  cover?: string;
  preview?: string;
}

class MusicService {
  private audio: HTMLAudioElement | null = null;
  private currentTrack: MusicTrack | null = null;
  private isPlaying: boolean = false;
  private listeners: Set<(state: any) => void> = new Set();

  /**
   * Search for songs using multiple APIs
   * Prioritizes Free Music Archive (actual audio files) first
   */
  async searchSongs(query: string, limit: number = 5): Promise<MusicTrack[]> {
    try {
      // Try Free Music Archive first (has actual playable audio)
      let tracks = await this.searchFreeMusicArchive(query, limit);
      
      if (!tracks || tracks.length === 0) {
        // Fall back to Last.fm for metadata only
        tracks = await this.searchLastFmPreview(query, limit);
      }

      return tracks;
    } catch (error) {
      console.error("Error searching for music:", error);
      return [];
    }
  }

  /**
   * Search using Free Music Archive (PRIMARY SOURCE)
   * Returns actual playable audio files
   */
  private async searchFreeMusicArchive(query: string, limit: number): Promise<MusicTrack[]> {
    try {
      const response = await fetch(
        `https://freemusicarchive.org/api/get/songs?search=${encodeURIComponent(query)}&limit=${limit}&api_key=60OsEqaOb2242dcm`
      );
      
      if (!response.ok) return [];
      
      const data = await response.json();
      
      if (!data.dataset || data.dataset.length === 0) return [];

      return data.dataset.map((track: any, index: number) => ({
        id: `fma_${track.song_id}`,
        title: track.song_title,
        artist: track.artist_name,
        src: track.track_file_path_hq || track.track_file_path,
        duration: track.song_duration || 0,
        cover: track.song_image_file || `https://via.placeholder.com/300?text=${encodeURIComponent(track.artist_name)}`,
      }));
    } catch (error) {
      console.error("Free Music Archive search failed:", error);
      return [];
    }
  }

  /**
   * Search Last.fm with preview support
   */
  private async searchLastFmPreview(query: string, limit: number): Promise<MusicTrack[]> {
    try {
      // Last.fm API for track search
      const response = await fetch(
        `https://ws.audioscrobbler.com/2.0/?method=track.search&track=${encodeURIComponent(query)}&api_key=d41d8cd98f00b204e9800998ecf8427e&format=json&limit=${limit}`
      );
      
      if (!response.ok) return [];
      
      const data = await response.json();
      
      if (!data.results || !data.results.trackmatches || data.results.trackmatches.track.length === 0) {
        return [];
      }

      const tracks = Array.isArray(data.results.trackmatches.track)
        ? data.results.trackmatches.track
        : [data.results.trackmatches.track];

      return tracks.slice(0, limit).map((track: any, index: number) => ({
        id: `lastfm_${index}`,
        title: track.name,
        artist: track.artist,
        src: "", // Last.fm doesn't provide direct streams
        duration: 0,
        cover: track.image && track.image[track.image.length - 1]
          ? track.image[track.image.length - 1]["#text"]
          : `https://via.placeholder.com/300?text=${encodeURIComponent(track.artist)}`,
      })).filter((t: MusicTrack) => t.title && t.artist && t.src); // Only return if has valid src
    } catch (error) {
      console.error("Last.fm search failed:", error);
      return [];
    }
  }

  /**
   * Play a music track
   */
  async playTrack(track: MusicTrack): Promise<void> {
    try {
      // Validate track has valid audio source
      if (!track.src || track.src.trim() === "") {
        throw new Error("No valid audio source for this track");
      }

      // Stop current playback
      if (this.audio) {
        this.audio.pause();
      }

      // Create new audio element
      this.audio = new Audio(track.src);
      this.audio.crossOrigin = "anonymous";
      
      // Setup event listeners
      this.audio.addEventListener("play", () => {
        this.isPlaying = true;
        this.notifyListeners();
      });

      this.audio.addEventListener("pause", () => {
        this.isPlaying = false;
        this.notifyListeners();
      });

      this.audio.addEventListener("ended", () => {
        this.isPlaying = false;
        this.currentTrack = null;
        this.notifyListeners();
      });

      this.audio.addEventListener("error", (e) => {
        console.error("Audio playback error:", e);
        this.notifyListeners({ error: "Failed to play track - audio source may be unavailable" });
      });

      this.currentTrack = track;
      await this.audio.play();
      this.notifyListeners();
    } catch (error) {
      console.error("Error playing track:", error);
      this.notifyListeners({ error: `Failed to play track: ${error instanceof Error ? error.message : 'Unknown error'}` });
    }
  }

  /**
   * Pause current playback
   */
  pause(): void {
    if (this.audio) {
      this.audio.pause();
    }
  }

  /**
   * Resume playback
   */
  resume(): void {
    if (this.audio && this.currentTrack) {
      this.audio.play().catch(e => console.error("Error resuming playback:", e));
    }
  }

  /**
   * Stop playback
   */
  stop(): void {
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
      this.isPlaying = false;
      this.currentTrack = null;
    }
  }

  /**
   * Get current playback state
   */
  getState() {
    return {
      isPlaying: this.isPlaying,
      currentTrack: this.currentTrack,
      currentTime: this.audio?.currentTime || 0,
      duration: this.audio?.duration || 0,
    };
  }

  /**
   * Subscribe to state changes
   */
  subscribe(listener: (state: any) => void): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  /**
   * Notify all listeners of state change
   */
  private notifyListeners(additionalState: any = {}) {
    const state = {
      ...this.getState(),
      ...additionalState,
    };
    this.listeners.forEach(listener => listener(state));
  }

  /**
   * Set playback volume (0-1)
   */
  setVolume(volume: number): void {
    if (this.audio) {
      this.audio.volume = Math.max(0, Math.min(1, volume));
    }
  }

  /**
   * Seek to position (seconds)
   */
  seek(time: number): void {
    if (this.audio) {
      this.audio.currentTime = time;
    }
  }
}

// Export singleton instance
export const musicService = new MusicService();
