// The iOS app hands an HLS URL straight to AVPlayer when it can: only a native
// URL can be routed to an AirPlay receiver as video. hls.js plays through MSE,
// which AirPlay can only take as audio while the picture stays on the device.
// 1.7 keeps hls.js supported on iOS through Managed Media Source, so iOS would
// otherwise never reach its native branch. Loaders (Live TV, offline copies)
// still need hls.js because the browser cannot load through them.
export function preferNativeHls({ isHls, iosApp, nativeHlsSupported, hasLoader, canPlayDirect }) {
  return Boolean(isHls && iosApp && nativeHlsSupported && !hasLoader && canPlayDirect);
}
