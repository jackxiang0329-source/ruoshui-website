import { appUrl, isLocalChat } from '../../app/basePath.js'
import clsx from 'clsx'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import {
  IconDarkOutline16,
  IconDataOutline16,
  IconDownloadOutline16,
  IconChevronRightOutline14,
  IconFollowsystemOutline16,
  IconLightOutline16,
  IconSettingsOutline16,
  IconUploadOutline14,
} from '../base/icons.js'
import {
  BackupError,
  clearHistory,
  exportHistory,
  importHistory,
} from '../../services/chat/backup.js'
import { syncCloudHistory } from '../../services/chat/cloudHistory.js'
import {
  setCloudHistoryEnabled,
  useCloudHistory,
} from '../../services/chat/cloudHistorySettings.js'
import {
  androidReleaseIsNewer,
  installedAndroidVersion,
  latestAndroidVersion,
} from '../../services/androidRelease.js'
import { useIsMobile } from '../../app/viewport.js'
import { useChatStore } from '../../services/chat/store.js'
import { regionCodes, getRegionName, provinces } from '../../services/location.js'
import {
  isChineseBrowser,
  setAutoCollapseThinking,
  setChatFontSize,
  setLocale,
  setLocation,
  setThemePreference,
  setTtsVoice,
  useSettings,
  type ThemePreference,
} from '../../services/settings.js'
import { useTranslate, type TranslationKey, type TranslationMessage } from '../../i18n/index.js'
import { Button } from '../base/Button.js'
import { FilePicker } from '../base/FilePicker.js'
import { Modal } from '../base/Modal.js'
import { Select } from '../base/Select.js'
import { showToast } from '../base/toastState.js'
import { PrivateModelSettings, ProviderSettings } from './ProviderSettings.js'
import { SharedModelLinkButton } from './SharedModelSetup.js'
import { ApiKeyConfirm, ApiKeyField, useApiKeyEditor } from './ApiKeyField.js'
import { closeSettings, useSettingsDialog, type SettingsSection } from './settingsDialogState.js'
import styles from './Settings.module.css'

export const SettingsDialog = () => {
  const open = useSettingsDialog((state) => state.open)
  return open ? <SettingsContent /> : null
}

const sections: {
  value: Exclude<SettingsSection, 'overview'>
  label: TranslationKey
  icon: ReactNode
}[] = [
  {
    value: 'general',
    label: 'settingDialogAsideGeneralOptionLabel',
    icon: <IconSettingsOutline16 />,
  },
  { value: 'data', label: 'settingDialogAsideDataOptionLabel', icon: <IconDataOutline16 /> },
  { value: 'account', label: 'settingsAccount', icon: <IconSettingsOutline16 /> },
  { value: 'models', label: 'providerSettings', icon: <IconSettingsOutline16 /> },
  { value: 'about', label: 'settingsAbout', icon: <IconSettingsOutline16 /> },
]

