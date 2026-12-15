# LiveOrb - Usage Reference

## 🎯 All Usage Patterns

### Pattern 1: Default Auto Theme
```tsx
<LiveOrb />
```
- Size: 280px
- Variant: auto (white on dark, black on light)
- Theme: auto-detected
- Interactive: yes
- Blinking: yes

### Pattern 2: Small Avatar
```tsx
<LiveOrb size={40} className="rounded-full border" />
```
- Perfect for chat message avatars
- 40x40 pixels
- Can add CSS classes

### Pattern 3: Sidebar Widget
```tsx
<LiveOrb size={180} variant="webgl" className="mb-4" />
```
- Large, eye-catching
- WebGL gradient animation
- Good for sidebars

### Pattern 4: Header Logo
```tsx
<LiveOrb size={60} variant="auto" className="inline-block" />
```
- Medium size
- Inline display
- Auto theme support

### Pattern 5: Loading State
```tsx
<div className="flex flex-col items-center gap-4">
  <LiveOrb size={120} />
  <p>Processing...</p>
</div>
```
- Prominent display
- Keeps user engaged

### Pattern 6: Custom Branding
```tsx
<LiveOrb
  variant="custom"
  color="#your-brand-color"
  eyeColor="#contrast-color"
  size={200}
/>
```
- Match your brand
- Custom colors
- Professional look

### Pattern 7: WebGL Animation
```tsx
<LiveOrb
  variant="webgl"
  colors={["#FF6B6B", "#4ECDC4", "#FFE66D"]}
  size={280}
/>
```
- Animated gradient
- Smooth transitions
- Eye-catching effect

### Pattern 8: Static (No Interaction)
```tsx
<LiveOrb
  size={150}
  interactive={false}
  blink={false}
/>
```
- Always still
- Lower CPU usage
- Decorative only

### Pattern 9: Fully Configured
```tsx
<LiveOrb
  className="mx-auto mb-8"
  size={240}
  variant="webgl"
  theme="dark"
  color="#7C5CFF"
  eyeColor="#FAFAFA"
  colors={["#7C6AF7", "#7DD3C7", "#E8B4D4"]}
  interactive={true}
  blink={true}
/>
```
- All options set
- Maximum control
- Production ready

---

## 🎨 Variant Showcase

### Auto (Default)
```tsx
{/* Light theme: black orb */}
{/* Dark theme: white orb */}
<LiveOrb variant="auto" size={150} />
```

### White
```tsx
{/* Always white, good for dark backgrounds */}
<LiveOrb variant="white" size={150} />
```

### Black
```tsx
{/* Always black, good for light backgrounds */}
<LiveOrb variant="black" size={150} />
```

### Custom
```tsx
{/* Use any hex colors */}
<LiveOrb
  variant="custom"
  color="#FF6B6B"      // Body color
  eyeColor="#FFFFFF"   // Eye color
  size={150}
/>
```

### WebGL
```tsx
{/* Animated gradient wash */}
<LiveOrb
  variant="webgl"
  colors={[
    "#FF6B6B",  // Primary
    "#4ECDC4",  // Secondary
    "#FFE66D"   // Tertiary
  ]}
  size={150}
/>
```

---

## 📏 Size Guide

```tsx
{/* Extra Small */}
<LiveOrb size={80} />

{/* Small - Avatars */}
<LiveOrb size={120} />

{/* Medium - Default */}
<LiveOrb size={200} />

{/* Large - Sidebar */}
<LiveOrb size={280} />

{/* Extra Large - Hero */}
<LiveOrb size={400} />
```

**Recommended sizes:**
- Avatar/inline: 40-80px
- Sidebar: 180-240px
- Main display: 280-320px
- Hero section: 360-400px

---

## 🎮 Interactivity Modes

### Full Interactive (Default)
```tsx
<LiveOrb interactive={true} blink={true} />
```
- Eyes follow pointer
- Natural blinking
- Best for engagement

### Interactive Only
```tsx
<LiveOrb interactive={true} blink={false} />
```
- Eyes follow pointer
- No blinking
- Less distracting

### Blinking Only
```tsx
<LiveOrb interactive={false} blink={true} />
```
- No pointer tracking
- Blinking animation
- Autonomous feel

### Static
```tsx
<LiveOrb interactive={false} blink={false} />
```
- No animation
- Lowest CPU usage
- Pure decoration

---

## 🌙 Theme Modes

### Auto Detection (Default)
```tsx
{/* Checks: html.dark, data-theme, prefers-color-scheme */}
<LiveOrb theme="auto" />
```

### Force Light Theme
```tsx
{/* Always light appearance */}
<LiveOrb theme="light" />
```

### Force Dark Theme
```tsx
{/* Always dark appearance */}
<LiveOrb theme="dark" />
```

---

## 🎯 Real-World Layouts

### Chat Header
```tsx
<header className="flex items-center gap-4 border-b p-4">
  <LiveOrb size={48} variant="auto" className="flex-shrink-0" />
  <div>
    <h1 className="text-lg font-semibold">Aivis Chat</h1>
    <p className="text-sm text-gray-500">Online</p>
  </div>
</header>
```

### Message Bubble
```tsx
function ChatBubble({ role, text }) {
  return (
    <div className="flex gap-3">
      {role === "assistant" && (
        <LiveOrb size={40} className="mt-1 flex-shrink-0" />
      )}
      <div className="rounded-lg bg-gray-100 p-3 max-w-sm">
        {text}
      </div>
    </div>
  )
}
```

