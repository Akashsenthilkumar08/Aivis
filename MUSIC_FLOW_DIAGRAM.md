# Music Integration - Flow Diagram

## User Interaction Flow

```
┌──────────────────────────────────────────────────────────────────┐
│                        USER INTERACTION                          │
└──────────────────────────────────────────────────────────────────┘

    User Message
    "Play jazz music"
           │
           ▼
    ┌──────────────────────┐
    │  LiveUI Component    │
    │  (Chat Interface)    │
    └──────────────────────┘
           │
           ▼
    ┌──────────────────────────────────────────┐
    │  Bot Processing & Response               │
    │  "Here are some jazz tracks..."          │
    └──────────────────────────────────────────┘
           │
           ▼
    ┌──────────────────────────────────────────┐
    │  commitDraftsToTimeline()                │
    │  Adds bot response to timeline           │
    └──────────────────────────────────────────┘
           │
           ▼
    ┌──────────────────────────────────────────┐
    │  songSearchHandler.isSongRequest()       │
    │  Detects keywords: "play", "jazz"        │
    └──────────────────────────────────────────┘
           │
      Yes  ▼  No
           │        (Music card not shown)
           ├────────────────────────────────────► Exit
           │
           ▼
    ┌──────────────────────────────────────────┐
    │  songSearchHandler.handleSongRequest()   │
    │  Extracts query: "jazz music"            │
    └──────────────────────────────────────────┘
           │
           ▼
    ┌──────────────────────────────────────────┐
    │  musicService.searchSongs()              │
    │  Searches APIs in order                  │
    └──────────────────────────────────────────┘
           │
      ┌────┴────┬─────────┬──────────────┐
      ▼         ▼         ▼              ▼
    FMA    Last.fm   YouTube      (future)
   Tracks  Tracks   Framework
      │         │         │
      └────┬────┴─────────┘
           │
           ▼
    ┌──────────────────────────────────────────┐
    │  Returns: MusicTrack[] array             │
    │  - id, title, artist, src, duration     │
    │  - cover artwork, preview info           │
    └──────────────────────────────────────────┘
           │
           ▼
    ┌──────────────────────────────────────────┐
    │  Add music item to timeline              │
    │  role: 'music'                           │
    │  musicData: { query, tracks }            │
    └──────────────────────────────────────────┘
           │
           ▼
    ┌──────────────────────────────────────────┐
    │  Timeline renders music card             │
    │  ExpandableCardMusic component           │
    └──────────────────────────────────────────┘
           │
           ▼
    ┌──────────────────────────────────────────┐
    │  MUSIC CARD DISPLAYED IN CHAT            │
    │                                          │
    │  🎵 Music Search · Now                  │
    │  ┌────────────────────────────────────┐ │
    │  │ Track 1: "Jazz Vibes"              │ │
    │  │ Artist: Jazz Ensemble              │ │
    │  │ [Play] ▶ [Pause]                  │ │
    │  └────────────────────────────────────┘ │
    │  ┌────────────────────────────────────┐ │
    │  │ Track 2: "Smooth Jazz"             │ │
    │  │ Artist: Jazz Masters               │ │
    │  │ [Play]                             │ │
    │  └────────────────────────────────────┘ │
    └──────────────────────────────────────────┘
           │
           ▼
    USER CLICKS ON TRACK
           │
           ▼
    ┌──────────────────────────────────────────┐
    │  EXPANDED VIEW                           │
    │                                          │
    │  [X] Close                              │
    │  ┌────────────────────────────────────┐ │
    │  │  Album Art / Cover Image           │ │
    │  │                                    │ │
    │  │          [►] Play                  │ │
    │  │                                    │ │
    │  │  Title: Jazz Vibes                 │ │
    │  │  Artist: Jazz Ensemble             │ │
    │  │                                    │ │
    │  │  0:00 ━━━━⚫────── 3:45            │ │
    │  │  🔊 ━━━━━⚫─────                   │ │
    │  └────────────────────────────────────┘ │
    └──────────────────────────────────────────┘
           │
           ▼
    USER CLICKS "PLAY"
           │
           ▼
    ┌──────────────────────────────────────────┐
    │  musicService.playTrack()                │
    │  Creates audio element                   │
    │  Loads and plays stream                  │
    └──────────────────────────────────────────┘
           │
           ▼
    ┌──────────────────────────────────────────┐
    │  MUSIC PLAYING                           │
    │  Progress updates in real-time           │
    │  Volume control active                   │
    │  Can adjust or switch tracks             │
    └──────────────────────────────────────────┘
```

## Component Architecture