const SettingsContent = () => {
  const t = useTranslate()
  const isMobile = useIsMobile()
  // 打开时按调用方指定的分组选中，之后在弹窗内切换
  const [requestedSection, setSection] = useState(() => useSettingsDialog.getState().section)
  const section = !isMobile && requestedSection === 'overview' ? 'general' : requestedSection
  const sectionLabel = sections.find((item) => item.value === section)?.label ?? 'settings'
  // 切换分组不丢失正在输入的 API Key 与导入状态
  const apiKeyEditor = useApiKeyEditor()
  const historyImport = useHistoryImport()
  const historyDelete = useHistoryDelete()
  const replacingHistory = useChatStore((state) => state.importingHistory)
  const historyBusy = historyImport.busy || historyDelete.busy || replacingHistory
  return (
    <>
      <Modal
        title={t(isMobile ? sectionLabel : 'settings')}
        closable
        className={clsx(styles.dialog, isMobile && styles.mobileDialog)}
        mainClassName={styles.dialogMain}
        headerLeading={
          isMobile && section !== 'overview' ? (
            <button
              type="button"
              className={styles.settingsBack}
              aria-label={t('settingsBack')}
              disabled={historyBusy}
              onClick={() => setSection('overview')}
            >
              <IconChevronRightOutline14 />
            </button>
          ) : null
        }
        onClose={() => {
          if (!historyDelete.busy) {
            closeSettings()
          }
        }}
      >
        {isMobile ? null : (
          <div role="tablist" className={styles.navigation}>
            {sections.map((item) => (
              <button
                key={item.value}
                type="button"
                role="tab"
                aria-selected={section === item.value}
                className={clsx(styles.navItem, section === item.value && styles.navItemActive)}
                onClick={() => setSection(item.value)}
              >
                {item.icon}
                {t(item.label)}
              </button>
            ))}
          </div>
        )}
        <div
          key={section}
          role={isMobile ? undefined : 'tabpanel'}
          className={clsx(styles.content, isMobile && styles.mobileContent)}
        >
          {section === 'overview' ? (
            <nav className={styles.settingsList} aria-label={t('settings')}>
              {sections.map((item) => (
                <button key={item.value} type="button" onClick={() => setSection(item.value)}>
                  <span className={styles.settingsListIcon}>{item.icon}</span>
                  <span>{t(item.label)}</span>
                  <IconChevronRightOutline14 />
                </button>
              ))}
            </nav>
          ) : section === 'general' ? (
            <>
              <ThemeSetting />
              <LocaleSetting />
              <ChatFontSizeSetting />
              <AutoCollapseThinkingSetting />
              {!__PRIVATE_CHAT__ ? <TtsVoiceSetting /> : null}
              <LocationSetting />
            </>
          ) : section === 'account' ? (
            <AccountSettings />
          ) : section === 'about' ? (
            <AboutSettings />
          ) : section === 'models' ? (
            __PRIVATE_CHAT__ ? (
              <>
                <PrivateModelSettings />
                <SharedModelLinkButton />
              </>
            ) : (
              <>
                <ProviderSettings />
                <div className="provider-settings">
                  <strong>DeepSeek Flash</strong>
                </div>
                <ApiKeyField editor={apiKeyEditor} />
                {isMobile ? <ApiKeyConfirm editor={apiKeyEditor} /> : null}
              </>
            )
          ) : (
            <>
              {__PRIVATE_CHAT__ && !isLocalChat ? (
                <CloudHistorySetting disabled={historyBusy} />
              ) : null}
              {__PRIVATE_CHAT__ ? (
                <p className={styles.dataNote}>
                  {t(isLocalChat ? 'localModeNotice' : 'settingsDataUse')}
                </p>
              ) : null}
              <ImportHistory historyImport={historyImport} disabled={historyBusy} />
              <ExportHistory disabled={historyBusy} />
              <SettingCell
                label={t(__PRIVATE_CHAT__ ? 'deleteLocalSessions' : 'deleteAllSessions')}
                status={null}
                action={
                  <Button
                    variant="dangerOutlined"
                    size="m"
                    className={styles.cellButton}
                    disabled={historyBusy}
                    onClick={historyDelete.open}
                  >
                    {t('delete')}
                  </Button>
                }
              />
            </>
          )}
        </div>
      </Modal>
      {historyImport.file ? <ImportConfirm historyImport={historyImport} /> : null}
      {historyDelete.opened ? <DeleteAllConfirm historyDelete={historyDelete} /> : null}
    </>
  )
}

const AutoCollapseThinkingSetting = () => {
  const t = useTranslate()
  const enabled = useSettings((state) => state.autoCollapseThinking)
  const label = t('settingsAutoCollapseThinking')
  return (
    <SettingCell
      label={label}
      description={t('settingsAutoCollapseThinkingHint')}
      status={null}
      action={
        <input
          type="checkbox"
          role="switch"
          aria-label={label}
          className={styles.toggle}
          checked={enabled}
          onChange={(event) => setAutoCollapseThinking(event.currentTarget.checked)}
        />
      }
    />
  )
}

const AccountSettings = () => {
  const t = useTranslate()
  if (isLocalChat) {
    return (
      <p className={styles.dataNote}>
        <a href="/chat/login">{t('localModeTokenLogin')}</a>
      </p>
    )
  }
  return __PRIVATE_CHAT__ ? (
    <SettingCell
      label={t('settingsPrivateSession')}
      description={t('settingsLogoutHint')}
      status={null}
      action={
        <form method="post" action={appUrl('logout')}>
          <Button size="m" variant="dangerOutlined" type="submit">
            {t('chatSignOut')}
          </Button>
        </form>
      }
    />
  ) : (
    <p className={styles.dataNote}>{t('settingsAccountApiHint')}</p>
  )
}