### Sidebar
```tsx
<div className="w-64 bg-gray-900 text-white p-6 flex flex-col items-center">
  <LiveOrb
    size={160}
    variant="webgl"
    colors={["#7C6AF7", "#7DD3C7", "#E8B4D4"]}
    className="mb-6"
  />
  <h2 className="text-xl font-bold">AI Assistant</h2>
  <p className="text-gray-400">Ready to help</p>
</div>
```

### Welcome Screen
```tsx
function WelcomeScreen() {
  return (
    <div className="flex flex-col items-center justify-center min-h-screen gap-8">
      <LiveOrb size={320} variant="webgl" />
      <h1 className="text-4xl font-bold">Welcome to Aivis</h1>
      <p className="text-lg text-gray-600">Your AI Assistant</p>
    </div>
  )
}
```

### Status Badge
```tsx
function StatusIndicator({ status }) {
  return (
    <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full border">
      <LiveOrb size={24} interactive={false} />
      <span>{status === "online" ? "Online" : "Offline"}</span>
    </div>
  )
}
```

### Loading Overlay
```tsx
function LoadingOverlay({ visible }) {
  if (!visible) return null
  
  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center">
      <div className="bg-white rounded-lg p-12 flex flex-col items-center gap-4">
        <LiveOrb size={120} />
        <p className="text-lg">Loading...</p>
      </div>
    </div>
  )
}
```

---

## 🔄 Dynamic Props

### Change Size
```tsx
const [size, setSize] = useState(200)
return (
  <div>
    <LiveOrb size={size} />
    <button onClick={() => setSize(s => s + 20)}>Increase</button>
  </div>
)
```

### Change Variant
```tsx
const [variant, setVariant] = useState("auto")
return (
  <div>
    <LiveOrb variant={variant} />
    <select value={variant} onChange={e => setVariant(e.target.value)}>
      <option value="auto">Auto</option>
      <option value="webgl">WebGL</option>
      <option value="custom">Custom</option>
    </select>
  </div>
)
```

### Toggle Interactivity
```tsx
const [interactive, setInteractive] = useState(true)
return (
  <div>
    <LiveOrb interactive={interactive} />
    <button onClick={() => setInteractive(!interactive)}>
      Toggle Interaction
    </button>
  </div>
)
```

---

## 🎨 Color Schemes

### Professional Purple
```tsx
<LiveOrb
  variant="custom"
  color="#7C5CFF"
  eyeColor="#FAFAFA"
/>
```

### Ocean Blue
```tsx
<LiveOrb
  variant="custom"
  color="#0EA5E9"
  eyeColor="#FFFFFF"
/>
```

### Forest Green
```tsx
<LiveOrb
  variant="custom"
  color="#059669"
  eyeColor="#F3F4F6"
/>
```

### Warm Orange
```tsx
<LiveOrb
  variant="custom"
  color="#EA580C"
  eyeColor="#FFFFFF"
/>
```

### Gradient Violet
```tsx
<LiveOrb
  variant="webgl"
  colors={["#8B5CF6", "#EC4899", "#F59E0B"]}
/>
```

### Gradient Cool
```tsx
<LiveOrb
  variant="webgl"
  colors={["#3B82F6", "#06B6D4", "#10B981"]}
/>
```

### Gradient Warm
```tsx
<LiveOrb
  variant="webgl"
  colors={["#F59E0B", "#EC4899", "#8B5CF6"]}
/>
```

---

## 🚀 Performance Tips

### For Slow Devices
```tsx
{/* Reduce features */}
<LiveOrb
  size={120}           {/* Smaller */}
  interactive={false}  {/* No tracking */}
  blink={false}        {/* No animation */}
/>
```

### For Best Performance
```tsx
{/* Optimize rendering */}
<div className="will-change-transform">
  <LiveOrb
    size={200}
    theme="light"  {/* Prevents re-detection */}
    variant="webgl"
  />
</div>
```

### Hide When Offscreen
```tsx
function SmartLiveOrb() {
  const ref = useRef(null)
  const [visible, setVisible] = useState(false)
  
  useEffect(() => {
    const observer = new IntersectionObserver(
      ([entry]) => setVisible(entry.isIntersecting)
    )
    observer.observe(ref.current)
    return () => observer.disconnect()
  }, [])
  
  return (
    <div ref={ref}>
      {visible && <LiveOrb />}
    </div>
  )
}
```

---

## ✅ Common Patterns Checklist

- [x] Default usage
- [x] Custom sizing
- [x] Color customization
- [x] WebGL animation
- [x] In chat layouts
- [x] As avatars
- [x] In headers
- [x] In sidebars
- [x] Loading states
- [x] Dynamic props
- [x] Performance optimization

---

## 📚 Quick Reference Table

| Use Case | Recommended Config | Code |
|----------|-------------------|------|
| Chat Avatar | size="40" variant="auto" | `<LiveOrb size={40} />` |
| Header Logo | size="60" variant="auto" | `<LiveOrb size={60} />` |
| Sidebar | size="200" variant="webgl" | `<LiveOrb size={200} variant="webgl" />` |
| Welcome | size="320" variant="webgl" | `<LiveOrb size={320} variant="webgl" />` |
| Loading | size="120" interactive={false} | `<LiveOrb size={120} interactive={false} />` |
| Branding | variant="custom" colors | `<LiveOrb variant="custom" color="#..." />` |
| Static | interactive={false} | `<LiveOrb interactive={false} />` |

---

**Copy-paste ready code snippets for every use case!** 🚀
