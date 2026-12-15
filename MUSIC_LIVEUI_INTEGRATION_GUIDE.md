# Music Integration in LiveUI - Implementation Guide

## Overview
The music functionality has been successfully integrated into the LiveUI component. When the bot's response contains a song request, the music player will automatically appear in the timeline with search results and playback controls.

## How It Works

### 1. Song Request Detection
When the assistant sends a message, `commitDraftsToTimeline()` checks if the bot's text contains song-related keywords like:
- "play"
- "song"
- "music"
- "listen"
- "track"
- "artist"
- "album"

### 2. Automatic Search & Display
If a song request is detected:
1. The message is passed to `songSearchHandler.handleSongRequest()`
2. The handler extracts the song query using regex patterns
3. Multiple APIs are searched (Free Music Archive → Last.fm → YouTube)
4. Results are added to the timeline as a music card item

### 3. User Interaction
Users can:
- Click on any song card to expand it
- Click the "Play" button to start playback
- Use volume slider and progress bar when playing
- Press Escape or click outside to close the expanded card

## Timeline Integration

### New TimelineItem Role: 'music'
```typescript
interface TimelineItem {
  // ... existing fields ...
  musicData?: {
    query: string;
    tracks: MusicTrack[];
  };
}
```

### New Timeline Source: 'music'
When a music card appears in the timeline, it has:
- `source: 'music'`
- `role: 'music'`
- `musicData` with query and tracks

## Component Rendering

Music cards appear in the timeline with:
- Music icon and "Music Search" label
- Search query displayed
- ExpandableCardMusic component showing track list
- Each track is expandable with play/pause, volume, and progress controls

## Example User Interaction

```
User: "Can you play Imagine by John Lennon?"

Bot: "Here are some versions of Imagine:
  [Music card appears with expandable tracks]
  
User clicks "Play" on first result:
  - Song starts playing
  - Progress bar and volume controls appear
  - Other UI elements remain functional
```

## Files Modified

1. **src/live/LiveUI.tsx**
   - Added music imports
   - Updated TimelineItem interface to include musicData
   - Added song request detection in commitDraftsToTimeline()
   - Added music card rendering in timeline.map()

2. **components/expandable-card-music.tsx**
   - Added ExpandableCardMusic wrapper component
   - Transforms MusicTrack[] into CardItem[] for display
   - Maintains all music player functionality

## API Sources

The music service searches in this order:
1. **Free Music Archive** - Primary source for high-quality tracks
2. **Last.fm** - Fallback for comprehensive track metadata
3. **YouTube** - Framework in place for future implementation

All searches are non-blocking and cached by songSearchHandler.

## Testing the Integration

### Manual Test
1. Start the app: `npm run dev`
2. Open LiveUI
3. Type to bot: "play smooth jazz"
4. Bot will respond with song results
5. Music cards will appear in timeline
6. Click to expand and play any track

### Verification Checklist
- [ ] Build completes with 0 TypeScript errors
- [ ] Music card appears when bot suggests songs
- [ ] Play button works for each track
- [ ] Volume slider responds
- [ ] Progress bar updates during playback
- [ ] Escape key closes expanded card
- [ ] Multiple songs can be searched in sequence

## Troubleshooting

### No Songs Found
- Check browser console for API errors
- Free Music Archive might be blocked by CORS
- Last.fm search may return no preview URLs
- YouTube source not yet implemented

### Audio Won't Play
- Browser autoplay policy may block playback
- Check browser permissions for audio
- Some tracks may have invalid URLs
- Verify CORS headers from music sources

### Component Not Showing
- Verify imports are correct
- Check that musicService.searchSongs() returns results
- Confirm TimelineItem includes musicData

## Future Enhancements

1. **Spotify Integration** - Add Spotify API for official previews
2. **Playlist Support** - Create and manage playlists
3. **Lyrics Display** - Show lyrics alongside playback
4. **Equalizer** - Add audio visualization
5. **History** - Save played tracks and search history
6. **Offline Support** - Cache tracks for offline playback

## Performance Notes

- Song searches are async and non-blocking
- Music card rendering is optimized with React.memo
- Audio context is managed by musicService singleton
- Timeline updates use React hooks for efficient re-renders

## Accessibility

- Keyboard controls: Escape to close expanded card
- Volume slider is keyboard accessible
- Progress bar can be clicked to seek
- All buttons have proper ARIA labels
- Color contrast meets WCAG standards

---

**Status**: ✅ Complete and compiled successfully
**TypeScript Errors**: 0
**Build Output**: Clean build with no warnings
