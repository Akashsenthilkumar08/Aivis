# LiveOrb - Quick Start

## ⚡ 2-Minute Setup

### 1. Import the Component

```tsx
import { LiveOrb } from "@/components/ui/live-orb"
```

### 2. Add to Your Component

```tsx
export function MyComponent() {
  return <LiveOrb size={280} />
}
```

That's it! 🎉

---

## 🎯 Examples

### Auto (Follows Theme)
```tsx
<LiveOrb size={280} />
```

### Custom Colors
```tsx
<LiveOrb
  variant="custom"
  color="#7C5CFF"
  eyeColor="#FAFAFA"
  size={200}
/>
```

### WebGL Animation
```tsx
<LiveOrb
  variant="webgl"
  colors={["#7C6AF7", "#7DD3C7", "#E8B4D4"]}
  size={200}
/>
```

### Without Interaction
```tsx
<LiveOrb
  size={150}
  interactive={false}
  blink={false}
/>
```

---

## 🎨 Pre-built Variants

| Variant | Usage | Best For |
|---------|-------|----------|
| **Auto** (default) | `<LiveOrb />` | Light/dark mode switching |
| **Custom** | `<LiveOrb variant="custom" color="#..." />` | Brand colors |
| **WebGL** | `<LiveOrb variant="webgl" />` | Eye-catching animation |
| **White** | `<LiveOrb variant="white" />` | Dark backgrounds |
| **Black** | `<LiveOrb variant="black" />` | Light backgrounds |

---

## 📊 Size Guide

```tsx
<LiveOrb size={120} />  {/* Small - header/avatar */}
<LiveOrb size={200} />  {/* Medium - sidebar */}
<LiveOrb size={280} />  {/* Large - main display (default) */}
<LiveOrb size={400} />  {/* Extra Large - hero section */}
```

---

## 🎮 Interactivity

```tsx
// Eyes follow pointer + blinking (default)
<LiveOrb interactive={true} blink={true} />

// Static orb
<LiveOrb interactive={false} blink={false} />

// Eyes follow, no blink
<LiveOrb interactive={true} blink={false} />

// Looks around randomly
<LiveOrb interactive={false} blink={true} />
```

---

## 🌙 Theme Support

Automatically detects light/dark mode:

```tsx
{/* Auto detects from: */}
{/* - html.dark / html.light class */}
{/* - data-theme attribute */}
{/* - prefers-color-scheme */}
<LiveOrb theme="auto" />

// Or specify theme
<LiveOrb theme="light" />  {/* Always light */}
<LiveOrb theme="dark" />   {/* Always dark */}
```

---

## 🎨 Use in Your App

### Chat Header
```tsx
<div className="flex items-center gap-2">
  <LiveOrb size={48} />
  <h1>Aivis Chat</h1>
</div>
```

### Message Avatar
```tsx
function Message({ role, content }) {
  return (
    <div className="flex gap-3">
      {role === "assistant" && <LiveOrb size={40} />}
      <div>{content}</div>
    </div>
  )
}
```

### Sidebar Widget
```tsx
<aside className="w-64 bg-gray-900 p-4">
  <LiveOrb size={200} variant="webgl" />
  <p className="mt-4">Status: Connected</p>
</aside>
```

---

## 🔧 All Props

```typescript
interface LiveOrbProps {
  className?: string           // CSS classes
  size?: number               // Pixels (default: 280)
  variant?: LiveOrbVariant    // "auto" | "white" | "black" | "webgl" | "custom"
  theme?: LiveOrbTheme        // "auto" | "light" | "dark"
  color?: string              // Hex color for custom variant
  eyeColor?: string           // Hex color for custom variant
  colors?: string[]           // Color palette for WebGL
  interactive?: boolean       // Follow pointer (default: true)
  blink?: boolean             // Blink animation (default: true)
}
```

---

## ✨ Features

✅ **Responsive** - Scales with container  
✅ **Theme-aware** - Auto dark/light  
✅ **Animated eyes** - Follow pointer, blink  
✅ **WebGL** - Smooth gradients  
✅ **Fallback** - CSS gradient if no WebGL  
✅ **Accessible** - ARIA labels, reduced motion support  
✅ **Performant** - Only renders when visible  
✅ **Typed** - Full TypeScript support  

---

## 🚀 Built and Ready

```
✅ Component created
✅ Demo available
✅ TypeScript support
✅ Tailwind CSS integrated
✅ Build verified (0 errors)
✅ Ready to use!
```

---

## 📁 Files Created

- `components/ui/live-orb.tsx` - Main component
- `components/ui/live-orb-demo.tsx` - Demo variants
- `LIVEORB_INTEGRATION_GUIDE.md` - Full documentation
- `LIVEORB_QUICK_START.md` - This file

---

## 🎓 Learn More

👉 Read `LIVEORB_INTEGRATION_GUIDE.md` for complete documentation

---

**Ready?** Import and use it! 🎨

```tsx
import { LiveOrb } from "@/components/ui/live-orb"

export default function App() {
  return <LiveOrb />
}
```
