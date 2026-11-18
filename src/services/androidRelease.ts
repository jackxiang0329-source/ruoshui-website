const versionPattern = /^\d{1,6}\.\d{1,6}\.\d{1,6}$/

export function installedAndroidVersion(userAgent: string) {
  const version = /\bSQRSAndroid\/([^\s]+)\b/.exec(userAgent)?.[1]
  return version && versionPattern.test(version) ? version : undefined
}

export function androidReleaseIsNewer(release: string, installed: string) {
  const latest = release.split('.').map(Number)
  const current = installed.split('.').map(Number)
  for (const [index, part] of latest.entries()) {
    if (part !== current[index]) {
      return part > current[index]
    }
  }
  return false
}

export async function latestAndroidVersion(signal: AbortSignal) {
  const response = await fetch('/android/latest.json', {
    cache: 'no-store',
    redirect: 'error',
    signal,
  })
  if (!response.ok) {
    throw new Error('Could not fetch the Android release')
  }
  const release = await response.json()
  if (
    release?.packageName !== 'com.sqrs.chat' ||
    typeof release.versionName !== 'string' ||
    !versionPattern.test(release.versionName) ||
    !Number.isSafeInteger(release.versionCode) ||
    release.versionCode < 1 ||
    release.downloadUrl !== `/android/releases/SQRS-Chat-Android-${release.versionName}.apk`
  ) {
    throw new Error('Invalid Android release metadata')
  }
  return release.versionName as string
}
