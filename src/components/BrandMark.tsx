import React from 'react';
import { Image, StyleSheet, View } from 'react-native';

const iconMark = require('../../assets/branding/icon-mark.webp');

export function BrandMark({ size = 48, light = false }: { size?: number; light?: boolean }) {
  return (
    <View
      accessibilityRole="image"
      accessibilityLabel="MkulimaScore"
      style={[
        styles.wrap,
        { width: size, height: size },
        light && styles.wrapLight
      ]}
    >
      <Image source={iconMark} resizeMode="contain" style={{ width: size * 0.9, height: size * 0.9 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'transparent',
  },
  wrapLight: {
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderRadius: 999,
  }
});
