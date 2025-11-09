export type TextScale = 'normal' | 'large' | 'xlarge';

export type AccessibilitySettings = {
  highContrast: boolean;
  textScale: TextScale;
  voiceGuidance: boolean;
};

export const defaultAccessibilitySettings: AccessibilitySettings = {
  highContrast: false,
  textScale: 'normal',
  voiceGuidance: false,
};
