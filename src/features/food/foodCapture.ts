import { NativeModules, Platform } from 'react-native';
import { create } from 'zustand';

export type CaptureStatus = { deviceId: string; userId: string; expiresAt: number; pending: number };
type CaptureBridge = {
  status: () => Promise<CaptureStatus>;
  configure: (json: string) => Promise<void>;
  clear: () => Promise<void>;
  flush: (userId: string) => Promise<{ pending: number; message?: string }>;
};
export const foodCapture: CaptureBridge | null = Platform.OS === 'ios' && parseInt(String(Platform.Version), 10) >= 17
  ? NativeModules.HealthMaxxFoodCapture ?? null : null;
export const useFoodCaptureStatus = create<{
  available: boolean; ready: boolean; pending: number; message: string; userId: string | null;
  set: (state: Partial<{ available: boolean; ready: boolean; pending: number; message: string; userId: string | null }>) => void;
}>((set) => ({ available: !!foodCapture, ready: false, pending: 0, message: '', userId: null, set }));

export function captureNeedsRegistration(status: CaptureStatus, userId: string, now = Date.now()) {
  return status.userId !== userId || status.expiresAt < now + 86_400_000;
}
