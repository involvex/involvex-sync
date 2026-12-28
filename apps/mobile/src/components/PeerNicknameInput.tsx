import { useEffect, useRef, useState } from "react";
import { TextInput } from "react-native";
import { PEER_LABEL_MAX, sanitizePeerLabel } from "../peerDisplay";
import { useTheme } from "../themeContext";
import { makeStyles } from "../ui/styles";

type Props = {
  name: string;
  label?: string;
  onSave: (label: string) => Promise<void>;
};

export function PeerNicknameInput({ name, label, onSave }: Props) {
  const { colors } = useTheme();
  const styles = makeStyles(colors);
  const [draft, setDraft] = useState(label ?? "");
  const draftRef = useRef(label ?? "");
  const savedRef = useRef(label ?? "");
  const onSaveRef = useRef(onSave);
  onSaveRef.current = onSave;

  useEffect(() => {
    const next = label ?? "";
    if (draftRef.current === savedRef.current) {
      draftRef.current = next;
      setDraft(next);
    }
    savedRef.current = next;
  }, [label]);

  const commitRef = useRef(() => {});
  commitRef.current = () => {
    const next = sanitizePeerLabel(draftRef.current) ?? "";
    const previous = savedRef.current;
    draftRef.current = next;
    setDraft(next);
    if (next === previous) return;
    savedRef.current = next;
    void onSaveRef.current(next).catch(() => {
      savedRef.current = previous;
    });
  };

  useEffect(() => () => commitRef.current(), []);

  return (
    <TextInput
      style={styles.input}
      value={draft}
      maxLength={PEER_LABEL_MAX}
      placeholder={`Nickname for ${name}`}
      placeholderTextColor={colors.placeholder}
      onChangeText={(text) => {
        draftRef.current = text;
        setDraft(text);
      }}
      onEndEditing={() => commitRef.current()}
      onBlur={() => commitRef.current()}
      autoCapitalize="none"
      accessibilityLabel={`Nickname for ${name}`}
    />
  );
}
