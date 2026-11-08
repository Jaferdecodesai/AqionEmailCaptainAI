import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { PRODUCT_NAME } from "@emailcapain/domain";
import { loadWorkspace, unconfiguredWorkspace } from "../src/api/client";
import { billingLines } from "../src/screens/model";

export default function Home() {
  const [notice, setNotice] = useState(unconfiguredWorkspace().notices[0] ?? "");
  useEffect(() => {
    loadWorkspace(globalThis.fetch.bind(globalThis))
      .then((snapshot) => setNotice(snapshot.notices[0] ?? ""))
      .catch(() => setNotice(unconfiguredWorkspace().notices[0] ?? ""));
  }, []);
  return (
    <View>
      <Text>{PRODUCT_NAME}</Text>
      <Text>{notice}</Text>
      {billingLines().map((line) => (
        <Text key={line}>{line}</Text>
      ))}
    </View>
  );
}