const AboutSettings = () => {
  const t = useTranslate()
  const version = document.querySelector<HTMLMetaElement>(
    'meta[name="application-version"]'
  )?.content
  return (
    <>
      <SettingCell
        label={t('appName')}
        status={null}
        action={version ? <span>{version}</span> : null}
      />
      {__PRIVATE_CHAT__ ? <AndroidReleaseSetting /> : null}
      <a
        className={styles.settingsLink}
        href="https://github.com/jackxiang0329-source/ruoshui-website"
        target="_blank"
        rel="noreferrer"
      >
        {t('settingsProjectLink')} <IconChevronRightOutline14 />
      </a>
    </>
  )
}

function AndroidReleaseSetting() {
  const t = useTranslate()
  const installed = installedAndroidVersion(navigator.userAgent)
  const [check, setCheck] = useState<{
    status: 'idle' | 'checking' | 'latest' | 'available' | 'error'
    version?: string
  }>({ status: 'idle' })
  const checkUpdate = async () => {
    if (!installed || check.status === 'checking') {
      return
    }
    setCheck({ status: 'checking' })
    try {
      const version = await latestAndroidVersion(AbortSignal.timeout(10000))
      setCheck({
        status: androidReleaseIsNewer(version, installed) ? 'available' : 'latest',
        version,
      })
    } catch {
      setCheck({ status: 'error' })
    }
  }
  const status =
    check.status === 'available'
      ? t('androidUpdateAvailable', { version: check.version ?? '' })
      : check.status === 'latest'
        ? t('androidUpToDate')
        : check.status === 'error'
          ? t('androidCheckFailed')
          : ''
  return (
    <>
      {installed ? (
        <>
          <SettingCell
            label={t('androidInstalledVersion', { version: installed })}
            status={null}
            action={
              <Button
                type="button"
                size="m"
                variant="outlined"
                disabled={check.status === 'checking'}
                onClick={() => void checkUpdate()}
              >
                {t(check.status === 'checking' ? 'androidChecking' : 'androidCheckUpdate')}
              </Button>
            }
          />
          {status ? (
            <p className={styles.dataNote} role="status">
              {status}
            </p>
          ) : null}
        </>
      ) : null}
      <a className={styles.settingsLink} href="/android/">
        {t(check.status === 'available' ? 'androidDownloadUpdate' : 'androidDownload')}
        <IconChevronRightOutline14 />
      </a>
    </>
  )
}

function CloudHistorySetting({ disabled }: { disabled: boolean }) {
  const { enabled, syncing, syncedAt, error, conflicts } = useCloudHistory()
  return (
    <div className={styles.cloudHistory}>
      <SettingCell
        label="跨设备同步对话"
        status={null}
        action={
          <Button
            variant="outlined"
            size="m"
            disabled={disabled}
            onClick={() => setCloudHistoryEnabled(!enabled)}
          >
            {enabled ? '暂停同步' : '开启同步'}
          </Button>
        }
      />
      <p>
        开启后，文字记录和分支会保存到本站。请在手机和电脑上分别开启。附件原件保存在添加附件的设备。
      </p>
      {enabled ? (
        <div className={styles.cloudHistoryStatus}>
          <p role="status">
            {syncing
              ? '正在同步…'
              : syncedAt
                ? `上次同步 ${new Date(syncedAt).toLocaleTimeString()}`
                : '等待首次同步'}
            {error ? ` ${error}` : ''}
            {conflicts ? ` 已分别保留 ${conflicts} 组同时编辑的版本。` : ''}
          </p>
          <Button
            size="s"
            variant="outlined"
            disabled={disabled || syncing}
            onClick={() => void syncCloudHistory()}
          >
            立即同步
          </Button>
        </div>
      ) : null}
    </div>
  )
}

