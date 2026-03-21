# 🎨 Riley AI Design System

This document outlines the visual identity, color palette, and design tokens used in the Riley AI Assistant project.

## 🌈 Color Palette

Riley AI uses a high-contrast, modern dark theme with vibrant neon accents and glassmorphism.

| Name | Role | Variable | Hex | Sample |
| :--- | :--- | :--- | :--- | :--- |
| **Deep Space** | Main Background | `--bg-base` | `#0a0a0f` | ![#0a0a0f](https://via.placeholder.com/15/0a0a0f/000000?text=+) |
| **Neon Lime** | Primary Accent | `--accent-primary` | `#aaff00` | ![#aaff00](https://via.placeholder.com/15/aaff00/000000?text=+) |
| **Amethyst** | Secondary Accent | `--accent-secondary` | `#c084fc` | ![#c084fc](https://via.placeholder.com/15/c084fc/000000?text=+) |
| **Off-White** | Primary Text | `--text-primary` | `#f0f0f0` | ![#f0f0f0](https://via.placeholder.com/15/f0f0f0/000000?text=+) |
| **Slate Gray** | Muted Text | `--text-muted` | `#6b7280` | ![#6b7280](https://via.placeholder.com/15/6b7280/000000?text=+) |
| **Emerald** | Success State | `--success` | `#4ade80` | ![#4ade80](https://via.placeholder.com/15/4ade80/000000?text=+) |
| **Coral Red** | Error State | `--error` | `#f87171` | ![#f87171](https://via.placeholder.com/15/f87171/000000?text=+) |

## 🧪 Glassmorphism

The interface relies heavily on frosted glass effects to create depth.

- **Background**: `rgba(255, 255, 255, 0.04)` (`--glass-bg`)
- **Border**: `rgba(255, 255, 255, 0.08)` (`--glass-border`)
- **Blur**: `20px` Backdrop Blur
- **Hover Border**: `rgba(170, 255, 0, 0.3)` (`--glass-border-hover`)

## 🔡 Typography

We use a combination of three distinct typefaces to balance readability and personality.

- **Display**: [Syne](https://fonts.google.com/specimen/Syne) (700+) - For bold, futuristic headings.
- **Body**: [DM Sans](https://fonts.google.com/specimen/DM+Sans) (400-700) - For clean, readable interface copy.
- **Monospace**: [JetBrains Mono](https://fonts.google.com/specimen/JetBrains+Mono) - For data, timestamps, and technical logs.

## ✨ Animation Tokens

Smooth, organic motion is core to the Riley AI experience.

- **Pulse**: Used for active status dots and indicators.
- **Float**: Used for the central AI orb to give it a "living" feel.
- **Hue Rotate**: A subtle 360° color shift applied to the AI orb.
- **Ripple**: Outward-expanding circles used as background "energy" levels.

## 🛠️ Usage in Code

Styles are managed via CSS variables in `src/index.css`. To use a color in a component:

```css
.my-custom-element {
  color: var(--accent-primary);
  background: var(--glass-bg);
  backdrop-filter: blur(20px);
  border: 1px solid var(--glass-border);
}
```
