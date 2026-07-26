import type { CoachModelFailureCode } from '../../application/ports/CoachModelGateway';

const knownCodes = new Set<CoachModelFailureCode>(['MANIFEST', 'NETWORK', 'CHECKSUM', 'INITIALIZATION']);

export const toDownloadFailureCode = (error: unknown): CoachModelFailureCode => {
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const code = (error as { code?: unknown }).code;
    if (typeof code === 'string' && knownCodes.has(code as CoachModelFailureCode)) return code as CoachModelFailureCode;
  }
  return 'NETWORK';
};