/** 删除确认保留在设置之上；失败可重试，成功只关闭确认弹窗。 */
const DeleteAllConfirm = ({
  historyDelete,
}: {
  historyDelete: ReturnType<typeof useHistoryDelete>
}) => {
  const t = useTranslate()
  return (
    <Modal
      title={t(__PRIVATE_CHAT__ ? 'deleteLocalSessions' : 'deleteAllSessionsModalTitle')}
      className={styles.deleteConfirm}
      onClose={historyDelete.cancel}
      footer={
        <div className={styles.deleteActions} aria-busy={historyDelete.busy}>
          <Button
            variant="outlined"
            autoFocus
            disabled={historyDelete.busy}
            onClick={historyDelete.cancel}
          >
            {t('cancel')}
          </Button>
          <Button
            variant="danger"
            disabled={historyDelete.busy}
            onClick={() => void historyDelete.confirm()}
          >
            {t(
              historyDelete.busy
                ? 'historyDeleting'
                : __PRIVATE_CHAT__
                  ? 'deleteLocalSessions'
                  : 'deleteAllSessions'
            )}
          </Button>
        </div>
      }
    >
      {t(
        isLocalChat
          ? 'localModeNotice'
          : __PRIVATE_CHAT__
            ? 'localHistoryClearedNote'
            : 'deleteAllSessionsModalDescription'
      )}
    </Modal>
  )
}

const useHistoryDelete = () => {
  const [opened, setOpened] = useState(false)
  const [busy, setBusy] = useState(false)
  const deleting = useRef(false)

  const confirm = async () => {
    if (deleting.current) {
      return
    }
    deleting.current = true
    setBusy(true)
    try {
      await clearHistory()
      setOpened(false)
      showToast({ key: 'historyDeleted' })
    } catch {
      showToast({ key: 'historyDeleteFailed', type: 'error' })
    } finally {
      deleting.current = false
      setBusy(false)
    }
  }

  return {
    opened,
    busy,
    open: () => setOpened(true),
    cancel: () => {
      if (!deleting.current) {
        setOpened(false)
      }
    },
    confirm,
  }
}

const LocationSetting = () => {
  const t = useTranslate()
  const locale = useSettings((state) => state.locale)
  const location = useSettings((state) => state.location)
  const province =
    location?.region === 'CN'
      ? provinces.find((item) => item.code === location.province)
      : undefined

  return (
    <SettingCell
      label={t('settingsLocation')}
      status={null}
      className={styles.locationCell}
      action={
        <div className={styles.locationSelectors}>
          {isChineseBrowser() ? (
            <>
              <Select
                ariaLabel={t('settingsLocationProvince')}
                className={styles.provinceSelect}
                value={province?.code ?? ''}
                placeholder={t('settingsLocationProvince')}
                options={provinces.map((item) => ({ value: item.code, label: item.name }))}
                onChange={(value) => {
                  if (value !== province?.code) {
                    setLocation({ region: 'CN', province: value })
                  }
                }}
              />
              <Select
                ariaLabel={t('settingsLocationCity')}
                className={styles.citySelect}
                value={province ? (location?.city ?? '') : ''}
                disabled={!province?.cities.length}
                placeholder={t('settingsLocationCity')}
                options={
                  province?.cities.map((item) => ({ value: item.code, label: item.name })) ?? []
                }
                onChange={(value) => {
                  if (province) {
                    setLocation({ region: 'CN', province: province.code, city: value })
                  }
                }}
              />
            </>
          ) : (
            <Select
              ariaLabel={t('settingsLocationRegion')}
              className={styles.regionSelect}
              value={location?.region ?? ''}
              placeholder={t('settingsLocationRegion')}
              options={regionCodes
                .map((code) => ({ value: code, label: getRegionName(code, locale) }))
                .sort((a, b) => a.label.localeCompare(b.label, locale))}
              onChange={(value) => setLocation({ region: value })}
            />
          )}
        </div>
      }
    />
  )
}

const LocaleSetting = () => {
  const t = useTranslate()
  const locale = useSettings((state) => state.locale)
  return (
    <SettingCell
      label={t('settingsLocalePreference')}
      status={null}
      action={
        <Select
          ariaLabel={t('settingsLocalePreference')}
          value={locale}
          options={[
            { value: 'zh-CN', label: t('settingsLocaleZhCN'), lang: 'zh-CN' },
            { value: 'en-US', label: t('settingsLocaleEnUS'), lang: 'en' },
          ]}
          onChange={setLocale}
        />
      }
    />
  )
}

const ChatFontSizeSetting = () => {
  const t = useTranslate()
  const chatFontSize = useSettings((state) => state.chatFontSize)
  const label = t('settingsChatFontSize')
  return (
    <SettingCell
      label={label}
      status={null}
      action={
        <Select
          ariaLabel={label}
          value={chatFontSize}
          options={[
            { value: 'small', label: t('settingsChatFontSmall') },
            { value: 'standard', label: t('settingsChatFontStandard') },
            { value: 'large', label: t('settingsChatFontLarge') },
          ]}
          onChange={setChatFontSize}
        />
      }
    />
  )
}

