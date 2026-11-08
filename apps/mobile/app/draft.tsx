import { Text, View } from "react-native";
import { draftLines } from "../src/screens/model";

export default function Draft() {
  return (
    <View>
      {draftLines({ providerDraftId: null, assistanceEnabled: false }).map((line) => (
        <Text key={line}>{line}</Text>
      ))}
    </View>
  );
}
