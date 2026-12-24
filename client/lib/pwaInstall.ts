export interface MobileEnvInput {
  readonly viewportWidth: number;
  readonly hasCoarsePointer: boolean;
  readonly userAgent: string;
  readonly isStandalone: boolean;
}

const MOBILE_UA_REGEX =
  /Android|webOS|iPhone|iPad|iPod|BlackBerry|IEMobile|Opera Mini|Mobile/i;
const IOS_UA_REGEX = /iPhone|iPad|iPod/i;

export function isMobileWebEnvironment(input: MobileEnvInput): boolean {
  if (input.isStandalone) {
    return false;
  }
  if (input.viewportWidth >= 1024) {
    return false;
  }
  return input.hasCoarsePointer || MOBILE_UA_REGEX.test(input.userAgent);
}

export function isIosSafariBrowser(userAgent: string): boolean {
  if (!IOS_UA_REGEX.test(userAgent)) {
    return false;
  }
  return !/CriOS|FxiOS|EdgiOS|OPiOS/i.test(userAgent);
}