/** 朗读音色：stella（海星，女声）/ tide（暗潮，男声） */
const TtsVoiceSetting = () => {
  const t = useTranslate()
  const ttsVoice = useSettings((state) => state.ttsVoice)
  return (
    <SettingCell
      label={t('settingsTtsVoice')}
      status={null}
      action={
        <Select
          ariaLabel={t('settingsTtsVoice')}
          value={ttsVoice}
          options={[
            { value: 'stella', label: t('settingsTtsVoiceStella') },
            { value: 'tide', label: t('settingsTtsVoiceTide') },
          ]}
          onChange={setTtsVoice}
        />
      }
    />
  )
}

/** 覆盖导入的二次确认，叠在设置弹窗上 */
const ImportConfirm = ({
  historyImport,
}: {
  historyImport: ReturnType<typeof useHistoryImport>
}) => {
  const t = useTranslate()
  const [mode, setMode] = useState<'merge' | 'replace'>('merge')
  return (
    <Modal
      title={t('historyImportConfirmTitle')}
      className={styles.importConfirm}
      onClose={historyImport.cancel}
      footer={
        <>
          <Button variant="outlined" size="m" autoFocus onClick={historyImport.cancel}>
            {t('cancel')}
          </Button>
          <Button
            variant={mode === 'replace' ? 'dangerOutlined' : 'primary'}
            size="m"
            disabled={
              historyImport.count === null || (mode === 'merge' && historyImport.count === 0)
            }
            onClick={() => void historyImport.confirm(mode)}
          >
            {t('historyImportConfirm')}
          </Button>
        </>
      }
    >
      <fieldset>
        <legend>{t('historyRestoreMode')}</legend>
        <label>
          <input
            type="radio"
            name="restore-mode"
            checked={mode === 'merge'}
            onChange={() => setMode('merge')}
          />
          {t('historyRestoreMerge')}
        </label>
        <br />
        <label>
          <input
            type="radio"
            name="restore-mode"
            checked={mode === 'replace'}
            onChange={() => setMode('replace')}
          />
          {t('historyRestoreReplace')}
        </label>
      </fieldset>
      <div className={styles.importConfirmText}>
        {t(mode === 'merge' ? 'historyRestoreMergeDescription' : 'historyImportConfirmDescription')}
      </div>
      <p role="status">
        {historyImport.previewFailed
          ? t('historyImportFailed')
          : historyImport.count === null
            ? t('archiveInspect')
            : t('archiveCount', { count: historyImport.count })}
      </p>
    </Modal>
  )
}

const themeOptions: { value: ThemePreference; label: TranslationKey; icon: ReactNode }[] = [
  {
    value: 'light',
    label: 'avatarMenuSettingsDialogThemeSelectLightOption',
    icon: <IconLightOutline16 />,
  },
  {
    value: 'dark',
    label: 'avatarMenuSettingsDialogThemeSelectDarkOption',
    icon: <IconDarkOutline16 />,
  },
  {
    value: 'system',
    label: 'avatarMenuSettingsDialogThemeSelectSystemOption',
    icon: <IconFollowsystemOutline16 />,
  },
]

/**
 * 主题项：标题下方浅色 / 深色 / 跟随系统三个选块。
 * 与下方语言选项连续排列。
 */
const ThemeSetting = () => {
  const t = useTranslate()
  const themePreference = useSettings((state) => state.themePreference)
  const label = t('avatarMenuSettingsDialogThemeItemLabel')
  return (
    <div className={styles.theme}>
      {label}
      <div role="radiogroup" aria-label={label} className={styles.themeOptions}>
        {themeOptions.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={themePreference === option.value}
            className={clsx(
              styles.themeOption,
              themePreference === option.value && styles.themeOptionSelected
            )}
            onClick={() => setThemePreference(option.value)}
          >
            {option.icon}
            {t(option.label)}
          </button>
        ))}
      </div>
    </div>
  )
}

/** `reason` 为失败原因的文案 key，展示时按当前语言翻译后填入 `message` 参数。 */
type Status = (TranslationMessage & { error?: boolean; reason?: TranslationKey }) | null

