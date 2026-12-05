import React, { useEffect } from "react";
import { Platform, View } from "react-native";

interface Props {
  html: string;
  onMessage?: (data: string) => void;
}

export function LeafletMapView({ html, onMessage }: Props) {
  useEffect(() => {
    if (Platform.OS !== "web" || !onMessage) return;
    const handler = (event: MessageEvent) => {
      if (typeof event.data === "string") {
        onMessage(event.data);
      }
    };
    window.addEventListener("message", handler);
    return () => window.removeEventListener("message", handler);
  }, [onMessage]);

  if (Platform.OS === "web") {
    const webHtml = html.replace(
      /window\.ReactNativeWebView\.postMessage\(/g,
      "((d)=>window.parent.postMessage(d,'*'))("
    );
    return (
      <View style={{ flex: 1, width: "100%", height: "100%" }}>
        {React.createElement("iframe", {
          srcDoc: webHtml,
          style: { border: "none", width: "100%", height: "100%" },
          title: "Қызылорда қауіпсіздік картасы",
        })}
      </View>
    );
  }

  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const { WebView } = require("react-native-webview");
  return (
    <WebView
      originWhitelist={["*"]}
      source={{ html }}
      style={{ flex: 1 }}
      onMessage={(ev: any) => onMessage?.(ev.nativeEvent.data)}
    />
  );
}
