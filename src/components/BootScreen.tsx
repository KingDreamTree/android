import React from 'react';
import { ActivityIndicator, Image, View, type LayoutChangeEvent } from 'react-native';
import { colors } from '../theme/tokens';
import { FadeIn } from './motion';

const splashLogo = require('../../assets/brand/splash-logo.png');
/** Must match app.config.ts expo-splash-screen `imageWidth` so the handoff from the native splash does not jump. */
const SPLASH_IMAGE_WIDTH = 220;

/**
 * Shown after the native splash hides while the stored login is still being checked (network).
 * Same background and logo position as the native splash; a small indicator fades in only if the wait is long,
 * so a fast start never flashes a spinner. Replaced by the brand intro in stage 2.
 */
export default function BootScreen({ onLayout }: { onLayout?: (e: LayoutChangeEvent) => void }) {
  return <View onLayout={onLayout} accessibilityLabel="RE:FIT을 준비하는 중" style={{ flex: 1, backgroundColor: colors.bg, alignItems: 'center', justifyContent: 'center' }}>
    <Image source={splashLogo} accessible={false} resizeMode="contain" style={{ width: SPLASH_IMAGE_WIDTH, height: SPLASH_IMAGE_WIDTH }} />
    <FadeIn delay={900} style={{ position: 'absolute', bottom: '22%' }}><ActivityIndicator color={colors.accent} /></FadeIn>
  </View>;
}
