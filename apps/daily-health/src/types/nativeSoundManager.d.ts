declare module 'react-native/Libraries/Components/Sound/NativeSoundManager' {
  const NativeSoundManager: {
    playTouchSound?: () => void;
    playInputClick?: () => void;
    playSystemSound?: (id: number) => void;
  };
  export default NativeSoundManager;
}
