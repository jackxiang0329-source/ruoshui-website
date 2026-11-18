import { createHash } from 'node:crypto'
import { copyFile, mkdir, readFile, writeFile } from 'node:fs/promises'

const releases = new URL('../android/releases/', import.meta.url)
const style = new URL('../study/android/download.css', import.meta.url)
const template = new URL('../study/android/index.html', import.meta.url)

export async function stageAndroidRelease(destination) {
  const release = JSON.parse(await readFile(new URL('current.json', releases), 'utf8'))
  const { packageName, versionName, versionCode, sha256 } = release
  if (
    packageName !== 'com.sqrs.chat' ||
    typeof versionName !== 'string' ||
    !/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(versionName) ||
    !Number.isSafeInteger(versionCode) ||
    versionCode < 1 ||
    typeof sha256 !== 'string' ||
    !/^[a-f0-9]{64}$/.test(sha256)
  ) {
    throw new Error('Invalid Android release metadata')
  }
  const fileName = `SQRS-Chat-Android-${versionName}.apk`
  const bytes = await readFile(new URL(fileName, releases))
  if (
    bytes.length > 25 * 1024 * 1024 ||
    bytes.subarray(0, 4).toString('hex') !== '504b0304' ||
    createHash('sha256').update(bytes).digest('hex') !== sha256
  ) {
    throw new Error('Android release APK failed size, format or checksum verification')
  }
  const downloadUrl = `/android/releases/${fileName}`
  const webRelease = {
    packageName,
    versionName,
    versionCode,
    downloadUrl,
    sha256,
    size: bytes.length,
  }
  const fileSize =
    bytes.length < 1024 * 1024
      ? `${(bytes.length / 1024).toFixed(1)} KB`
      : `${(bytes.length / (1024 * 1024)).toFixed(1)} MB`
  const page = (await readFile(template, 'utf8'))
    .replaceAll('{{VERSION}}', versionName)
    .replaceAll('{{DOWNLOAD_URL}}', downloadUrl)
    .replaceAll('{{SHA256}}', sha256)
    .replaceAll('{{FILE_SIZE}}', fileSize)
  await mkdir(destination + '/releases', { recursive: true })
  await Promise.all([
    writeFile(destination + '/index.html', page),
    copyFile(style, destination + '/download.css'),
    writeFile(destination + '/latest.json', JSON.stringify(webRelease, null, 2) + '\n'),
    writeFile(destination + '/releases/' + fileName, bytes),
  ])
}