```
┌─────────────────────────────────────────────────────────┐
│                    LiveUI Component                     │
│  ┌────────────────────────────────────────────────────┐│
│  │  State Management                                  ││
│  │  - timeline: TimelineItem[]                        ││
│  │  - liveUserDraft: string                           ││
│  │  - liveBotDraft: string                            ││
│  └────────────────────────────────────────────────────┘│
│                                                         │
│  ┌────────────────────────────────────────────────────┐│
│  │  Timeline Rendering                               ││
│  │  for each item in timeline:                        ││
│  │    if role === 'music':                            ││
│  │      render ExpandableCardMusic                    ││
│  │    else if role === 'tool':                        ││
│  │      render Tool Result                            ││
│  │    else:                                           ││
│  │      render Chat Message                           ││
│  └────────────────────────────────────────────────────┘│
└─────────────────────────────────────────────────────────┘
              │                        │
              ▼                        ▼
    ┌─────────────────┐    ┌──────────────────────┐
    │ songSearchHandler│    │ExpandableCardMusic   │
    │                 │    │                      │
    │ - isSongRequest │    │ - Renders music card │
    │ - extractQuery  │    │ - Play/pause control │
    │ - searchSongs   │    │ - Volume slider      │
    │ - formatTracks  │    │ - Progress bar       │
    └────────┬────────┘    └──────────┬───────────┘
             │                        │
             ▼                        ▼
    ┌─────────────────┐    ┌──────────────────────┐
    │  musicService   │    │  musicService        │
    │                 │    │                      │
    │ - searchSongs() │    │ - playTrack()        │
    │ - getState()    │    │ - pause()            │
    │ - subscribe()   │    │ - setVolume()        │
    └────────┬────────┘    │ - subscribe()        │
             │             └──────────┬───────────┘
             │                        │
             └────────┬───────────────┘
                      │
                      ▼
        ┌─────────────────────────────┐
        │  API Sources                │
        │  - Free Music Archive       │
        │  - Last.fm                  │
        │  - YouTube (ready)          │
        └─────────────────────────────┘
```

## Data Flow

```
Bot Message Input
      │
      ▼
┌─────────────────────────────────┐
│  songSearchHandler              │
│                                 │
│  Input: "Play some jazz"        │
│  ├─ isSongRequest → true        │
│  ├─ extractQuery → "jazz"       │
│  └─ searchSongs → API calls     │
└─────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────┐
│  musicService                   │
│                                 │
│  Fetches from APIs:             │
│  ├─ FMA API → Tracks            │
│  ├─ Last.fm API → Fallback      │
│  └─ Returns MusicTrack[]        │
└─────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────┐
│  Timeline Item Created          │
│                                 │
│  {                              │
│    id: "music-xxx",             │
│    role: 'music',               │
│    source: 'music',             │
│    musicData: {                 │
│      query: "jazz",             │
│      tracks: [                  │
│        {                         │
│          id: "fma_123",          │
│          title: "Jazz Vibes",   │
│          artist: "...",          │
│          src: "audio_url",      │
│          duration: 180,          │
│          cover: "img_url"       │
│        },                        │
│        { ... }                   │
│      ]                           │
│    }                             │
│  }                              │
└─────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────┐
│  ExpandableCardMusic            │
│                                 │
│  Transforms:                    │
│  MusicTrack[] → CardItem[]      │
│                                 │
│  Renders:                       │
│  - Card list view               │
│  - Expanded view                │
│  - Play controls                │
└─────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────┐
│  User Interaction               │
│                                 │
│  Can:                           │
│  - Click to expand              │
│  - Click play button            │
│  - Adjust volume                │
│  - Seek through track           │
│  - Close with Escape            │
└─────────────────────────────────┘
      │
      ▼
┌─────────────────────────────────┐
│  Audio Playback                 │
│                                 │
│  musicService controls:         │
│  - Audio element creation       │
│  - Stream loading               │
│  - Playback management          │
│  - State updates                │
└─────────────────────────────────┘
```

## Integration Points

```
┌──────────────────────────────────────────────────────────┐
│  LiveUI.tsx                                              │
├──────────────────────────────────────────────────────────┤
│                                                          │
│  1. IMPORT                                               │
│     import { ExpandableCardMusic } from ...             │
│     import { songSearchHandler } from ...               │
│                                                          │
│  2. TYPE DEFINITION                                      │
│     interface TimelineItem {                             │
│       musicData?: { query, tracks };                    │
│     }                                                    │
│                                                          │
│  3. DETECTION                                            │
│     commitDraftsToTimeline() {                           │
│       if (songSearchHandler.isSongRequest(bot_text)) {  │
│         const result = await handler.handleSongRequest()│
│         Add music item to timeline                      │
│       }                                                  │
│     }                                                    │
│                                                          │
│  4. RENDERING                                            │
│     timeline.map(item => {                              │
│       if (item.role === 'music') {                      │
│         return <ExpandableCardMusic {...} />           │
│       }                                                  │
│     })                                                   │
│                                                          │
└──────────────────────────────────────────────────────────┘
```

---

**Visual aids for understanding the music integration flow and architecture.**
