# Music Feature - Quick Start

## How to Use

### 1. Start the Application
```bash
npm run dev
```

### 2. Open LiveUI
- Access the Live Chat interface
- Get ready to interact with the bot

### 3. Ask for Music
Try any of these requests:

```
"Play some music"
"I want to listen to jazz"
"Can you find me some smooth jazz?"
"Play imagine by John Lennon"
"Search for Bohemian Rhapsody"
"Find me upbeat music"
"I'd like to hear some classical music"
```

### 4. Wait for Results
The bot will respond and **automatically** show music search results in the chat with expandable cards.

### 5. Play a Track
- **Click** on any song card to expand it
- Click the **"Play"** button
- Use the **volume slider** to adjust volume
- Watch the **progress bar** show playback progress

### 6. Close the Player
- Press **Escape** key
- Click **outside** the expanded card
- Or switch to another song

## What's Happening Behind the Scenes

1. **Detection**: Bot text is analyzed for music keywords
2. **Extraction**: Song query is extracted from the text
3. **Search**: Multiple APIs searched simultaneously (Free Music Archive → Last.fm)
4. **Display**: Results formatted and shown as expandable cards
5. **Playback**: User clicks play, music service handles audio

## Music Sources

The system searches these sources in order:

1. **Free Music Archive** - Most complete source with highest quality audio
2. **Last.fm** - Fallback for comprehensive track information  
3. **YouTube** - Ready for future implementation

If one source doesn't have results, the next is tried automatically.

## Features

✅ **Search**
- Multi-API song search
- Automatic keyword detection
- Query extraction from natural language

✅ **Playback**
- Play/Pause buttons
- Volume control
- Progress bar with seek
- Current time display

✅ **UI/UX**
- Expandable cards (desktop & mobile)
- Dark mode support
- Keyboard navigation (Escape to close)
- Click-outside to close
- Smooth animations

## Example Conversation

```
You: "Can you play some relaxing music?"

Aivis: "I found some nice relaxing tracks for you. Here are a few 
       options you can listen to right now!"

[Music Card Appears in Chat]
├─ Track 1: "Calm Piano" by Artist A
├─ Track 2: "Meditation" by Artist B  
└─ Track 3: "Relaxing Sounds" by Artist C

You: [Clicks on Track 1 to expand]

[Expanded View Shows]
- Large album art
- Full track info (artist, duration)
- Play button
- Volume slider
- Progress bar

You: [Clicks "Play"]

[Music Plays]
- Progress bar updates in real-time
- Volume slider is functional
- Can click another song to switch

You: [Presses Escape or clicks outside]

[Card Collapses]
- Music continues playing in background
- Can expand again to control playback
```

## Troubleshooting

### No Music Cards Appearing
- **Solution**: Make sure your message contains music-related keywords like "play", "music", "listen", "song", etc.
- **Check**: Open browser console for any errors

### Songs Not Playing
- **Solution**: Some sources may have CORS restrictions. Try another song from same search.
- **Check**: Verify browser allows audio playback (not muted)

### Expandable Card Won't Open
- **Solution**: Make sure you're clicking on the song card area
- **Check**: Try clicking the song title or album art specifically

### Volume Control Not Working
- **Solution**: Verify browser audio permissions
- **Check**: Check if system volume is muted

## Tips

💡 **Pro Tips:**
- Be specific with song names for better results
- Use artist names for more accurate searches
- Try "play" + "song name" format for best extraction
- Multiple songs can be played in sequence
- Results update in real-time as you chat

🎵 **For Best Results:**
- Include song title or artist name
- Use natural language ("play jazz" vs "/play jazz")
- Wait for all results to load before clicking
- Check Free Music Archive results first (highest quality)

## Keyboard Shortcuts

| Key | Action |
|-----|--------|
| `Escape` | Close expanded music card |
| `Click Outside` | Close expanded card |
| `Tab` | Navigate through buttons |
| `Enter` | Activate focused button |

## Mobile Support

The music feature works great on mobile:
- Tap song card to expand (full screen)
- Scroll down to see all results
- Use native phone audio controls
- Tap X button to close (top right of expanded view)

---

**Ready?** Ask your bot for music and start enjoying! 🎶
