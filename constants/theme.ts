/**
 * Below are the colors that are used in the app. The colors are defined in the light and dark mode.
 * There are many other ways to style your app. For example, [Nativewind](https://www.nativewind.dev/), [Tamagui](https://tamagui.dev/), [unistyles](https://reactnativeunistyles.vercel.app), etc.
 */

import { Platform } from 'react-native';

const tintColorLight = '#13786B';
const tintColorDark = '#67D4BD';

export const Colors = {
  light: {
    text: '#172521',
    muted: '#62726E',
    background: '#F3F7F6',
    surface: '#FFFFFF',
    accentSoft: '#DDF2EB',
    border: '#DCE6E3',
    tint: tintColorLight,
    onTint: '#FFFFFF',
    icon: '#62726E',
    tabIconDefault: '#62726E',
    tabIconSelected: tintColorLight,
  },
  dark: {
    text: '#E7F0ED',
    muted: '#A1B0AA',
    background: '#0E1715',
    surface: '#172320',
    accentSoft: '#1C3830',
    border: '#2D3D38',
    tint: tintColorDark,
    onTint: '#0E1715',
    icon: '#A1B0AA',
    tabIconDefault: '#A1B0AA',
    tabIconSelected: tintColorDark,
  },
};

export const Fonts = Platform.select({
  ios: {
    /** iOS `UIFontDescriptorSystemDesignDefault` */
    sans: 'system-ui',
    /** iOS `UIFontDescriptorSystemDesignSerif` */
    serif: 'ui-serif',
    /** iOS `UIFontDescriptorSystemDesignRounded` */
    rounded: 'ui-rounded',
    /** iOS `UIFontDescriptorSystemDesignMonospaced` */
    mono: 'ui-monospace',
  },
  default: {
    sans: 'normal',
    serif: 'serif',
    rounded: 'normal',
    mono: 'monospace',
  },
  web: {
    sans: "system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif",
    serif: "Georgia, 'Times New Roman', serif",
    rounded: "'SF Pro Rounded', 'Hiragino Maru Gothic ProN', Meiryo, 'MS PGothic', sans-serif",
    mono: "SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono', 'Courier New', monospace",
  },
});
