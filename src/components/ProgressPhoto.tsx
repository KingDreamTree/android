import React, { useState } from 'react';
import { Image, View } from 'react-native';
import type { ProgressPhoto as Photo } from '../../shared/contracts';
import { colors, Text } from './ui';
import { monthlyProgressAssets, monthlyProgressThumbs } from '../data/monthly-progress-assets';

export default function ProgressPhoto({ photo, title, compact = false }: { photo: Photo | null; title: string; compact?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = photo?.signed_url;
  const asset = (compact ? monthlyProgressThumbs : monthlyProgressAssets).get(photo?.photo_id ?? '');
  const source = asset ?? (url ? { uri: url } : null);
  const sourceKey = asset ? photo!.photo_id : url;
  return <View style={compact ? { width: 48 } : { flex: 1, gap: 8 }}>
    {!compact && <Text numberOfLines={1} style={{ color: colors.muted, fontSize: 12, lineHeight: 18, height: 18, fontWeight: '700' }}>{title}</Text>}
    {/* 3:4 frame (radius 16 with a hairline, thumbnails too); the caption sits above, never over the face. */}
    <View style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: compact ? 8 : 16, overflow: 'hidden', backgroundColor: colors.raised, justifyContent: 'center', alignItems: 'center', borderWidth: 1, borderColor: colors.line }}>
      {source && failed !== sourceKey ? <Image source={source} accessibilityLabel={title} resizeMode="contain" style={{ width: '100%', height: '100%' }} onError={() => setFailed(sourceKey ?? null)} /> : <Text style={{ color: colors.muted, fontSize: compact ? 10 : 12, textAlign: 'center', padding: 4 }}>{compact ? '사진' : '사진을 불러오지 못했어요.\n아래로 당겨 다시 확인해주세요.'}</Text>}
    </View>
  </View>;
}