/** 导出失败附带原因：预期的错误用对应文案作原因，其他错误用错误信息。 */
const errorStatus = (key: TranslationKey, error: unknown): Status => ({
  key,
  ...(error instanceof BackupError
    ? { reason: error.key }
    : { params: { message: error instanceof Error ? error.message : String(error) } }),
  error: true,
})

const SettingCell = ({
  label,
  description,
  status,
  action,
  className,
}: {
  label: string
  description?: string
  status: Status
  action: ReactNode
  className?: string
}) => {
  const t = useTranslate()
  return (
    <div className={clsx(styles.cell, styles.row, className)}>
      <div className={styles.text}>
        <div className={styles.label}>{label}</div>
        {status || description ? (
          <div className={clsx(styles.description, status?.error && styles.error)}>
            {status
              ? t(status.key, status.reason ? { message: t(status.reason) } : status.params)
              : description}
          </div>
        ) : null}
      </div>
      {action}
    </div>
  )
}

/** 选文件后先提示覆盖；确认后才检查文件并执行导入，任何错误都提示导入失败。 */
const useHistoryImport = () => {
  const [file, setFile] = useState<File | null>(null)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<Status>(null)
  const importing = useRef(false)
  const [preview, setPreview] = useState<{ file: File; count: number | null }>()
  useEffect(() => {
    if (!file) {
      return
    }
    let current = true
    void import('../../services/chat/history/importArchive.js')
      .then(({ inspectArchiveCount }) => inspectArchiveCount(file))
      .then(
        (count) => {
          if (current) {
            setPreview({ file, count })
          }
        },
        () => {
          if (current) {
            setPreview({ file, count: null })
          }
        }
      )
    return () => {
      current = false
    }
  }, [file])
  const count = preview?.file === file ? (preview?.count ?? null) : null
  const previewFailed = !!file && preview?.file === file && preview.count === null

  const confirm = async (mode: 'merge' | 'replace') => {
    if (!file || count === null || importing.current) {
      return
    }
    importing.current = true
    setFile(null)
    setBusy(true)
    setStatus(null)
    try {
      const count = await importHistory(file, mode)
      setStatus({ key: count === 1 ? 'historyImportedOne' : 'historyImported', params: { count } })
    } catch {
      setStatus({ key: 'historyImportFailed', error: true })
    } finally {
      importing.current = false
      setBusy(false)
    }
  }

  return {
    file,
    busy,
    status,
    count,
    previewFailed,
    select: setFile,
    cancel: () => setFile(null),
    confirm,
  }
}

/** 导入前检查归档，并由用户选择保留或替换本地历史。 */
const ImportHistory = ({
  historyImport,
  disabled,
}: {
  historyImport: ReturnType<typeof useHistoryImport>
  disabled: boolean
}) => {
  const t = useTranslate()
  return (
    <SettingCell
      label={t('historyImport')}
      description={t('historyImportDescription')}
      status={historyImport.status}
      action={
        <>
          <FilePicker
            label={t('upload')}
            className={clsx(styles.cellButton, styles.uploadButton, styles.historyPicker)}
            disabled={disabled}
            accept=".zip,application/zip,application/x-zip-compressed"
            onFiles={([file]) => {
              if (file) {
                historyImport.select(file)
              }
            }}
          >
            <IconUploadOutline14 />
            {t('upload')}
          </FilePicker>
        </>
      }
    />
  )
}

/** 将全部会话及图片导出为 ZIP 文件并下载 */
const ExportHistory = ({ disabled }: { disabled: boolean }) => {
  const t = useTranslate()
  const empty = useChatStore((state) => state.sessions.length === 0)
  const [busy, setBusy] = useState(false)
  const [status, setStatus] = useState<Status>(null)

  const onExport = async () => {
    setBusy(true)
    setStatus(null)
    try {
      const { name, blob } = await exportHistory()
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = name
      link.click()
      setTimeout(() => URL.revokeObjectURL(url), 10_000)
    } catch (error) {
      setStatus(errorStatus('historyExportFailed', error))
    } finally {
      setBusy(false)
    }
  }

  return (
    <SettingCell
      label={t('exportAllLabel')}
      description={t('historyExportDescription') + ' ' + t('archiveNoCredentials')}
      status={status}
      action={
        <Button
          variant="outlined"
          size="m"
          className={styles.cellButton}
          disabled={disabled || busy || empty}
          onClick={() => void onExport()}
        >
          <IconDownloadOutline16 />
          {t('exportAllDownload')}
        </Button>
      }
    />
  )
}
