import { useEffect, useState } from "react";
import { Text, View } from "react-native";
import { loadWorkspace, unconfiguredWorkspace, type WorkspaceSnapshot } from "../src/api/client";

export default function Reminders() {
  const [snapshot, setSnapshot] = useState<WorkspaceSnapshot>(unconfiguredWorkspace());
  useEffect(() => {
    loadWorkspace(globalThis.fetch.bind(globalThis))
      .then(setSnapshot)
      .catch(() => setSnapshot(unconfiguredWorkspace()));
  }, []);
  return (
    <View>
      {snapshot.notices.map((line) => (
        <Text key={line}>{line}</Text>
      ))}
      {snapshot.reminders.map((reminder) => (
        <Text key={reminder.id}>{reminder.note}</Text>
      ))}
    </View>
  );
}
