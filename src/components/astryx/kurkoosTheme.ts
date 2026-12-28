import {defineTheme} from '@astryxdesign/core/theme';

/* The Kurkoos theme for Astryx: the drawing office of the academy. Navy ink, plan lines, sharp corners, Almoni. [light, dark] */
export const colorModes = ['light', 'dark'];

export const kurkoosTheme = defineTheme({
  name: 'kurkoos',
  typography: {
    scale: {base: 17, ratio: 1.2},
    body: {family: 'Almoni', fallbacks: 'Assistant, Arial, sans-serif'},
    heading: {family: 'Almoni', fallbacks: 'Assistant, Arial, sans-serif'},
  },
  radius: {base: 3, multiplier: 1},
  tokens: {
    '--color-accent': ['#0b3a50', '#8fcbe0'],
    '--color-on-accent': ['#ffffff', '#06202d'],
    '--color-background-body': ['#f3f6f8', '#0c161d'],
    '--color-background-surface': ['#ffffff', '#14232d'],
    '--color-background-card': ['#ffffff', '#14232d'],
    '--color-background-muted': ['#e7eef2', '#1d303c'],
    '--color-text-primary': ['#12202b', '#eaf1f5'],
    '--color-text-secondary': ['#43515d', '#b3c3cd'],
    '--color-text-accent': ['#105572', '#8fcbe0'],
    '--color-border': ['#d3dde3', '#2b414f'],
    '--color-border-control': ['#7c8f9b', '#6f8795'],
    '--color-border-emphasized': ['#8ea4b2', '#57707f'],
  },
});
