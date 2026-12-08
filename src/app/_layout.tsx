import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { AuthProvider } from '@/lib/auth';
import { C } from '@/ui/theme';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <AuthProvider>
        <StatusBar style="light" />
        <Stack
          screenOptions={{
            headerStyle: { backgroundColor: C.bg },
            headerTintColor: C.text,
            contentStyle: { backgroundColor: C.bg },
          }}>
          <Stack.Screen name="index" options={{ headerShown: false }} />
          <Stack.Screen name="solo" options={{ title: 'Nouvelle partie' }} />
          <Stack.Screen name="play" options={{ headerShown: false }} />
          <Stack.Screen name="tutorial" options={{ title: 'Comment jouer' }} />
          <Stack.Screen name="auth" options={{ title: 'Compte' }} />
          <Stack.Screen name="online/index" options={{ title: 'Multijoueur' }} />
          <Stack.Screen name="online/[id]" options={{ headerShown: false }} />
        </Stack>
      </AuthProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
