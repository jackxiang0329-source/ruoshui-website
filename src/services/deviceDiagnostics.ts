export type DeviceIssue =
  | 'deviceKeyRejected'
  | 'deviceModelForbidden'
  | 'deviceBalance'
  | 'deviceRateLimited'
  | 'deviceCatalogUnavailable'
  | 'deviceEndpointMismatch'
  | 'deviceRelayDenied'
  | 'deviceUnreachable'
  | 'deviceServiceBusy'
  | 'deviceInvalidReply'
  | 'deviceConnectionFailed'

export function diagnoseDeviceFailure(
  status: number | undefined,
  hint: string,
  catalog: boolean,
  code?: string
): DeviceIssue {
  const marker = code ?? hint
  switch (marker) {
    case 'deviceKeyRejected':
    case 'deviceModelForbidden':
    case 'deviceBalance':
    case 'deviceRateLimited':
    case 'deviceCatalogUnavailable':
    case 'deviceEndpointMismatch':
    case 'deviceRelayDenied':
    case 'deviceUnreachable':
    case 'deviceServiceBusy':
    case 'deviceInvalidReply':
    case 'deviceConnectionFailed':
      return marker
  }
  if (
    status === 402 ||
    /insufficient[\s_-]?(?:balance|quota|credit)|billing[\s_-]?hard[\s_-]?limit|(?:credit|account) balance|余额不足|额度不足/i.test(
      hint
    )
  ) {
    return 'deviceBalance'
  }
  if (
    status === 401 ||
    /invalid[\s_-]?(?:api[\s_-]?key|token)|key[\s_-]?expired|unauthenticated|invalid authentication/i.test(
      hint
    )
  ) {
    return 'deviceKeyRejected'
  }
  if (
    status === 403 ||
    /model[\s_-]?(?:not[\s_-]?found|not[\s_-]?allowed|access[\s_-]?denied)|(?:do not|don't) have access to (?:this|the) model|permission_denied|unknown model|invalid model/i.test(
      hint
    )
  ) {
    return 'deviceModelForbidden'
  }
  if (status === 429) {
    return 'deviceRateLimited'
  }
  if (status === 404 || status === 405 || status === 501) {
    return catalog ? 'deviceCatalogUnavailable' : 'deviceEndpointMismatch'
  }
  if ((status ?? 0) >= 500) {
    return 'deviceServiceBusy'
  }
  return catalog ? 'deviceCatalogUnavailable' : 'deviceConnectionFailed'
}
