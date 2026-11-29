import React, { useRef, useState } from 'react';
import { Image, Linking, Pressable, StyleSheet, Text, View } from 'react-native';
import { CameraView, useCameraPermissions } from 'expo-camera';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Ionicons } from '@expo/vector-icons';
import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Body, Button, ErrorNotice, Header, Screen, Title } from '../components/ui';
import { useApp } from '../state/AppState';
import { normalizePhoto, inspectPhoto, comparePhotos } from '../lib/photos';
import { api } from '../lib/api';
import { delay } from '../lib/async';
import { useTask } from '../lib/useTask';
import { poseScoreText } from '../lib/intake-flow';
import type { RootStackParams } from '../navigation';

export default function CaptureScreen({ route, navigation }: NativeStackScreenProps<RootStackParams, 'Capture'>) {
  const [permission, requestPermission] = useCameraPermissions(); const camera = useRef<CameraView>(null);
  const [facing, setFacing] = useState<'front' | 'back'>('back'); const [ready, setReady] = useState(false);
  const [count, setCount] = useState(0); const task = useTask(); const app = useApp();
  const reference = route.params.kind === 'user' ? app.draft?.reference : undefined;
  const capture = () => void task.run(async signal => {
    try {
      for (let n = 3; n > 0; n--) { setCount(n); await delay(1000, signal); }
      setCount(0);
      const result = await camera.current?.takePictureAsync({ quality: 0.9, shutterSound: false });
      if (!result || signal.aborted) return;
      const photo = await inspectPhoto(await normalizePhoto(result), 'CAPTURE');
      if (reference) {
        const score = comparePhotos(reference, photo, await api.criteria());
        if (score.blocked) { const { removePhoto } = await import('../lib/photos'); await removePhoto(photo.uri); throw new Error(`${score.message} (자세 일치도 ${poseScoreText(score.pose_similarity)})`); }
      }
      if (signal.aborted) return;
      await app.setPhoto(route.params.kind, photo); navigation.goBack();
    } finally { if (!signal.aborted) setCount(0); }
  });
  if (!permission?.granted) return <Screen><Header title="사진 촬영" back={() => navigation.goBack()} /><Title sub="자세를 비교할 사진을 찍기 위해 카메라 접근이 필요해요.">카메라를 연결해주세요</Title><Button title={permission?.canAskAgain === false ? '설정에서 카메라 허용' : '카메라 사용 허용'} onPress={() => { if (permission?.canAskAgain === false) void Linking.openSettings(); else void requestPermission(); }} /><Button secondary title="사진 선택으로 돌아가기" onPress={() => navigation.goBack()} /></Screen>;
  return <SafeAreaView style={{ flex: 1, backgroundColor: '#11170F' }}>
    <StatusBar style="light" />
    <View style={{ paddingHorizontal: 22 }}><Header title="자세 맞춰 촬영" light back={() => navigation.goBack()} /></View>
    <View style={styles.preview}>
      <CameraView ref={camera} style={StyleSheet.absoluteFill} facing={facing} mirror={false} onCameraReady={() => setReady(true)} onMountError={() => task.setError('카메라를 열지 못했어요. 다른 앱에서 카메라를 사용 중인지 확인해주세요.')} />
      <View pointerEvents="none" style={styles.frame}><View style={styles.head} /><View style={styles.body} /></View>
      {reference && <View pointerEvents="none" style={styles.reference}><Image source={{ uri: reference.uri }} style={{ width: 80, height: 106, borderRadius: 10 }} resizeMode="contain" /><Text style={{ color: 'white', fontSize: 11, textAlign: 'center', marginTop: 4 }}>이 자세를 따라해요</Text></View>}
      {count > 0 && <View pointerEvents="none" style={styles.count}><Text accessibilityLiveRegion="assertive" accessibilityLabel={`${count}초 후 촬영`} style={{ color: 'white', fontSize: 88, fontWeight: '800' }}>{count}</Text></View>}
    </View>
    <View style={{ padding: 22, gap: 16 }}>
      <Body style={{ color: '#D0D8CA', textAlign: 'center' }}>레퍼런스에 나온 부위가 화면 안에 들어오게 서주세요.{ '\n' }촬영한 사진으로 자세 일치 여부를 확인해요.</Body>
      <ErrorNotice message={task.error} />
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 32 }}>
        <Pressable disabled={task.busy} accessibilityRole="button" accessibilityLabel="앞뒤 카메라 전환" style={{ padding: 14, minWidth: 48, minHeight: 48, alignItems: 'center', justifyContent: 'center' }} onPress={() => { setReady(false); setFacing(facing === 'front' ? 'back' : 'front'); }}><Ionicons name="camera-reverse-outline" size={28} color="white" /></Pressable>
        <View style={{ flex: 1 }}><Button title={count ? `${count}초 후 촬영` : task.busy ? '자세 확인 중' : '3초 후 촬영'} icon="camera" busy={task.busy} disabled={!ready} onPress={capture} /></View>
      </View>
    </View>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  preview: { flex: 1, minHeight: 230, margin: 16, borderRadius: 24, overflow: 'hidden', backgroundColor: 'black' },
  frame: { position: 'absolute', left: '20%', right: '20%', top: '8%', bottom: '6%', borderWidth: 1, borderColor: '#FFE25099', borderRadius: 40, alignItems: 'center', padding: 12 },
  head: { width: 55, height: 65, borderRadius: 40, borderWidth: 1, borderColor: '#FFE25099' },
  body: { flex: 1, width: '70%', borderWidth: 1, borderColor: '#FFE25066', borderRadius: 35, marginTop: 8 },
  reference: { position: 'absolute', top: 12, left: 12, backgroundColor: '#172013B0', padding: 8, borderRadius: 16 },
  count: { position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#00000030' },
});
