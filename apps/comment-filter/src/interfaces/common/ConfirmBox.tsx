import { Alert } from "react-native";

export function confirmAsync(
    title: string,
    message?: string,
    yesLabel = '예',
    noLabel = '아니오'
  ): Promise<boolean> {
    return new Promise<boolean>((resolve) => {
      Alert.alert(
        title,
        message,
        [
          { text: noLabel, style: 'cancel', onPress: () => resolve(false) },
          { text: yesLabel, onPress: () => resolve(true) },
        ],
        { cancelable: true, onDismiss: () => resolve(false) }
      );
    });
  }