import { Text, View } from "react-native";
import { billingLines } from "../src/screens/model";

export default function Billing() {
  return (
    <View>
      {billingLines().map((line) => (
        <Text key={line}>{line}</Text>
      ))}
    </View>
  );
}
