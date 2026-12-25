import { useEffect } from 'react';
import type { Song } from '../models';
import { useSongArt } from '../components/AlbumArt';

export interface AmbientPalette { accent: string; ambient1: string; ambient2: string }

// Shown before any artwork has loaded, and for songs without artwork.
export const DEFAULT_PALETTE: AmbientPalette = {
    accent: 'hsl(258 80% 76%)',
    ambient1: 'hsl(258 38% 26%)',
    ambient2: 'hsl(218 40% 20%)',
};

type Hsl = [h: number, s: number, l: number];

function rgbToHsl(r: number, g: number, b: number): Hsl {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    const l = (max + min) / 2;
    if (max === min) return [0, 0, l];
    const d = max - min;
    const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
    const h = max === r ? (g - b) / d + (g < b ? 6 : 0) : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, s, l];
}

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));
const hsl = ([h, s, l]: Hsl) => `hsl(${Math.round(h)} ${Math.round(s * 100)}% ${Math.round(l * 100)}%)`;

/** Picks an accent and two ambient tones from raw RGBA pixels. */
export function paletteFromPixels(data: Uint8ClampedArray): AmbientPalette {
    // Bucket hues in 30° bins, weighting colourful, mid-lightness pixels most.
    const bins = Array.from({ length: 12 }, () => ({ weight: 0, h: 0, s: 0, l: 0 }));
    let grey = 0, total = 0;
    for (let i = 0; i < data.length; i += 4) {
        if (data[i + 3] < 128) continue;
        const [h, s, l] = rgbToHsl(data[i], data[i + 1], data[i + 2]);
        total++;
        if (s < 0.15 || l < 0.08 || l > 0.94) { grey++; continue; }
        const weight = s * (1 - Math.abs(l - 0.5) * 1.4);
        const bin = bins[Math.floor(h / 30) % 12];
        bin.weight += weight; bin.h += h * weight; bin.s += s * weight; bin.l += l * weight;
    }
    const ranked = bins.filter(bin => bin.weight > 0).sort((a, b) => b.weight - a.weight)
        .map(bin => [bin.h / bin.weight, bin.s / bin.weight, bin.l / bin.weight] as Hsl);
    // Mostly greyscale artwork keeps a neutral, slightly cool palette.
    if (!ranked.length || grey / Math.max(1, total) > 0.92) {
        return { accent: 'hsl(220 14% 86%)', ambient1: 'hsl(220 8% 22%)', ambient2: 'hsl(220 6% 14%)' };
    }
    const [primary] = ranked;
    const secondary = ranked.find(([h]) => Math.min(Math.abs(h - primary[0]), 360 - Math.abs(h - primary[0])) > 40) ?? [primary[0] + 35, primary[1], primary[2]] as Hsl;
    return {
        // Bright enough to read as text on the dark surfaces.
        accent: hsl([primary[0], clamp(primary[1], 0.5, 0.9), clamp(primary[2], 0.66, 0.76)]),
        ambient1: hsl([primary[0], clamp(primary[1], 0.35, 0.65), clamp(primary[2], 0.22, 0.32)]),
        ambient2: hsl([secondary[0], clamp(secondary[1], 0.3, 0.6), clamp(secondary[2], 0.16, 0.26)]),
    };
}

const paletteCache = new Map<string, AmbientPalette>();

function extractPalette(src: string): Promise<AmbientPalette | null> {
    const cached = paletteCache.get(src);
    if (cached) return Promise.resolve(cached);
    return new Promise(resolve => {
        const image = new Image();
        image.decoding = 'async';
        image.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = canvas.height = 32;
            const context = canvas.getContext('2d', { willReadFrequently: true });
            if (!context) return resolve(null);
            context.drawImage(image, 0, 0, 32, 32);
            try {
                const palette = paletteFromPixels(context.getImageData(0, 0, 32, 32).data);
                if (paletteCache.size > 64) paletteCache.delete(paletteCache.keys().next().value!);
                paletteCache.set(src, palette);
                resolve(palette);
            } catch { resolve(null); }
        };
        image.onerror = () => resolve(null);
        image.src = src;
    });
}

function applyPalette(palette: AmbientPalette) {
    const style = document.documentElement.style;
    style.setProperty('--accent', palette.accent);
    style.setProperty('--ambient-1', palette.ambient1);
    style.setProperty('--ambient-2', palette.ambient2);
}

/** Tints the app with colours sampled from the current song's artwork. */
export function useAmbientPalette(song: Song | null) {
    const art = useSongArt(song);
    const hasArt = Boolean(song?.has_album_art);
    useEffect(() => {
        // While artwork is still loading, keep the previous palette rather than flashing the default.
        if (!art) { if (!hasArt) applyPalette(DEFAULT_PALETTE); return; }
        let active = true;
        void extractPalette(art).then(palette => { if (active) applyPalette(palette ?? DEFAULT_PALETTE); });
        return () => { active = false; };
    }, [art, hasArt]);
}
