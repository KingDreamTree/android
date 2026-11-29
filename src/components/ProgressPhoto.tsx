import React, { useState } from 'react';
import { Image, Text, View } from 'react-native';
import type { ProgressPhoto as Photo } from '../../shared/contracts';
import { colors } from './ui';

export default function ProgressPhoto({ photo, title, compact = false }: { photo: Photo | null; title: string; compact?: boolean }) {
  const [failed, setFailed] = useState<string | null>(null);
  const url = photo?.signed_url;
  return <View style={compact ? { width: 48 } : { flex: 1, gap: 8 }}>
    {!compact && <Text style={{ color: colors.muted, fontSize: 12 }}>{title}</Text>}
    <View style={{ width: '100%', aspectRatio: 3 / 4, borderRadius: compact ? 8 : 12, overflow: 'hidden', backgroundColor: colors.raised, justifyContent: 'center', alignItems: 'center' }}>
      {url && failed !== url ? <Image source={{ uri: url }} accessibilityLabel={title} resizeMode="contain" style={{ width: '100%', height: '100%' }} onError={() => setFailed(url)} /> : <Text style={{ color: colors.muted, fontSize: compact ? 10 : 12, textAlign: 'center', padding: 4 }}>{compact ? '사진' : '사진을 불러오지 못했어요.\n아래로 당겨 다시 확인해주세요.'}</Text>}
    </View>
  </View>;
}
